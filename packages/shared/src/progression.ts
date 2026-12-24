export const MAX_LEVEL = 30;

/** Опыт, чтобы с уровня `level` перейти на следующий. */
export const xpToNextLevel = (level: number): number => Math.round(100 * level ** 1.5);

export interface Progress {
  level: number;
  /** Опыт, накопленный на текущем уровне. */
  xp: number;
}

/** Начисляет опыт; лишний переносится на следующий уровень. */
export const addXp = ({ level, xp }: Progress, amount: number): Progress => {
  let total = xp + amount;
  while (level < MAX_LEVEL && total >= xpToNextLevel(level)) {
    total -= xpToNextLevel(level);
    level++;
  }
  return { level, xp: level === MAX_LEVEL ? 0 : total };
};
