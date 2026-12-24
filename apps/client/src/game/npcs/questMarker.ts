import {
  QUESTS,
  canAcceptQuest,
  getNpc,
  getQuestProgress,
  type InventorySlots,
  type NpcId,
  type QuestLog,
} from '@game/shared';

export interface QuestMarker {
  symbol: '!' | '?';
  color: string;
}

/** «!» — есть новое задание, золотой «?» — можно сдать, серый — ещё не выполнено. */
export const getQuestMarker = (
  id: NpcId,
  log: QuestLog,
  inventory: InventorySlots,
): QuestMarker | null => {
  const quests = getNpc(id).quests ?? [];
  const active = quests.filter((quest) => log[quest]?.isDone === false);
  const isReady = active.some(
    (quest) => getQuestProgress(quest, log, inventory) >= QUESTS[quest].objective.count,
  );
  if (isReady) return { symbol: '?', color: '#ffd24a' };
  if (quests.some((quest) => canAcceptQuest(quest, log))) return { symbol: '!', color: '#ffd24a' };
  return active.length > 0 ? { symbol: '?', color: '#a8a8a8' } : null;
};
