/** Как снаряжение выглядит при заточке, доли от 0 до 1. Одинаково для доспехов и оружия. */
export interface RefineLook {
  /** Насколько весь предмет светлее. */
  polish: number;
  /** Полированный металл: отражения и отблески на стали, переливы на ткани. */
  metal: number;
  /** Свечение: у доспеха по краям, у оружия — ещё ореол вокруг и накал стали. */
  glow: number;
  /** Мерцающие искорки на металле. */
  sparkle: number;
}

/** С какого уровня что появляется; ниже первой строки предмет обычный. */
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
