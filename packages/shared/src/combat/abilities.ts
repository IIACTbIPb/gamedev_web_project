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
  /**
   * Волна расходится от героя и ранит каждого, до кого дошла, по одному разу. Стены её держат.
   * `speed` — метров в секунду.
   */
  | { type: 'wave'; range: number; halfAngle: number; speed: number }
  /**
   * Вихрь: `duration` секунд ранит всех вокруг героя, каждого по разу. Герой в это время движется,
   * и круг едет вместе с ним.
   */
  | { type: 'whirl'; range: number; duration: number }
  /** Удерживаем — целимся, отпускаем — стреляем. `lifetime` — секунды полёта. */
  | { type: 'projectile'; speed: number; lifetime: number };

export interface AbilityDefinition {
  delivery: Delivery;
  /** Без оружия в руке навыка нет. */
  needsWeapon?: boolean;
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

/** Навыки на горячих клавишах. */
export const SKILL_SLOTS = ['skill1', 'skill2', 'skill3', 'skill4'] as const;
export const ABILITY_SLOTS = ['primary', ...SKILL_SLOTS] as const;
export type AbilitySlot = (typeof ABILITY_SLOTS)[number];
