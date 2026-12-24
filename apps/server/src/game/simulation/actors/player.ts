import type {
  ActorInfo,
  Equipment,
  HeroId,
  InventorySlots,
  QuestLog,
  Vec3,
  ZoneId,
} from '@game/shared';
import { Actor } from './actor';
import { Inventory } from './inventory';

/** Всё, что переживает выход из игры. Новое сохраняемое поле добавляется сюда. */
export interface PlayerState {
  characterId: string;
  name: string;
  classId: HeroId;
  level: number;
  xp: number;
  hp: number;
  zoneId: ZoneId;
  position: Vec3;
  yaw: number;
  inventory: InventorySlots;
  equipment: Equipment;
  gold: number;
  quests: QuestLog;
}

export class Player extends Actor {
  readonly kind = 'player';
  readonly characterId: string;
  readonly classId: HeroId;
  readonly inventory: Inventory;
  /** После изменения вызывать `refreshStats`. */
  readonly equipment: Equipment;
  readonly quests: QuestLog;
  xp: number;
  gold: number;
  itemsReadyAt = 0;

  /** Сколько метров игрок ещё может пройти, не нарушив скорость. */
  moveBudget = 0;
  movedAt: number;

  private readonly characterName: string;

  constructor(
    id: string,
    /** Соединение, которому уходят события этого игрока. */
    readonly sessionId: string,
    state: PlayerState,
    now: number,
  ) {
    const { classId, level, position, yaw } = state;
    super({ id, archetypeId: classId, level, position, yaw });
    this.characterId = state.characterId;
    this.characterName = state.name;
    this.classId = classId;
    this.xp = state.xp;
    this.equipment = { ...state.equipment };
    this.refreshStats();
    this.hp = Math.min(state.hp, this.stats.maxHp);
    this.inventory = new Inventory(state.inventory);
    this.gold = state.gold;
    this.quests = structuredClone(state.quests);
    this.movedAt = now;
  }

  override get name(): string {
    return this.characterName;
  }

  protected override getEquipment(): Equipment {
    return this.equipment;
  }

  override toInfo(now: number): ActorInfo {
    return { ...super.toInfo(now), equipment: { ...this.equipment } };
  }

  toState(zoneId: ZoneId): PlayerState {
    const { characterId, name, classId, level, xp, hp, position, yaw } = this;
    return {
      characterId,
      name,
      classId,
      level,
      xp,
      hp,
      zoneId,
      position: { ...position },
      yaw,
      inventory: this.inventory.toSlots(),
      equipment: { ...this.equipment },
      gold: this.gold,
      quests: structuredClone(this.quests),
    };
  }
}
