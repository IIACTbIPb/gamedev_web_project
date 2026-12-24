// Функции берём из Math заранее: они вызываются десятки миллионов раз.
const { abs, floor, imul, max, min } = Math;

/** Псевдослучайное число 0..1 для целой точки. Только целочисленная арифметика: одинаково везде. */
export const hash = (x: number, y: number, seed: number): number => {
  let h = imul(x, 374761393) ^ imul(y, 668265263) ^ imul(seed, 1442695041);
  h = imul(h ^ (h >>> 13), 1274126177);
  h = imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export const smoothstep = (from: number, to: number, value: number): number => {
  const t = min(1, max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Плавный шум 0..1. */
export const noise = (x: number, y: number, seed: number): number => {
  const xi = floor(x);
  const yi = floor(y);
  const tx = smoothstep(0, 1, x - xi);
  const ty = smoothstep(0, 1, y - yi);
  const top = hash(xi, yi, seed) * (1 - tx) + hash(xi + 1, yi, seed) * tx;
  const bottom = hash(xi, yi + 1, seed) * (1 - tx) + hash(xi + 1, yi + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
};

/** Несколько слоёв шума разного масштаба, 0..1. */
export const fractalNoise = (x: number, y: number, seed: number, octaves: number): number => {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, seed + i) * amplitude;
    total += amplitude;
    amplitude /= 2;
    x *= 2;
    y *= 2;
  }
  return sum / total;
};

/** Острые гребни, 0..1. */
export const ridgedNoise = (x: number, y: number, seed: number, octaves: number): number => {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += (1 - abs(noise(x, y, seed + i) * 2 - 1)) * amplitude;
    total += amplitude;
    amplitude /= 2;
    x *= 2.1;
    y *= 2.1;
  }
  return sum / total;
};
