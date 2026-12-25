import { MAX_LEVEL, xpToNextLevel, type StatusId } from '@game/shared';
import type { Entity } from 'koota';
import { useQueryFirst, useTrait } from 'koota/react';
import { STATUS_VIEWS } from '@/content/statuses';
import { REGION_NAMES, ZONE_NAMES } from '@/content/zones';
import { Health, Identity, IsLocal, Statuses } from '@/game/world';
import { useGameStore } from '@/state';
import { useSecondsLeft } from '../useSecondsLeft';
import styles from './PlayerHUD.module.css';

const StatusBadge = ({ status, until }: { status: StatusId; until: number }) => {
  const { name, symbol, isHarmful } = STATUS_VIEWS[status];
  const seconds = useSecondsLeft(until);
  return (
    <span className={isHarmful ? styles.harmful : styles.status}>
      {symbol} {name} {seconds} с
    </span>
  );
};

const PlayerPanel = ({ player }: { player: Entity }) => {
  const health = useTrait(player, Health);
  const identity = useTrait(player, Identity);
  const statuses = useTrait(player, Statuses);
  const { level, xp } = useGameStore((state) => state.progress);
  const zoneId = useGameStore((state) => state.zoneId);
  const region = useGameStore((state) => state.region);
  if (!health || !identity) return null;

  const { hp, maxHp } = health;
  const hpPercent = (hp / maxHp) * 100;
  const xpNeeded = xpToNextLevel(level);
  const isMaxLevel = level >= MAX_LEVEL;

  return (
    <div className={styles.overlay}>
      <div className={styles.title}>
        <span>
          {identity.name} [{level}]
        </span>
        <span>
          {hp} / {maxHp}
        </span>
      </div>
      <div className={styles.healthBar}>
        <div
          className={styles.healthBarFill}
          style={{
            width: `${hpPercent}%`,
            backgroundColor: hpPercent > 30 ? '#2ecc71' : '#e74c3c',
          }}
        />
      </div>
      <div className={styles.xpBar}>
        <div
          className={styles.xpBarFill}
          style={{ width: `${isMaxLevel ? 100 : (xp / xpNeeded) * 100}%` }}
        />
      </div>
      <div className={styles.footer}>
        <span className={region?.isSafe ? styles.safe : undefined}>
          {region?.isSafe && '🛡 '}
          {region ? REGION_NAMES[region.id] : ZONE_NAMES[zoneId]}
        </span>
        <span>{isMaxLevel ? 'Максимальный уровень' : `Опыт ${xp} / ${xpNeeded}`}</span>
      </div>
      <div className={styles.statuses}>
        {[...(statuses ?? [])].map(([status, until]) => (
          <StatusBadge key={status} status={status} until={until} />
        ))}
      </div>
    </div>
  );
};

export const PlayerHUD = () => {
  const player = useQueryFirst(IsLocal, Health);
  return player === undefined ? null : <PlayerPanel player={player} />;
};
