import { SKILL_SLOTS, getAbility, getItem } from '@game/shared';
import { useQueryFirst, useTrait } from 'koota/react';
import { getActorView } from '@/content/registry';
import { ITEM_VIEWS } from '@/content/items';
import { Identity, IsLocal } from '@/game/world';
import { useGameStore, useSettingsStore } from '@/state';
import { getKeyLabel } from '../keyLabel';
import { useSecondsLeft } from '../useSecondsLeft';
import styles from './SkillBar.module.css';

interface SkillButtonProps {
  slot: (typeof SKILL_SLOTS)[number];
  name: string;
  icon?: string;
  /** Навыку нужен меч, а в руке его нет. */
  isLocked: boolean;
}

const SkillButton = ({ slot, name, icon, isLocked }: SkillButtonProps) => {
  const keys = useSettingsStore((state) => state.keybinds[slot]);
  const seconds = useSecondsLeft(useGameStore((state) => state.cooldowns[slot]?.endsAt));
  const isCoolingDown = seconds > 0;

  return (
    <div
      className={`${styles.skillBox} ${styles.skillBoxHighlighted}`}
      title={isLocked ? `${name}: нужен меч в руке` : name}
      style={{ filter: isCoolingDown || isLocked ? 'grayscale(100%) brightness(40%)' : 'none' }}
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
      <div className={styles.hotkey}>{getKeyLabel(keys)}</div>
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
      <div className={styles.hotkey}>{getKeyLabel(keys)}</div>
      <div className={styles.quantity}>{stack.quantity}</div>
    </div>
  );
};

export const SkillBar = () => {
  const identity = useTrait(useQueryFirst(IsLocal, Identity), Identity);
  const isArmed = useGameStore((state) => state.equipment.weapon !== undefined);
  if (!identity) return null;
  const { archetypeId } = identity;
  const { abilities } = getActorView(archetypeId);

  return (
    <div className={styles.bar}>
      <div className={`${styles.skillBox} ${styles.skillBoxDefault}`}>
        🔪
        <div className={`${styles.hotkey} ${styles.hotkeyDefault}`}>ЛКМ</div>
      </div>
      {SKILL_SLOTS.map((slot) => {
        const ability = abilities[slot];
        return (
          ability && (
            <SkillButton
              key={slot}
              slot={slot}
              name={ability.name}
              icon={ability.icon}
              isLocked={!isArmed && Boolean(getAbility(archetypeId, slot)?.needsWeapon)}
            />
          )
        );
      })}
      <QuickItem />
    </div>
  );
};
