import {
  QUESTS,
  canAcceptQuest,
  getBuyPrice,
  getNpc,
  getQuestProgress,
  getSellPrice,
  type ItemId,
  type NpcId,
  type QuestId,
} from '@game/shared';
import type { MouseEvent } from 'react';
import { ITEM_VIEWS, describeItem, getItemName } from '@/content/items';
import { NPC_VIEWS, QUEST_VIEWS } from '@/content/npcs';
import { session } from '@/game/network/session';
import { useGameStore } from '@/state';
import { Refinery } from './Refinery';
import styles from './NpcDialog.module.css';

/** Клик не забирает фокус: иначе пробел нажимал бы кнопку вместо прыжка. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

const describeReward = (id: QuestId): string => {
  const { xp, gold, items = [] } = QUESTS[id].reward;
  const parts = items.map(({ itemId, quantity }) => `${ITEM_VIEWS[itemId].name} ×${quantity}`);
  return [`${xp} опыта`, `${gold} монет`, ...parts].join(', ');
};

const Quest = ({ id }: { id: QuestId }) => {
  const quests = useGameStore((state) => state.quests);
  const inventory = useGameStore((state) => state.inventory);
  const { title, offer, goal } = QUEST_VIEWS[id];
  const { count } = QUESTS[id].objective;
  const isTaken = quests[id] !== undefined;
  const progress = getQuestProgress(id, quests, inventory);

  return (
    <article className={styles.quest}>
      <h4>{title}</h4>
      <p>{isTaken ? `${goal}: ${progress} / ${count}` : offer}</p>
      <p className={styles.reward}>Награда: {describeReward(id)}</p>
      <button
        className={styles.button}
        disabled={isTaken && progress < count}
        onMouseDown={keepFocus}
        onClick={() => (isTaken ? session.completeQuest(id) : session.acceptQuest(id))}
      >
        {isTaken ? 'Сдать' : 'Взяться'}
      </button>
    </article>
  );
};

const Quests = ({ ids }: { ids: readonly QuestId[] }) => {
  const quests = useGameStore((state) => state.quests);
  const visible = ids.filter((id) => canAcceptQuest(id, quests) || quests[id]?.isDone === false);
  return (
    <section>
      <div className={styles.subtitle}>Задания</div>
      {visible.map((id) => (
        <Quest key={id} id={id} />
      ))}
      {visible.length === 0 && <div className={styles.empty}>Для вас пока ничего нет.</div>}
    </section>
  );
};

interface GoodsProps {
  itemId: ItemId;
  quantity?: number;
  refine?: number;
  price: number;
  isDisabled?: boolean;
  onClick: () => void;
}

const Goods = ({ itemId, quantity, refine, price, isDisabled, onClick }: GoodsProps) => {
  const { symbol } = ITEM_VIEWS[itemId];
  return (
    <button
      className={styles.item}
      title={describeItem(itemId, refine)}
      disabled={isDisabled}
      onMouseDown={keepFocus}
      onClick={onClick}
    >
      <span className={styles.symbol}>{symbol}</span>
      <span className={styles.itemName}>
        {getItemName(itemId, refine)}
        {quantity !== undefined && ` ×${quantity}`}
      </span>
      <span className={styles.price}>🪙 {price}</span>
    </button>
  );
};

const Shop = ({ npcId, items }: { npcId: NpcId; items: readonly ItemId[] }) => {
  const gold = useGameStore((state) => state.gold);
  const inventory = useGameStore((state) => state.inventory);
  const isEmpty = inventory.every((stack) => stack === null);
  return (
    <>
      <section>
        <div className={styles.subtitle}>
          <span>Купить</span>
          <span>🪙 {gold}</span>
        </div>
        <div className={styles.goods}>
          {items.map((itemId) => (
            <Goods
              key={itemId}
              itemId={itemId}
              price={getBuyPrice(itemId)}
              isDisabled={gold < getBuyPrice(itemId)}
              onClick={() => session.buyItem(npcId, itemId, 1)}
            />
          ))}
        </div>
      </section>
      <section>
        <div className={styles.subtitle}>Продать стопку</div>
        <div className={styles.goods}>
          {inventory.map(
            (stack, slot) =>
              stack && (
                <Goods
                  key={slot}
                  itemId={stack.itemId}
                  quantity={stack.quantity}
                  refine={stack.refine}
                  price={getSellPrice(stack)}
                  onClick={() => session.sellItem(npcId, slot)}
                />
              ),
          )}
          {isEmpty && <div className={styles.empty}>Сумка пуста.</div>}
        </div>
      </section>
    </>
  );
};

/** Разговор с жителем: задания и торговля. Закрывается, если отойти. */
export const NpcDialog = () => {
  const npcId = useGameStore((state) => state.dialogNpc);
  const close = useGameStore((state) => state.closeDialog);
  if (!npcId) return null;

  const { name, role, greeting } = NPC_VIEWS[npcId];
  const { quests, shop, refines } = getNpc(npcId);
  return (
    <section className={styles.dialog} aria-label={name}>
      <div className={styles.header}>
        <div>
          <h3 className={styles.name}>{name}</h3>
          <span className={styles.role}>{role}</span>
        </div>
        <button className={styles.close} aria-label="Закончить разговор" onClick={close}>
          ✕
        </button>
      </div>
      <p className={styles.greeting}>«{greeting}»</p>
      {quests && <Quests ids={quests} />}
      {refines && <Refinery npcId={npcId} />}
      {shop && <Shop npcId={npcId} items={shop} />}
    </section>
  );
};
