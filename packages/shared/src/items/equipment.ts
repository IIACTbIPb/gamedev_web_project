import type { ClassId, HeroId } from '../archetypes';
import type { StatModifier } from '../combat';
import { getItem, isItemId, type EquipItemId, type ItemId } from './items';
import { getRefinedModifiers } from './refine';

/** Места для снаряжения. Новое место — строка здесь и подпись в интерфейсе. */
export const EQUIP_SLOTS = ['armor'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];

export interface EquipDefinition {
  slot: EquipSlot;
  /** Кому подходит и с какого уровня. */
  classId: ClassId;
  level: number;
  /** Характеристики без заточки. */
  modifiers: readonly StatModifier[];
}

export interface WornItem {
  itemId: EquipItemId;
  refine: number;
}

/** Что надето. Пустых мест в объекте нет. */
export type Equipment = Partial<Record<EquipSlot, WornItem>>;

export type EquipProblem = 'notEquipment' | 'wrongClass' | 'lowLevel';

/** Почему предмет нельзя надеть; null — можно. Решает сервер, клиент лишь подсказывает. */
export const getEquipProblem = (
  itemId: ItemId,
  classId: HeroId,
  level: number,
): EquipProblem | null => {
  const { equip } = getItem(itemId);
  if (!equip) return 'notEquipment';
  if (equip.classId !== classId) return 'wrongClass';
  return level < equip.level ? 'lowLevel' : null;
};

export const getEquipmentModifiers = (equipment: Equipment): StatModifier[] =>
  EQUIP_SLOTS.flatMap((slot) => {
    const worn = equipment[slot];
    return worn ? getRefinedModifiers(worn.itemId, worn.refine) : [];
  });

export const isEquipItemId = (id: string): id is EquipItemId =>
  isItemId(id) && getItem(id).equip !== undefined;
