import { SWORD_ATTACK } from '@game/shared';

/** Сколько секунд после взмаха связку ещё можно продолжить, а не начинать сначала. */
const GRACE = 0.35;

/** Связка своего героя: какой взмах следующий и до какого времени он продолжит её. */
let next = 0;
let until = 0;

export const getComboStep = (now: number): number => (now <= until ? next : 0);

export const advanceCombo = (step: number, now: number, castTime: number): void => {
  next = (step + 1) % SWORD_ATTACK.length;
  until = now + castTime + GRACE;
};

/** Сервер взмах не принял: продолжать нечего. */
export const resetCombo = (): void => {
  until = 0;
};
