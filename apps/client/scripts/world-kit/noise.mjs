/** Бесшовный шум: значения повторяются через `period` клеток, поэтому текстуры стыкуются. */

export const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export const createRandom = (seed) => {
  let index = 0;
  return () => hash(index++, 17, seed);
};

export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (from, to, value) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const wrap = (value, period) => ((value % period) + period) % period;

const valueNoise = (x, y, periodX, periodY, seed) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = smoothstep(0, 1, x - xi);
  const ty = smoothstep(0, 1, y - yi);
  const at = (i, j) => hash(wrap(xi + i, periodX), wrap(yi + j, periodY), seed);
  return lerp(lerp(at(0, 0), at(1, 0), tx), lerp(at(0, 1), at(1, 1), tx), ty);
};

/** u, v — 0..1 по текстуре; cellsX/Y — сколько клеток крупнейшего слоя помещается. */
export const fbm = (u, v, cellsX, cellsY, seed, octaves = 5) => {
  let sum = 0;
  let total = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const scale = 2 ** i;
    sum +=
      valueNoise(u * cellsX * scale, v * cellsY * scale, cellsX * scale, cellsY * scale, seed + i) *
      amplitude;
    total += amplitude;
    amplitude *= 0.5;
  }
  return sum / total;
};

/** Ячейки Вороного: расстояние до границы и номер ячейки. Для камней и булыжника. */
export const cells = (u, v, count, seed, jitter = 0.8) => {
  const x = u * count;
  const y = v * count;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let nearest = 9;
  let second = 9;
  let id = 0;
  let offset = [0, 0];
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const cx = wrap(xi + i, count);
      const cy = wrap(yi + j, count);
      const px = xi + i + 0.5 + (hash(cx, cy, seed) - 0.5) * jitter;
      const py = yi + j + 0.5 + (hash(cx, cy, seed + 1) - 0.5) * jitter;
      const distance = Math.hypot(x - px, y - py);
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
        id = hash(cx, cy, seed + 2);
        offset = [x - px, y - py];
      } else if (distance < second) second = distance;
    }
  return { edge: second - nearest, center: nearest, id, offset };
};
