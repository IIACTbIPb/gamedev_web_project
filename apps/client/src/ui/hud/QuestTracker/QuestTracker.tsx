import { QUESTS, QUEST_IDS, findQuestGiver, getQuestProgress } from '@game/shared';
import { NPC_VIEWS, QUEST_VIEWS } from '@/content/npcs';
import { useGameStore } from '@/state';
import styles from './QuestTracker.module.css';

/** Взятые задания и сколько осталось. */
export const QuestTracker = () => {
  const quests = useGameStore((state) => state.quests);
  const inventory = useGameStore((state) => state.inventory);
  const active = QUEST_IDS.filter((id) => quests[id]?.isDone === false);
  if (active.length === 0) return null;

  return (
    <ul className={styles.tracker}>
      {active.map((id) => {
        const { count } = QUESTS[id].objective;
        const progress = getQuestProgress(id, quests, inventory);
        const giver = findQuestGiver(id);
        return (
          <li key={id}>
            <div className={styles.title}>{QUEST_VIEWS[id].title}</div>
            {progress >= count ? (
              <div className={styles.done}>Вернитесь: {giver && NPC_VIEWS[giver].name}</div>
            ) : (
              <div>
                {QUEST_VIEWS[id].goal}: {progress} / {count}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};
