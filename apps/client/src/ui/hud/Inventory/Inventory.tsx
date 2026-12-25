import {
  EQUIP_SLOTS,
  getEquipProblem,
  getItem,
  type EquipSlot,
  type ItemStack,
} from '@game/shared';
import { useQueryFirst, useTrait } from 'koota/react';
import type { MouseEvent } from 'react';
import {
  EMPTY_SLOTS,
  EQUIP_PROBLEMS,
  ITEM_VIEWS,
  SLOT_NAMES,
  describeItem,
  getItemName,
} from '@/content/items';
import { session } from '@/game/network/session';
import { Identity, IsLocal } from '@/game/world';
import { useGameStore } from '@/state';
import styles from './Inventory.module.css';

/** Без этого пробел после клика пил бы зелье вместо прыжка. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** Почему предмет нельзя надеть; null — можно или это не снаряжение. */
const useEquipProblem = (stack: ItemStack | null): string | null => {
  const level = useGameStore((state) => state.progress.level);
  const identity = useTrait(useQueryFirst(IsLocal, Identity), Identity);
  if (!stack || !identity || !getItem(stack.itemId).equip) return null;
  // Своим героем всегда управляет игровой класс, а не моб.
  const classId = identity.archetypeId as Parameters<typeof getEquipProblem>[1];
  const problem = getEquipProblem(stack.itemId, classId, level);
  return problem && EQUIP_PROBLEMS[problem];
};

const BagSlot = ({ stack, slot }: { stack: ItemStack | null; slot: number }) => {
  const problem = useEquipProblem(stack);
  if (!stack) return <button className={styles.slot} disabled />;

  const { use, equip } = getItem(stack.itemId);
  const hint = equip && (problem ?? 'Нажмите, чтобы надеть');
  return (
    <button
      className={`${styles.slot} ${problem ? styles.locked : ''}`}
      disabled={problem !== null || (!use && !equip)}
      title={[describeItem(stack.itemId, stack.refine), hint].filter(Boolean).join('\n')}
      onMouseDown={keepFocus}
      onClick={() => (equip ? session.equipItem(slot) : session.useItem(slot))}
    >
      {ITEM_VIEWS[stack.itemId].symbol}
      {stack.quantity > 1 && <span className={styles.quantity}>{stack.quantity}</span>}
      {stack.refine && <span className={styles.refine}>+{stack.refine}</span>}
    </button>
  );
};

const WornSlot = ({ slot }: { slot: EquipSlot }) => {
  const worn = useGameStore((state) => state.equipment[slot]);
  const name = worn && getItemName(worn.itemId, worn.refine);
  return (
    <div className={styles.worn}>
      <button
        className={styles.slot}
        disabled={!worn}
        aria-label={name ? `Снять: ${name}` : SLOT_NAMES[slot]}
        title={worn && `${describeItem(worn.itemId, worn.refine)}\nНажмите, чтобы снять`}
        onMouseDown={keepFocus}
        onClick={() => session.unequipItem(slot)}
      >
        {worn && ITEM_VIEWS[worn.itemId].symbol}
      </button>
      <div>
        <div className={styles.slotName}>{SLOT_NAMES[slot]}</div>
        <div>{name ?? EMPTY_SLOTS[slot]}</div>
      </div>
    </div>
  );
};

/** Сумка и снаряжение. Клик использует или надевает предмет; решает сервер. */
export const Inventory = () => {
  const isOpen = useGameStore((state) => state.isInventoryOpen);
  const inventory = useGameStore((state) => state.inventory);
  const gold = useGameStore((state) => state.gold);
  const toggle = useGameStore((state) => state.toggleInventory);
  if (!isOpen) return null;

  return (
    <section className={styles.panel} aria-label="Сумка">
      <div className={styles.header}>
        <span>Сумка</span>
        <span className={styles.gold}>🪙 {gold}</span>
        <button className={styles.close} aria-label="Закрыть сумку" onClick={toggle}>
          ✕
        </button>
      </div>
      {EQUIP_SLOTS.map((slot) => (
        <WornSlot key={slot} slot={slot} />
      ))}
      <div className={styles.grid}>
        {inventory.map((stack, slot) => (
          <BagSlot key={slot} stack={stack} slot={slot} />
        ))}
      </div>
    </section>
  );
};
