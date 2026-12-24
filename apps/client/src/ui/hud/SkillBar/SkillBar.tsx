import { getItem, type AbilitySlot } from '@game/shared';
import { useQueryFirst, useTrait } from 'koota/react';
import { useEffect, useState } from 'react';
import { getActorView } from '@/content/registry';
import { ITEM_VIEWS } from '@/content/items';
import { gameNow } from '@/game/time';
import { Identity, IsLocal } from '@/game/world';
import { useGameStore, useSettingsStore, type Cooldown } from '@/state';
import styles from './SkillBar.module.css';

const SKILL_SLOTS = ['skill1', 'skill2'] as const satisfies AbilitySlot[];
const REFRESH_MS = 100;

const formatKey = (keys: string[]): string => keys[0]?.replace('Key', '') ?? '?';

const secondsLeft = (cooldown?: Cooldown): number =>
  cooldown ? Math.max(0, Math.ceil(cooldown.endsAt - gameNow())) : 0;

/** Целые секунды до готовности; таймер работает только во время перезарядки. */
const useSecondsLeft = (cooldown?: Cooldown): number => {
  const [, refresh] = useState(0);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setInterval(() => {
      refresh((tick) => tick + 1);
      if (secondsLeft(cooldown) === 0) clearInterval(timer);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [cooldown]);

  return secondsLeft(cooldown);
};

interface SkillButtonProps {
  slot: (typeof SKILL_SLOTS)[number];
  name: string;
  icon?: string;
}

const SkillButton = ({ slot, name, icon }: SkillButtonProps) => {
  const keys = useSettingsStore((state) => state.keybinds[slot]);
  const seconds = useSecondsLeft(useGameStore((state) => state.cooldowns[slot]));
  const isCoolingDown = seconds > 0;

  return (
    <div
      className={`${styles.skillBox} ${styles.skillBoxHighlighted}`}
      style={{ filter: isCoolingDown ? 'grayscale(100%) brightness(40%)' : 'none' }}
    >
      {icon && <img src={icon} alt={name} />}
      {isCoolingDown && (
        <div
          style={{
            position: 'absolute',
            fontSize: '28px',
            fontWeight: 'bold',
            color: 'white',
            zIndex: 2,
          }}
        >
          {seconds}
        </div>
      )}
      <div className={styles.hotkey}>{formatKey(keys)}</div>
    </div>
  );
};

/** Первый предмет, который можно использовать, — на горячей клавише. */
const QuickItem = () => {
  const keys = useSettingsStore((state) => state.keybinds.quickItem);
  const stack = useGameStore(({ inventory }) =>
    inventory.find((candidate) => candidate && getItem(candidate.itemId).use),
  );
  if (!stack) return null;

  const { name, symbol } = ITEM_VIEWS[stack.itemId];
  return (
    <div className={`${styles.skillBox} ${styles.skillBoxDefault}`} title={name}>
      {symbol}
      <div className={styles.hotkey}>{formatKey(keys)}</div>
      <div className={styles.quantity}>{stack.quantity}</div>
    </div>
  );
};

export const SkillBar = () => {
  const identity = useTrait(useQueryFirst(IsLocal, Identity), Identity);
  if (!identity) return null;
  const { abilities } = getActorView(identity.archetypeId);

  return (
    <div className={styles.bar}>
      <div className={`${styles.skillBox} ${styles.skillBoxDefault}`}>
        🔪
        <div className={`${styles.hotkey} ${styles.hotkeyDefault}`}>ЛКМ</div>
      </div>
      {SKILL_SLOTS.map((slot) => {
        const ability = abilities[slot];
        return (
          ability && <SkillButton key={slot} slot={slot} name={ability.name} icon={ability.icon} />
        );
      })}
      <QuickItem />
    </div>
  );
};
