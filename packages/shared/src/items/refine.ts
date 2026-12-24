import type { StatModifier } from '../combat';
import { getItem, type ItemId, type ItemStack } from './items';

export interface RefineStep {
  /** Вероятность успеха, 0..1. При неудаче пропадает только плата. */
  chance: number;
  material: ItemId;
  count: number;
}

/** Шаги заточки: первый — с +0 на +1. Трофеи тем реже, чем выше уровень. */
const REFINE_STEPS: readonly RefineStep[] = [
  { chance: 1, material: 'boarTusk', count: 3 },
  { chance: 1, material: 'wolfPelt', count: 3 },
  { chance: 1, material: 'wolfPelt', count: 5 },
  { chance: 0.8, material: 'bearClaw', count: 3 },
  { chance: 0.7, material: 'bearClaw', count: 5 },
  { chance: 0.6, material: 'banditBadge', count: 10 },
  { chance: 0.45, material: 'tigerPelt', count: 4 },
  { chance: 0.35, material: 'tigerPelt', count: 6 },
  { chance: 0.25, material: 'tigerPelt', count: 10 },
];

export const MAX_REFINE = REFINE_STEPS.length;

/** Каждый уровень добавляет такую долю от исходных характеристик. */
const BONUS_PER_LEVEL = 0.1;
/** Плата за шаг — доля цены предмета, помноженная на новый уровень. */
const GOLD_PER_LEVEL = 0.25;
/** Доля цены, на которую каждый уровень поднимает стоимость. Меньше платы за любой шаг. */
const VALUE_PER_LEVEL = 0.2;

/** Что нужно для следующего уровня; null — точить нечего или уже некуда. */
export const getRefineCost = (
  itemId: ItemId,
  refine: number,
): (RefineStep & { gold: number }) | null => {
  const { equip, value } = getItem(itemId);
  const step = REFINE_STEPS[refine];
  if (!equip || !step) return null;
  return { ...step, gold: Math.round(value * GOLD_PER_LEVEL * (refine + 1)) };
};

export const getRefinedModifiers = (itemId: ItemId, refine: number): StatModifier[] =>
  (getItem(itemId).equip?.modifiers ?? []).map((modifier) => {
    const { stat, add, multiply } = modifier;
    const scale = 1 + BONUS_PER_LEVEL * refine;
    return {
      stat,
      ...(add !== undefined && { add: Math.round(add * scale) }),
      ...(multiply !== undefined && { multiply: 1 + (multiply - 1) * scale }),
    };
  });

/** За сколько торговец возьмёт стопку. */
export const getSellPrice = ({ itemId, quantity, refine = 0 }: ItemStack): number =>
  Math.round(getItem(itemId).value * quantity * (1 + VALUE_PER_LEVEL * refine));

export const countItems = (inventory: readonly (ItemStack | null)[], itemId: ItemId): number =>
  inventory.reduce((sum, stack) => sum + (stack?.itemId === itemId ? stack.quantity : 0), 0);
