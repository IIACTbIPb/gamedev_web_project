import {
  ZONES,
  ZONE_IDS,
  type CastRequest,
  type EquipSlot,
  type ItemId,
  type MoveRequest,
  type NpcId,
  type PortalDefinition,
  type QuestId,
  type RefineTarget,
  type ZoneDefinition,
  type ZoneId,
} from '@game/shared';
import { Player, type PlayerState } from './actors/player';
import type { Outbox } from './outbox';
import { ZoneMemory } from './zone-memory';
import { ZoneSimulation } from './zone-simulation';

export interface WorldOptions {
  outbox: Outbox;
  zones?: Partial<Record<ZoneId, ZoneDefinition>>;
  memories?: Partial<Record<ZoneId, ZoneMemory>>;
  random?: () => number;
  wallClock?: () => number;
}

interface Session {
  player: Player;
  simulation: ZoneSimulation;
}

/**
 * Все зоны и игроки в них. Ничего не знает о Nest, сокетах и базе: принимает
 * намерения и время, отдаёт события через Outbox и состояние — через PlayerState.
 */
export class World {
  private readonly zones = new Map<ZoneId, ZoneSimulation>();
  private readonly sessions = new Map<string, Session>();
  private transfers: { player: Player; to: PortalDefinition['to'] }[] = [];
  private nextId = 0;

  constructor({
    outbox,
    zones = ZONES,
    memories = {},
    random = Math.random,
    wallClock = Date.now,
  }: WorldOptions) {
    for (const id of ZONE_IDS) {
      const definition = zones[id];
      if (!definition) continue;
      const simulation = new ZoneSimulation(id, definition, {
        outbox,
        memory: memories[id] ?? new ZoneMemory(),
        createId: () => this.createId(),
        onTransfer: (player, to) => this.transfers.push({ player, to }),
        random,
        wallClock,
      });
      this.zones.set(id, simulation);
    }
  }

  enter(sessionId: string, state: PlayerState, now: number): void {
    this.leave(sessionId);
    const simulation = this.getZone(state.zoneId);
    simulation.zone.now = now;
    const player = new Player(this.createId(), sessionId, state, now);
    // Погибший и вышедший из игры начинает заново, а не лежит мёртвым.
    const { zone } = simulation;
    const { x, y, z } = player.position;
    player.position = {
      x,
      y: Math.max(y, zone.map.getGroundHeight(x, z, y)),
      z,
    };
    const isStuck = !zone.map.isOpen(player.position);
    if (!player.isAlive) player.hp = player.stats.maxHp;
    // Карта могла измениться, пока игрока не было: из стены его выпускаем.
    if (state.hp <= 0 || isStuck) player.position = zone.randomSpawnPoint();
    this.sessions.set(sessionId, { player, simulation });
    simulation.addPlayer(player);
  }

  /** Убирает игрока из мира и возвращает то, что нужно сохранить. */
  leave(sessionId: string): PlayerState | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    this.sessions.delete(sessionId);
    session.simulation.zone.remove(session.player);
    return session.player.toState(session.simulation.zone.id);
  }

  getState(sessionId: string): PlayerState | null {
    const session = this.sessions.get(sessionId);
    return session ? session.player.toState(session.simulation.zone.id) : null;
  }

  move(sessionId: string, request: MoveRequest, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.movement.move(player, request),
    );
  }

  cast(sessionId: string, request: CastRequest, now: number): boolean {
    return (
      this.act(sessionId, now, ({ player, simulation }) =>
        simulation.abilities.cast(player, request),
      ) ?? false
    );
  }

  useItem(sessionId: string, slot: number, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.inventory.use(player, slot),
    );
  }

  equip(sessionId: string, slot: number, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.equipment.equip(player, slot),
    );
  }

  unequip(sessionId: string, slot: EquipSlot, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.equipment.unequip(player, slot),
    );
  }

  refine(
    sessionId: string,
    npcId: NpcId,
    target: RefineTarget,
    now: number,
  ): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.equipment.refine(player, npcId, target),
    );
  }

  buy(
    sessionId: string,
    npcId: NpcId,
    itemId: ItemId,
    quantity: number,
    now: number,
  ): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.trade.buy(player, npcId, itemId, quantity),
    );
  }

  sell(sessionId: string, npcId: NpcId, slot: number, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.trade.sell(player, npcId, slot),
    );
  }

  acceptQuest(sessionId: string, questId: QuestId, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.quests.accept(player, questId),
    );
  }

  completeQuest(sessionId: string, questId: QuestId, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.quests.complete(player, questId),
    );
  }

  fish(sessionId: string, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.fishing.pull(player),
    );
  }

  respawn(sessionId: string, now: number): void {
    this.act(sessionId, now, ({ player, simulation }) =>
      simulation.respawns.respawn(player),
    );
  }

  tick(now: number): void {
    for (const simulation of this.zones.values()) simulation.tick(now);

    // Переходы — между тиками: зона не должна меняться, пока по ней идут системы.
    const transfers = this.transfers;
    this.transfers = [];
    for (const { player, to } of transfers) this.transfer(player, to, now);
  }

  /** Между тиками время тоже идёт, поэтому каждая команда приносит своё. */
  private act<T>(
    sessionId: string,
    now: number,
    action: (session: Session) => T,
  ): T | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;
    session.simulation.zone.now = now;
    return action(session);
  }

  /** Переносим того же игрока: перезарядки и статусы портал не сбрасывает. */
  private transfer(
    player: Player,
    { zoneId, at }: PortalDefinition['to'],
    now: number,
  ): void {
    const session = this.sessions.get(player.sessionId);
    if (session?.player !== player) return;
    session.simulation.zone.remove(player);
    session.simulation = this.getZone(zoneId);
    session.simulation.zone.now = now;
    const { zone } = session.simulation;
    zone.teleport(player, zone.map.onGround(at));
    session.simulation.addPlayer(player);
  }

  private getZone(id: ZoneId): ZoneSimulation {
    const simulation = this.zones.get(id);
    if (!simulation) throw new Error(`Зона «${id}» не запущена`);
    return simulation;
  }

  private createId(): string {
    return (this.nextId++).toString(36);
  }
}
