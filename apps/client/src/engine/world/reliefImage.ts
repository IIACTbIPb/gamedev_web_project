import type { HeightGrid } from './terrainGeometry';

type Rgb = readonly [red: number, green: number, blue: number];

export interface ReliefPalette {
  /** Цвет земли по высоте над водой, метры; снизу вверх. */
  heights: readonly (readonly [height: number, color: Rgb])[];
  /** Чем покрыта земля: в том же порядке, что каналы карты покрытий. */
  coverage: readonly [Rgb, Rgb, Rgb];
  snow: Rgb;
  ice: Rgb;
  shallow: Rgb;
  deep: Rgb;
  /** На этой глубине вода набирает полный цвет, метры. */
  deepAt: number;
}

export interface ReliefSource {
  grid: HeightGrid;
  waterLevel: number;
  /** Квадратная карта покрытий той же местности: RGBA, доли 0..255. */
  coverage: { data: ArrayLike<number>; size: number };
  /** Цвет луга по местностям: RGB и сила, 0..255, тоже квадрат. */
  tint?: { data: ArrayLike<number>; size: number };
  /** Снежный покров: R — снег, G — лёд, 0..255. */
  snow?: { data: ArrayLike<number>; width: number; height: number };
  palette: ReliefPalette;
  width: number;
  height: number;
}

/** Свет с северо-запада, как принято на картах: иначе горы кажутся ямами. */
const LIGHT = [-0.5, 0.7, -0.5] as const;
/** Во сколько раз склоны на карте круче настоящих. */
const EXAGGERATION = 1.5;
const FLAT_SHADE = LIGHT[1];
const COLOR_STEPS_PER_METER = 4;
const TINT_SHARE = 0.75;
/** Дороги должны проступать и под снегом. */
const SNOW_SHARE = 0.68;

/** Освещённость каждой вершины: 1 — ровное место, меньше — склон в тени. */
const computeShades = ({ columns, rows, cellSize, heights }: HeightGrid): Float32Array => {
  const side = columns + 1;
  const shades = new Float32Array(side * (rows + 1));
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column < side; column++) {
      const index = row * side + column;
      const west = heights[column > 0 ? index - 1 : index];
      const east = heights[column < columns ? index + 1 : index];
      const north = heights[row > 0 ? index - side : index];
      const south = heights[row < rows ? index + side : index];
      const nx = ((west - east) / (2 * cellSize)) * EXAGGERATION;
      const nz = ((north - south) / (2 * cellSize)) * EXAGGERATION;
      const light = (nx * LIGHT[0] + LIGHT[1] + nz * LIGHT[2]) / Math.sqrt(nx * nx + 1 + nz * nz);
      shades[index] = 0.45 + (0.55 * Math.max(0, light)) / FLAT_SHADE;
    }
  return shades;
};

/** Таблица «высота → цвет»: перебирать палитру в каждой точке дорого. */
const createRamp = (stops: ReliefPalette['heights']): Float32Array => {
  const top = stops[stops.length - 1][0];
  const ramp = new Float32Array((Math.ceil(top * COLOR_STEPS_PER_METER) + 1) * 3);
  for (let step = 0; step < ramp.length / 3; step++) {
    const height = step / COLOR_STEPS_PER_METER;
    const next = Math.max(
      1,
      stops.findIndex(([stop]) => stop >= height),
    );
    const [low, from] = stops[next - 1];
    const [high, to] = stops[next];
    const share = Math.min(1, Math.max(0, (height - low) / (high - low)));
    for (let channel = 0; channel < 3; channel++)
      ramp[step * 3 + channel] = from[channel] + (to[channel] - from[channel]) * share;
  }
  return ramp;
};

/** Канал картинки в точке, 0..1; между точками — плавно. */
const sampleSmooth = (
  { data, width, height }: NonNullable<ReliefSource['snow']>,
  u: number,
  v: number,
  channel: number,
): number => {
  const x = Math.min(width - 1.001, Math.max(0, u * width - 0.5));
  const y = Math.min(height - 1.001, Math.max(0, v * height - 0.5));
  const column = Math.floor(x);
  const row = Math.floor(y);
  const at = (i: number, j: number) => data[((row + j) * width + column + i) * 4 + channel];
  const tx = x - column;
  const top = at(0, 0) * (1 - tx) + at(1, 0) * tx;
  const bottom = at(0, 1) * (1 - tx) + at(1, 1) * tx;
  return (top + (bottom - top) * (y - row)) / 255;
};

/** Рисует местность сверху: высоты цветом, склоны тенью, воду — по глубине. Север вверху. */
export const createReliefImage = (source: ReliefSource): ImageData => {
  const { grid, waterLevel, coverage, tint, snow, palette, width, height } = source;
  const { columns, rows, heights } = grid;
  const side = columns + 1;
  const shades = computeShades(grid);
  const ramp = createRamp(palette.heights);
  const lastStep = ramp.length / 3 - 1;
  const image = new ImageData(width, height);
  const pixels = image.data;

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const gz = v * rows;
    const row = Math.min(rows - 1, Math.floor(gz));
    const tz = gz - row;
    const cz = Math.min(coverage.size - 1.001, Math.max(0, v * coverage.size - 0.5));
    const coverageRow = Math.floor(cz);
    const sz = cz - coverageRow;

    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const gx = u * columns;
      const column = Math.min(columns - 1, Math.floor(gx));
      const tx = gx - column;
      const corner = row * side + column;
      const blend = (values: Float32Array) =>
        (values[corner] * (1 - tx) + values[corner + 1] * tx) * (1 - tz) +
        (values[corner + side] * (1 - tx) + values[corner + side + 1] * tx) * tz;

      const altitude = blend(heights) - waterLevel;
      const target = (py * width + px) * 4;
      pixels[target + 3] = 255;

      if (altitude < 0) {
        const depth = Math.min(1, -altitude / palette.deepAt);
        for (let channel = 0; channel < 3; channel++)
          pixels[target + channel] =
            palette.shallow[channel] + (palette.deep[channel] - palette.shallow[channel]) * depth;
        continue;
      }

      const cx = Math.min(coverage.size - 1.001, Math.max(0, u * coverage.size - 0.5));
      const coverageColumn = Math.floor(cx);
      const sx = cx - coverageColumn;
      const texel = (coverageRow * coverage.size + coverageColumn) * 4;
      const below = texel + coverage.size * 4;
      const step = Math.min(lastStep, Math.round(altitude * COLOR_STEPS_PER_METER)) * 3;
      let red = ramp[step];
      let green = ramp[step + 1];
      let blue = ramp[step + 2];
      if (tint) {
        const row = Math.floor(v * tint.size);
        const at = (row * tint.size + Math.floor(u * tint.size)) * 4;
        // В горах цвет луга не нужен: там скалы.
        const share = (tint.data[at + 3] / 255) * TINT_SHARE * Math.max(0, 1 - altitude / 45);
        red += (tint.data[at] - red) * share;
        green += (tint.data[at + 1] - green) * share;
        blue += (tint.data[at + 2] - blue) * share;
      }
      for (let layer = 0; layer < 3; layer++) {
        const share =
          ((coverage.data[texel + layer] * (1 - sx) + coverage.data[texel + 4 + layer] * sx) *
            (1 - sz) +
            (coverage.data[below + layer] * (1 - sx) + coverage.data[below + 4 + layer] * sx) *
              sz) /
          255;
        const color = palette.coverage[layer];
        red += (color[0] - red) * share;
        green += (color[1] - green) * share;
        blue += (color[2] - blue) * share;
      }

      if (snow) {
        const cover = sampleSmooth(snow, u, v, 0) * SNOW_SHARE;
        const ice = sampleSmooth(snow, u, v, 1);
        const [r, g, b] = palette.snow.map((tone, i) => tone + (palette.ice[i] - tone) * ice);
        red += (r - red) * cover;
        green += (g - green) * cover;
        blue += (b - blue) * cover;
      }

      const shade = blend(shades);
      pixels[target] = red * shade;
      pixels[target + 1] = green * shade;
      pixels[target + 2] = blue * shade;
    }
  }
  return image;
};
