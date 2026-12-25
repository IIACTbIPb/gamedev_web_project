import {
  getStats,
  getStatus,
  resolveAbility,
  type AbilityDefinition,
  type AbilitySlot,
  type ActiveStatus,
  type ActorInfo,
  type ActorSnapshot,
  type ArchetypeId,
  type Locomotion,
  type Equipment,
  type Stats,
  type StatusId,
  type Vec3,
} from '@game/shared';
import { PositionHistory } from './position-history';

/** Пакеты приходят неравномерно: прощаем кулдауну небольшое опережение. */
const COOLDOWN_TOLERANCE_MS = 100;
/** Следующий взмах связки ждём ещё столько после предыдущего: пакет мог задержаться. */
const COMBO_GRACE_MS = 400;

export interface StatusInstance {
  until: number;
  /** Кто наложил: ему засчитывается урон от статуса. */
  source: Actor;
  nextPeriodAt: number;
}

export interface ActorInit {
  id: string;
  archetypeId: ArchetypeId;
  level: number;
  position: Vec3;
  yaw?: number;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Состояние существа в бою. Здесь только данные и их согласованность; правила —
 * кто, когда и почему их меняет — живут в системах.
 */
export abstract class Actor {
  abstract readonly kind: ActorInfo['kind'];

  readonly id: string;
  readonly archetypeId: ArchetypeId;
  readonly history = new PositionHistory();
  readonly statuses = new Map<StatusId, StatusInstance>();

  /** Менять только через `Zone.place`, иначе разойдётся с сеткой соседей. */
  position: Vec3;
  yaw: number;
  locomotion: Locomotion = 'idle';
  aiming = false;
  hp: number;
  busyUntil = 0;

  private _level: number;
  private _stats: Stats;
  private readonly readyAt = new Map<AbilitySlot, number>();
  /** Какой взмах связки можно продолжить и до какого времени. */
  private combo = { step: 0, until: 0 };

  protected constructor({
    id,
    archetypeId,
    level,
    position,
    yaw = 0,
  }: ActorInit) {
    this.id = id;
    this.archetypeId = archetypeId;
    this.position = position;
    this.yaw = yaw;
    this._level = level;
    this._stats = getStats(archetypeId, level, []);
    this.hp = this._stats.maxHp;
  }

  get name(): string | undefined {
    return undefined;
  }

  get level(): number {
    return this._level;
  }

  get stats(): Readonly<Stats> {
    return this._stats;
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  /** Не виден никому, кроме самого себя. */
  get isHidden(): boolean {
    for (const status of this.statuses.keys())
      if (getStatus(status).hidden) return true;
    return false;
  }

  /** Надетое; у мобов ничего. */
  protected getEquipment(): Equipment {
    return {};
  }

  setLevel(level: number): void {
    this._level = level;
    this.refreshStats();
  }

  /** Вызывать после любого изменения уровня, статусов или снаряжения. */
  refreshStats(): void {
    this._stats = getStats(
      this.archetypeId,
      this._level,
      this.statuses.keys(),
      this.getEquipment(),
    );
    this.hp = Math.min(this.hp, this._stats.maxHp);
  }

  /** Навык из ячейки, если его можно применить прямо сейчас. */
  getReadyAbility(
    slot: AbilitySlot,
    now: number,
    step = 0,
  ): AbilityDefinition | null {
    const ability = resolveAbility(
      this.archetypeId,
      slot,
      this.getEquipment(),
      step,
    );
    if (!ability || !this.isAlive) return null;
    // Связку всегда можно начать сначала, а пропустить взмах — нет.
    const { combo } = this;
    if (step > 0 && (step !== combo.step || now > combo.until)) return null;
    const availableAt = Math.max(this.busyUntil, this.readyAt.get(slot) ?? 0);
    return now + COOLDOWN_TOLERANCE_MS < availableAt ? null : ability;
  }

  startAbility(
    slot: AbilitySlot,
    ability: AbilityDefinition,
    now: number,
    step = 0,
  ): void {
    this.readyAt.set(slot, now + ability.cooldown * 1000);
    this.busyUntil = now + ability.castTime * 1000;
    this.combo = { step: step + 1, until: this.busyUntil + COMBO_GRACE_MS };
  }

  toActiveStatuses(now: number): ActiveStatus[] {
    return [...this.statuses].map(([status, { until }]) => ({
      status,
      remaining: round((until - now) / 1000),
    }));
  }

  toInfo(now: number): ActorInfo {
    const { id, kind, archetypeId, name, level, position, yaw, hp } = this;
    return {
      id,
      kind,
      archetypeId,
      name,
      level,
      position,
      yaw,
      hp,
      maxHp: this._stats.maxHp,
      statuses: this.toActiveStatuses(now),
    };
  }

  toSnapshot(): ActorSnapshot {
    const { x, y, z } = this.position;
    return [
      this.id,
      round(x),
      round(y),
      round(z),
      round(this.yaw),
      this.locomotion,
      this.aiming ? 1 : 0,
    ];
  }
}
