/** Характеристики существа. Новая характеристика — новое поле здесь и в описаниях архетипов. */
export interface Stats {
  maxHp: number;
  /** Метры в секунду. */
  moveSpeed: number;
  /** Множитель наносимого урона: 1 — как написано в навыке. */
  power: number;
  /** Каждые 100 единиц делят входящий урон ещё на один «слой»: 100 → 1/2, 200 → 1/3. */
  armor: number;
}

export type StatId = keyof Stats;

/** Поправка от статуса, а в будущем — от экипировки или таланта. */
export interface StatModifier {
  stat: StatId;
  add?: number;
  multiply?: number;
}

/**
 * Итог = (база + прирост за уровни + сумма add) × произведение multiply.
 * Порядок поправок не влияет на результат.
 */
export const computeStats = (
  base: Stats,
  growth: Partial<Stats>,
  level: number,
  modifiers: Iterable<StatModifier>,
): Stats => {
  const stats = { ...base };
  const factors: Stats = { maxHp: 1, moveSpeed: 1, power: 1, armor: 1 };
  for (const stat of Object.keys(stats) as StatId[]) {
    stats[stat] += (growth[stat] ?? 0) * (level - 1);
  }
  for (const { stat, add = 0, multiply = 1 } of modifiers) {
    stats[stat] += add;
    factors[stat] *= multiply;
  }
  for (const stat of Object.keys(stats) as StatId[]) stats[stat] *= factors[stat];
  stats.maxHp = Math.round(stats.maxHp);
  return stats;
};

export const computeDamage = (amount: number, power: number, armor: number): number =>
  Math.max(1, Math.round((amount * power * 100) / (100 + Math.max(0, armor))));
