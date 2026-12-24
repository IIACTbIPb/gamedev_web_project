import type { EquipItemId } from '@game/shared';

export interface ArmorView {
  /**
   * Модель, где есть только тело: голова, скелет и движения остаются от героя, поэтому
   * кости должны называться так же. Собирает её `assets:optimize`.
   */
  url: string;
  /** Цвет свечения высокой заточки. */
  glow: string;
  /** Цвета искр предельной заточки. */
  sparks: readonly string[];
  /**
   * Из чего сделан доспех. Заточка превращает сталь в полированный металл; у `cloth` стали
   * мало, поэтому там переливается ещё и сама ткань.
   */
  fabric: 'steel' | 'cloth';
}

export const ARMOR_VIEWS: Record<EquipItemId, ArmorView> = {
  warriorArmor10: {
    url: '/heroes/armor/warrior-10.glb',
    glow: '#ff5a2a',
    sparks: ['#ffb347', '#ff7a2a', '#ffe2a8'],
    fabric: 'steel',
  },
};

/** Как доспех выглядит при заточке, доли от 0 до 1. */
export interface RefineLook {
  /** Насколько весь доспех светлее. */
  polish: number;
  /** Полированный металл: отражения и отблески на стали, переливы на ткани. */
  metal: number;
  /** Свечение по краям. */
  glow: number;
  /** Мерцающие искорки на металле. */
  sparkle: number;
}

/** С какого уровня что появляется; ниже первой строки доспех обычный. */
const REFINE_LOOKS: readonly (RefineLook & { from: number })[] = [
  { from: 4, polish: 0.35, metal: 0, glow: 0, sparkle: 0 },
  { from: 5, polish: 0.35, metal: 0.6, glow: 0, sparkle: 0 },
  { from: 6, polish: 0.4, metal: 0.85, glow: 0, sparkle: 0 },
  { from: 7, polish: 0.45, metal: 1, glow: 0.45, sparkle: 0 },
  { from: 8, polish: 0.45, metal: 1, glow: 0.8, sparkle: 0 },
  { from: 9, polish: 0.5, metal: 1, glow: 1, sparkle: 1 },
];

export const getRefineLook = (refine: number): RefineLook | undefined =>
  REFINE_LOOKS.findLast(({ from }) => refine >= from);
