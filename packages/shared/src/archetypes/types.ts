import type { AbilityDefinition, AbilitySlot, Stats } from '../combat';
import type { ItemId } from '../items';

/**
 * Правила существа: игрового класса или моба. Модель, анимации, звуки и эффекты
 * живут на клиенте в `content/`.
 */
export interface ArchetypeDefinition {
  /** Характеристики на первом уровне. */
  stats: Stats;
  /** Прирост за каждый следующий уровень. */
  growth: Partial<Stats>;
  abilities: { primary: AbilityDefinition } & Partial<Record<AbilitySlot, AbilityDefinition>>;
}

export interface LootEntry {
  itemId: ItemId;
  /** Вероятность выпадения, 0..1. */
  chance: number;
  quantity: number;
}

export interface CreatureDefinition extends ArchetypeDefinition {
  /** С какого расстояния нападает сам. Без этого поля моб мирный: только отвечает на удар. */
  aggroRadius?: number;
  /** Насколько далеко от дома готов гнаться. */
  leashRadius: number;
  xpReward: number;
  /** Сколько монет выпадает. */
  gold: readonly [min: number, max: number];
  loot: readonly LootEntry[];
}
