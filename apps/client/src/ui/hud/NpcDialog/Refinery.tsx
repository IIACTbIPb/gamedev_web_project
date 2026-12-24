import {
  EQUIP_SLOTS,
  countItems,
  getItem,
  getRefineCost,
  type ItemId,
  type NpcId,
  type RefineTarget,
} from '@game/shared';
import { ITEM_VIEWS, describeStats, getItemName } from '@/content/items';
import { session } from '@/game/network/session';
import { useGameStore } from '@/state';
import styles from './NpcDialog.module.css';

interface RefineCardProps {
  itemId: ItemId;
  refine: number;
  isWorn: boolean;
  onRefine: () => void;
}

const RefineCard = ({ itemId, refine, isWorn, onRefine }: RefineCardProps) => {
  const gold = useGameStore((state) => state.gold);
  const inventory = useGameStore((state) => state.inventory);
  const cost = getRefineCost(itemId, refine);
  const title = getItemName(itemId, refine);
  if (!cost)
    return (
      <article className={styles.quest}>
        <h4>{title}</h4>
        <p>{describeStats(itemId, refine).join(', ')}</p>
        <p className={styles.reward}>Лучше уже не сделать.</p>
      </article>
    );

  const owned = countItems(inventory, cost.material);
  const [now, next] = [refine, refine + 1].map((level) => describeStats(itemId, level));
  return (
    <article className={styles.quest}>
      <h4>
        {title} → +{refine + 1}
        {isWorn && <span className={styles.role}> надет</span>}
      </h4>
      {now.map((stat, i) => (
        <p key={stat}>
          {stat} → <b>{next[i].split(' ').at(-1)}</b>
        </p>
      ))}
      <p className={owned < cost.count ? styles.missing : styles.reward}>
        {ITEM_VIEWS[cost.material].name}: {owned} / {cost.count}
      </p>
      <p className={gold < cost.gold ? styles.missing : styles.reward}>Монеты: {cost.gold}</p>
      <p>Шанс: {Math.round(cost.chance * 100)} %</p>
      <button
        className={styles.button}
        disabled={owned < cost.count || gold < cost.gold}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onRefine}
      >
        Точить
      </button>
    </article>
  );
};

/** Заточка снаряжения: и надетого, и того, что лежит в сумке. */
export const Refinery = ({ npcId }: { npcId: NpcId }) => {
  const gold = useGameStore((state) => state.gold);
  const equipment = useGameStore((state) => state.equipment);
  const inventory = useGameStore((state) => state.inventory);
  const items: { itemId: ItemId; refine: number; target: RefineTarget }[] = [
    ...EQUIP_SLOTS.flatMap((slot) => {
      const worn = equipment[slot];
      return worn ? [{ ...worn, target: { worn: slot } }] : [];
    }),
    ...inventory.flatMap((stack, bag) =>
      stack && getItem(stack.itemId).equip
        ? [{ itemId: stack.itemId, refine: stack.refine ?? 0, target: { bag } }]
        : [],
    ),
  ];
  return (
    <section>
      <div className={styles.subtitle}>
        <span>Заточка</span>
        <span>🪙 {gold}</span>
      </div>
      {items.map(({ itemId, refine, target }) => (
        <RefineCard
          key={'bag' in target ? target.bag : target.worn}
          itemId={itemId}
          refine={refine}
          isWorn={'worn' in target}
          onRefine={() => session.refineItem(npcId, target)}
        />
      ))}
      {items.length === 0 && <div className={styles.empty}>Точить пока нечего.</div>}
    </section>
  );
};
