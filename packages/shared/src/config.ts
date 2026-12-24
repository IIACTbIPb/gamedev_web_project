/** Частота симуляции и рассылки снапшотов. */
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/**
 * Насколько в прошлом клиент рисует чужих игроков. Два тика гарантируют, что
 * всегда есть пара снапшотов для интерполяции, даже если один потерялся.
 */
export const INTERPOLATION_DELAY_MS = TICK_MS * 2;

/** Дальше стольких метров сервер не присылает ни мобов, ни игроков. */
export const VIEW_RADIUS = 60;

/** Капсула существа: начало координат — у ног. */
export const ACTOR_CAPSULE = { radius: 0.5, halfHeight: 1, centerY: 1.5 } as const;

/** Импульс прыжка/скилла даёт прибавку к скорости, которую сервер обязан допускать. */
export const MAX_IMPULSE_SPEED = 6;

export const PROJECTILE_GRAVITY = 10;
/** Сколько стрела торчит в препятствии перед исчезновением. */
export const PROJECTILE_STUCK_MS = 3000;

/** Ниже этой высоты считаем, что игрок выпал с карты. */
export const VOID_Y = -15;
