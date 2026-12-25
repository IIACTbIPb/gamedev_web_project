import type { Effect } from '../combat';
import type { EquipDefinition, EquipSlot } from './equipment';

export interface ItemDefinition {
  /** Сколько штук помещается в одну ячейку. */
  maxStack: number;
  /** За сколько монет предмет берёт торговец. */
  value: number;
  /** Что происходит при использовании; без этого поля предмет просто лежит в сумке. */
  use?: { effects: readonly Effect[]; cooldown: number };
  /** Снаряжение: куда надевается, кому подходит и что даёт. */
  equip?: EquipDefinition;
}

const food = (amount: number, cooldown = 5) => ({
  effects: [{ type: 'heal' as const, amount }],
  cooldown,
});

/** Предметы. Ключи хранятся в базе данных: переименование требует миграции. */
export const ITEMS = {
  healthPotion: { maxStack: 20, value: 6, use: food(60) },
  greaterPotion: { maxStack: 20, value: 18, use: food(160) },
  riceCake: { maxStack: 20, value: 2, use: food(25) },

  // Рыба: можно съесть или продать
  carp: { maxStack: 20, value: 8, use: food(30) },
  catfish: { maxStack: 20, value: 16, use: food(55) },
  goldenKoi: { maxStack: 10, value: 90 },
  oldBoot: { maxStack: 20, value: 1 },

  // Трофеи
  boarTusk: { maxStack: 50, value: 9 },
  wolfPelt: { maxStack: 50, value: 13 },
  bearClaw: { maxStack: 50, value: 24 },
  tigerPelt: { maxStack: 50, value: 40 },
  frostPelt: { maxStack: 50, value: 46 },
  leopardPelt: { maxStack: 50, value: 60 },
  iceClaw: { maxStack: 50, value: 78 },
  banditBadge: { maxStack: 99, value: 15 },

  // Оружие
  crimsonSword10: {
    maxStack: 1,
    value: 260,
    equip: {
      slot: 'weapon',
      level: 10,
      modifiers: [{ stat: 'power', multiply: 1.3 }],
    },
  },
  demonSword20: {
    maxStack: 1,
    value: 900,
    equip: {
      slot: 'weapon',
      level: 20,
      modifiers: [{ stat: 'power', multiply: 1.5 }],
    },
  },

  // Доспехи
  warriorArmor10: {
    maxStack: 1,
    value: 300,
    equip: {
      slot: 'armor',
      classId: 'Warrior',
      level: 10,
      modifiers: [
        { stat: 'armor', add: 40 },
        { stat: 'maxHp', add: 80 },
      ],
    },
  },
} as const satisfies Record<string, ItemDefinition>;

export type ItemId = keyof typeof ITEMS;

/** Предметы, которые можно надеть. */
export type EquipItemId = {
  [Id in ItemId]: (typeof ITEMS)[Id] extends { equip: EquipDefinition } ? Id : never;
}[ItemId];

/** Предметы одного места: у каждого вида снаряжения своё представление на клиенте. */
export type ItemIdInSlot<Slot extends EquipSlot> = {
  [Id in EquipItemId]: (typeof ITEMS)[Id]['equip']['slot'] extends Slot ? Id : never;
}[EquipItemId];

export const getItem = (id: ItemId): ItemDefinition => ITEMS[id];

export const isItemId = (id: string): id is ItemId => Object.hasOwn(ITEMS, id);

/** Во сколько раз торговец продаёт дороже, чем покупает. */
const SHOP_MARKUP = 3;

export const getBuyPrice = (id: ItemId): number => getItem(id).value * SHOP_MARKUP;

export interface ItemStack {
  itemId: ItemId;
  quantity: number;
  /** Уровень заточки снаряжения; нет — не заточено. */
  refine?: number;
}

export const INVENTORY_SIZE = 20;

/** Ячейки сумки; пустая — null. */
export type InventorySlots = (ItemStack | null)[];
