import type { AbilityDefinition } from './abilities';

const DEGREES = Math.PI / 180;

interface Swing {
  damage: number;
  range: number;
  /** Половина сектора поражения, градусы. */
  halfAngle: number;
  castTime: number;
  windup: number;
  travel: number;
}

const swing = ({ damage, range, halfAngle, castTime, ...timing }: Swing): AbilityDefinition => ({
  delivery: { type: 'melee', range, halfAngle: halfAngle * DEGREES },
  effects: [{ type: 'damage', amount: damage }],
  cooldown: castTime,
  castTime,
  ...timing,
});

/**
 * Базовая атака мечом: связка из четырёх взмахов, одна на все классы. Пока атаку держат, взмахи
 * идут друг за другом и связка начинается сначала; отпустили — герой доводит начатый взмах.
 *
 * Время и сдвиг сняты с движения, см. ATTACK_STEPS и PACE в apps/client/scripts/attack.mjs: разойдутся —
 * стопы поедут по земле, а урон не совпадёт с ударом.
 */
export const SWORD_ATTACK: readonly AbilityDefinition[] = [
  // Рубка справа сверху
  swing({ damage: 27, range: 3.4, halfAngle: 60, castTime: 0.567, windup: 0.23, travel: 0.7 }),
  // Широкий обратный удар
  swing({ damage: 27, range: 3.4, halfAngle: 90, castTime: 0.513, windup: 0.23, travel: 0.5 }),
  // Взмах снизу вверх
  swing({ damage: 30, range: 3.4, halfAngle: 75, castTime: 0.6345, windup: 0.32, travel: 0.7 }),
  // Удар сверху двумя руками
  swing({ damage: 43, range: 3.8, halfAngle: 45, castTime: 1.1205, windup: 0.45, travel: 0.9 }),
];
