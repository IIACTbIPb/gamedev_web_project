import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  TICK_MS,
  ZONE_IDS,
  type EnterWorldResponse,
  type ZoneId,
} from '@game/shared';
import { setTimeout as delay } from 'node:timers/promises';
import { CharactersRepository } from '../characters/characters.repository';
import { KeyedQueue } from '../common/keyed-queue';
import { SocketOutbox } from './network/socket-outbox';
import type { PlayerState } from './simulation/actors/player';
import { World } from './simulation/world';
import { ZoneMemory } from './simulation/zone-memory';
import { ZoneStateRepository } from './zone-state.repository';

/** Столько игры в худшем случае потеряется при аварийном падении сервера. */
const AUTOSAVE_MS = 30_000;
const SAVE_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

interface OnlineAccount {
  sessionId: string;
  /** Последнее записанное состояние: неизменившихся игроков в базу не пишем. */
  saved: string;
}

/**
 * Соединяет симуляцию с базой: загружает персонажа при входе, сохраняет при выходе,
 * по таймеру и при остановке сервера. Сам тик к базе не обращается никогда.
 */
@Injectable()
export class GameService implements OnModuleInit, OnModuleDestroy {
  world!: World;

  private readonly logger = new Logger(GameService.name);
  private readonly memories = new Map<ZoneId, ZoneMemory>();
  private readonly online = new Map<string, OnlineAccount>();
  /**
   * Вход, выход и сохранение одного аккаунта идут по очереди. Иначе быстрый перезаход
   * прочитал бы базу раньше, чем в неё записан выход, и предметы откатились бы.
   */
  private readonly queue = new KeyedQueue();
  private readonly timers: NodeJS.Timeout[] = [];
  private isClosing = false;

  constructor(
    private readonly outbox: SocketOutbox,
    private readonly characters: CharactersRepository,
    private readonly zoneStates: ZoneStateRepository,
  ) {}

  async onModuleInit(): Promise<void> {
    const saved = await this.zoneStates.loadAll();
    for (const id of ZONE_IDS) this.memories.set(id, new ZoneMemory(saved[id]));
    this.world = new World({
      outbox: this.outbox,
      memories: Object.fromEntries(this.memories),
    });
    this.timers.push(
      setInterval(() => this.world.tick(performance.now()), TICK_MS),
      setInterval(() => void this.saveAll(), AUTOSAVE_MS),
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.isClosing = true;
    this.timers.forEach(clearInterval);
    await Promise.all(
      [...this.online].map(([accountId, { sessionId }]) =>
        this.leave(accountId, sessionId),
      ),
    );
    await this.saveZones();
  }

  enter(
    accountId: string,
    sessionId: string,
    characterId: string,
  ): Promise<EnterWorldResponse> {
    return this.queue.run(accountId, async () => {
      if (this.isClosing) return { ok: false, error: 'failed' };

      const previous = this.online.get(accountId);
      if (previous) {
        await this.removeAndSave(accountId, previous.sessionId);
        if (previous.sessionId !== sessionId)
          this.outbox.send([previous.sessionId], 'sessionReplaced');
      }

      const state = await this.characters.load(accountId, characterId);
      if (!state) return { ok: false, error: 'notFound' };
      this.online.set(accountId, { sessionId, saved: JSON.stringify(state) });
      this.world.enter(sessionId, state, performance.now());
      this.logger.log(`${state.name} (${state.classId}) вошёл в мир`);
      return { ok: true };
    });
  }

  leave(accountId: string, sessionId: string): Promise<void> {
    return this.queue.run(accountId, async () => {
      // Аккаунт уже могли занять с другого устройства — чужую сессию не трогаем.
      if (this.online.get(accountId)?.sessionId === sessionId)
        await this.removeAndSave(accountId, sessionId);
    });
  }

  async saveAll(): Promise<void> {
    await Promise.all([
      this.saveZones(),
      ...[...this.online.keys()].map((accountId) =>
        this.queue.run(accountId, () => this.saveOnline(accountId)),
      ),
    ]);
  }

  private async removeAndSave(
    accountId: string,
    sessionId: string,
  ): Promise<void> {
    this.online.delete(accountId);
    const state = this.world.leave(sessionId);
    if (state) await this.save(state);
  }

  private async saveOnline(accountId: string): Promise<void> {
    const account = this.online.get(accountId);
    const state = account && this.world.getState(account.sessionId);
    if (!state) return;
    const serialized = JSON.stringify(state);
    if (serialized === account.saved) return;
    if (await this.save(state)) account.saved = serialized;
  }

  private async save(state: PlayerState): Promise<boolean> {
    for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt++) {
      try {
        await this.characters.save(state);
        return true;
      } catch (error) {
        this.logger.warn(
          `Не удалось сохранить ${state.name}, попытка ${attempt}: ${String(error)}`,
        );
        await delay(RETRY_DELAY_MS * attempt);
      }
    }
    // Пишем состояние в лог целиком, чтобы прогресс можно было восстановить вручную.
    this.logger.error(`Персонаж не сохранён: ${JSON.stringify(state)}`);
    return false;
  }

  private async saveZones(): Promise<void> {
    for (const [zoneId, memory] of this.memories) {
      const changes = memory.takeChanges();
      try {
        await this.zoneStates.save(zoneId, changes);
      } catch (error) {
        memory.restore(changes);
        this.logger.error(`Зона ${zoneId} не сохранена: ${String(error)}`);
      }
    }
  }
}
