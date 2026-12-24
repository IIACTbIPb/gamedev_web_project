import { session } from '@/game/network/session';
import { useGameStore } from '@/state';
import styles from './DeathScreen.module.css';

export const DeathScreen = () => {
  const killerName = useGameStore((state) => state.killerName);
  if (killerName === null) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.content}>
        <h1 className={styles.title}>ВЫ ПОГИБЛИ</h1>
        <p className={styles.subtitle}>
          Смертельный удар нанес: <span className={styles.killerName}>{killerName}</span>
        </p>
        <button className={styles.respawnButton} onClick={() => session.respawn()}>
          ВОЗРОДИТЬСЯ
        </button>
      </div>
    </div>
  );
};
