import {
  getItem,
  getRefinedModifiers,
  type EquipProblem,
  type EquipSlot,
  type ItemId,
  type StatId,
} from '@game/shared';
import { CLASS_NAMES } from './classNames';

export interface ItemView {
  name: string;
  description: string;
  symbol: string;
}

export const ITEM_VIEWS: Record<ItemId, ItemView> = {
  greaterPotion: {
    name: 'Большое зелье',
    description: 'Восстанавливает 160 здоровья',
    symbol: '⚗️',
  },
  riceCake: { name: 'Рисовый пирожок', description: 'Восстанавливает 25 здоровья', symbol: '🍙' },
  carp: { name: 'Карп', description: 'Восстанавливает 30 здоровья', symbol: '🐟' },
  catfish: { name: 'Сом', description: 'Восстанавливает 55 здоровья', symbol: '🐠' },
  goldenKoi: {
    name: 'Золотой карп',
    description: 'Редкая удача: торговцы дорого платят',
    symbol: '🎏',
  },
  oldBoot: { name: 'Старый сапог', description: 'Кто-то по нему скучает', symbol: '🥾' },
  boarTusk: { name: 'Клык кабана', description: 'Трофей', symbol: '🦷' },
  wolfPelt: { name: 'Волчья шкура', description: 'Трофей', symbol: '🐺' },
  bearClaw: { name: 'Медвежий коготь', description: 'Трофей', symbol: '🐾' },
  tigerPelt: { name: 'Тигровая шкура', description: 'Трофей', symbol: '🐯' },
  frostPelt: { name: 'Морозная шкура', description: 'Трофей: не тает даже у костра', symbol: '❄️' },
  leopardPelt: { name: 'Шкура барса', description: 'Трофей', symbol: '🐆' },
  iceClaw: { name: 'Ледяной коготь', description: 'Трофей', symbol: '🧊' },
  healthPotion: {
    name: 'Зелье здоровья',
    description: 'Восстанавливает 60 здоровья',
    symbol: '🧪',
  },
  banditBadge: { name: 'Знак бандита', description: 'Трофей', symbol: '🎖️' },
  warriorArmor10: {
    name: 'Доспех багровой стали',
    description: 'Воронёная сталь с рогатыми наплечниками',
    symbol: '🛡️',
  },
};

export const SLOT_NAMES: Record<EquipSlot, string> = { armor: 'Доспех' };

export const EQUIP_PROBLEMS: Record<EquipProblem, string> = {
  notEquipment: 'Это нельзя надеть',
  wrongClass: 'Не для вашего класса',
  lowLevel: 'Не хватает уровня',
};

const STAT_NAMES: Record<StatId, string> = {
  maxHp: 'Здоровье',
  moveSpeed: 'Скорость',
  power: 'Сила',
  armor: 'Защита',
};

/** Название с заточкой: «Доспех +7». */
export const getItemName = (id: ItemId, refine = 0): string =>
  refine > 0 ? `${ITEM_VIEWS[id].name} +${refine}` : ITEM_VIEWS[id].name;

/** Характеристики снаряжения с учётом заточки: «Защита +40». */
export const describeStats = (id: ItemId, refine = 0): string[] =>
  getRefinedModifiers(id, refine).map(({ stat, add, multiply }) =>
    add === undefined
      ? `${STAT_NAMES[stat]} ×${multiply}`
      : `${STAT_NAMES[stat]} ${add > 0 ? '+' : ''}${add}`,
  );

/** Подсказка к предмету: описание, а у снаряжения ещё требования и характеристики. */
export const describeItem = (id: ItemId, refine = 0): string => {
  const { description } = ITEM_VIEWS[id];
  const name = getItemName(id, refine);
  const { equip } = getItem(id);
  if (!equip) return `${name}. ${description}`;
  return [
    name,
    description,
    `${CLASS_NAMES[equip.classId]}, с ${equip.level} уровня`,
    ...describeStats(id, refine),
  ].join('\n');
};
