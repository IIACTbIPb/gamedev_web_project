import type { CreatureId } from '../archetypes';
import { countItems } from '../items';
import type { ItemId, ItemStack } from '../items';

export type QuestObjective =
  | { type: 'kill'; creatureId: CreatureId; count: number }
  /** Предметы отдаются при сдаче. */
  | { type: 'collect'; itemId: ItemId; count: number };

export interface QuestDefinition {
  objective: QuestObjective;
  /** Сначала нужно выполнить это. */
  requires?: QuestId;
  reward: { xp: number; gold: number; items?: readonly ItemStack[] };
}

export const QUEST_IDS = [
  'strayDogs',
  'boarTusks',
  'firstCatch',
  'wolfPack',
  'bearClaws',
  'banditBadges',
  'tigerHunt',
] as const;
/** Хранится в базе данных: переименование требует миграции. */
export type QuestId = (typeof QUEST_IDS)[number];

/** Задания. Кто их выдаёт, указано у NPC, а тексты лежат на клиенте. */
export const QUESTS: Record<QuestId, QuestDefinition> = {
  strayDogs: {
    objective: { type: 'kill', creatureId: 'WildDog', count: 6 },
    reward: { xp: 80, gold: 40, items: [{ itemId: 'healthPotion', quantity: 5 }] },
  },
  firstCatch: {
    objective: { type: 'collect', itemId: 'carp', count: 3 },
    reward: { xp: 90, gold: 60 },
  },
  boarTusks: {
    objective: { type: 'collect', itemId: 'boarTusk', count: 4 },
    requires: 'strayDogs',
    reward: { xp: 220, gold: 90, items: [{ itemId: 'healthPotion', quantity: 5 }] },
  },
  wolfPack: {
    objective: { type: 'kill', creatureId: 'Wolf', count: 8 },
    requires: 'boarTusks',
    reward: { xp: 420, gold: 140, items: [{ itemId: 'greaterPotion', quantity: 3 }] },
  },
  banditBadges: {
    objective: { type: 'collect', itemId: 'banditBadge', count: 6 },
    requires: 'wolfPack',
    reward: { xp: 700, gold: 220 },
  },
  bearClaws: {
    objective: { type: 'collect', itemId: 'bearClaw', count: 4 },
    requires: 'wolfPack',
    reward: { xp: 850, gold: 260, items: [{ itemId: 'greaterPotion', quantity: 5 }] },
  },
  tigerHunt: {
    objective: { type: 'kill', creatureId: 'Tiger', count: 8 },
    requires: 'bearClaws',
    reward: { xp: 1600, gold: 500 },
  },
};

export const isQuestId = (id: string): id is QuestId =>
  (QUEST_IDS as readonly string[]).includes(id);

export interface QuestState {
  /** Убитые цели; у сбора предметов счёт ведётся по сумке. */
  progress: number;
  isDone: boolean;
}

/** Взятые и выполненные задания игрока. */
export type QuestLog = Partial<Record<QuestId, QuestState>>;

export const canAcceptQuest = (id: QuestId, log: QuestLog): boolean => {
  const { requires } = QUESTS[id];
  return !log[id] && (!requires || log[requires]?.isDone === true);
};

/** Сколько из нужного уже сделано. Одна формула для сервера и для экрана. */
export const getQuestProgress = (
  id: QuestId,
  log: QuestLog,
  inventory: readonly (ItemStack | null)[],
): number => {
  const { objective } = QUESTS[id];
  const done =
    objective.type === 'kill' ? (log[id]?.progress ?? 0) : countItems(inventory, objective.itemId);
  return Math.min(objective.count, done);
};
