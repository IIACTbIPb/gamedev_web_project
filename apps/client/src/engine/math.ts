/** Кратчайшая разница углов в диапазоне [-π, π]. */
export const angleDelta = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const lerpAngle = (from: number, to: number, t: number): number =>
  from + angleDelta(from, to) * t;

/** Доля пути за кадр, не зависящая от FPS. */
export const dampFactor = (speed: number, delta: number): number => 1 - Math.exp(-speed * delta);
