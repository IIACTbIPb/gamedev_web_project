import type { HealthEffect, StatusId } from './statuses';

/**
 * Что происходит с целью. Навык, предмет или ловушка — это список таких эффектов,
 * поэтому большинство новых умений собирается из готовых частей без кода.
 */
export type Effect =
  | HealthEffect
  | { type: 'applyStatus'; status: StatusId; duration: number }
  | { type: 'removeStatus'; status: StatusId };

/** Как навык находит цели. */
export type Delivery =
  | { type: 'self' }
  /** `halfAngle` — половина сектора поражения, радианы. */
  | { type: 'melee'; range: number; halfAngle: number }
  /** Удерживаем — целимся, отпускаем — стреляем. `lifetime` — секунды полёта. */
  | { type: 'projectile'; speed: number; lifetime: number };

export interface AbilityDefinition {
  delivery: Delivery;
  /** Применяются к каждой найденной цели в момент контакта. */
  effects: readonly Effect[];
  /** Применяются к самому герою в начале каста. */
  onCast?: readonly Effect[];
  /** Секунды до повторного применения. */
  cooldown: number;
  /** Секунды, на которые герой занят и не может двигаться. */
  castTime: number;
  /** Секунды от нажатия до контакта — момент удара в анимации. */
  windup: number;
  /** Сколько метров герой проходит вперёд за время каста. */
  travel?: number;
  /** Импульс вверх в начале каста. */
  launchImpulse?: number;
}

export const ABILITY_SLOTS = ['primary', 'skill1', 'skill2'] as const;
export type AbilitySlot = (typeof ABILITY_SLOTS)[number];
