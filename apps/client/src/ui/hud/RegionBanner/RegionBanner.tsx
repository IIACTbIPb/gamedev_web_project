import { REGION_NAMES } from '@/content/zones';
import { useGameStore } from '@/state';
import styles from './RegionBanner.module.css';

/** Название местности при входе. `key` перезапускает анимацию. */
export const RegionBanner = () => {
  const region = useGameStore((state) => state.region);
  if (!region) return null;

  return (
    <div key={region.id} className={styles.banner}>
      <div className={styles.name}>{REGION_NAMES[region.id]}</div>
      <div className={`${styles.rule} ${region.isSafe ? styles.safe : ''}`}>
        {region.isSafe ? 'Безопасная зона' : 'Дикие земли'}
      </div>
    </div>
  );
};
