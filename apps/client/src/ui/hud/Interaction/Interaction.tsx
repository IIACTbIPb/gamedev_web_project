import { NPC_VIEWS } from '@/content/npcs';
import { useGameStore, useSettingsStore } from '@/state';
import { getKeyLabel } from '../keyLabel';
import styles from './Interaction.module.css';

const usePrompt = (): string | null => {
  const interaction = useGameStore((state) => state.interaction);
  const fishing = useGameStore((state) => state.fishing);
  const isTalking = useGameStore((state) => state.dialogNpc !== null);
  if (fishing === 'bite') return 'Клюёт! Подсекай!';
  if (fishing === 'waiting') return 'Ждём поклёвки… Смотри на поплавок';
  if (!interaction || isTalking) return null;
  return interaction.type === 'npc'
    ? `Поговорить: ${NPC_VIEWS[interaction.npcId].name}`
    : 'Закинуть удочку';
};

/** Подсказка, что сделает клавиша действия, и короткие сообщения над ней. */
export const Interaction = () => {
  const keys = useSettingsStore((state) => state.keybinds.interact);
  const isBite = useGameStore((state) => state.fishing === 'bite');
  const notices = useGameStore((state) => state.notices);
  const prompt = usePrompt();

  return (
    <>
      <div className={styles.notices}>
        {notices.map(({ id, text }) => (
          <span key={id} className={styles.notice}>
            {text}
          </span>
        ))}
      </div>
      {prompt && (
        <div className={`${styles.prompt} ${isBite ? styles.bite : ''}`}>
          <span className={styles.key}>{getKeyLabel(keys)}</span>
          {prompt}
        </div>
      )}
    </>
  );
};
