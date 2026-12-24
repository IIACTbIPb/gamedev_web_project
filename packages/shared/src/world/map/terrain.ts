import type { Bounds, Clearing, Lake, Point, TerrainDefinition } from '../types';
import { fractalNoise, noise, ridgedNoise, smoothstep } from './noise';
import { Polyline } from './polyline';

const { abs, ceil, floor, hypot, max, min } = Math;

/** Чем покрыта земля в точке: доли 0..1, остальное — трава. */
export interface Surface {
  dirt: number;
  cobble: number;
  sand: number;
  ice: number;
  rock: number;
}

/** Ровная площадка под постройкой. */
export interface Pad {
  x: number;
  z: number;
  radius: number;
  height: number;
}

const SQUARE = 4;
/** Долина реки: холмы поднимаются на этом расстоянии от воды. */
const VALLEY = { from: 16, to: 80 };
/** На этой полосе ровное место переходит в холмы. */
const CALM_BLEND = 90;

/** Расстояние от берега озера: отрицательное — внутри. */
const getLakeDistance = ({ center, radius }: Lake, x: number, z: number): number =>
  (hypot((x - center[0]) / radius[0], (z - center[1]) / radius[1]) - 1) * min(...radius);

/** Расставляет площадки, зная высоту луга в любой точке. */
export type PadPlacer = (getHeight: (at: Point) => number) => readonly Pad[];

/** Шаг сетки высот, метры. */
const CELL = 1.6;
/** Горы видны и за границей, куда можно дойти. */
const MARGIN = 80;
/** Полоса, на которой площадка переходит в неровный луг. */
const PAD_BLEND = 7;
const ROAD_BLEND = 5;
/** Берег замёрзшего озера кончается на этой доле его радиуса. */
const ICE_BANK = 1.45;
/** Пологий берег озера. */
const LAKE_BANK = 12;
/** Горы по краям набирают высоту на этом расстоянии. */
const RIM_WIDTH = 78;
/** За столько метров до края карты начинаются предгорья. */
const RIM_START = 10;

/**
 * Рельеф: сетка высот, посчитанная из описания. Сервер, физика и картинка читают
 * одну и ту же сетку, поэтому земля у всех совпадает.
 */
export class Terrain {
  readonly cellSize = CELL;
  /** Клеток вдоль x и z; вершин на одну больше. */
  readonly columns: number;
  readonly rows: number;
  /** Северо-западный угол сетки. */
  readonly origin: Point;
  /** Высоты построчно: сначала x, затем z. */
  readonly heights: Float32Array;
  readonly waterLevel: number;
  readonly isSnowy: boolean;

  private readonly definition: TerrainDefinition;
  private readonly bounds: Bounds;
  private readonly pads: readonly Pad[];
  private readonly roads: { line: Polyline; width: number }[];
  private readonly mountains: { line: Polyline; radius: number; height: number }[];
  private readonly river: Polyline | null;
  private readonly ice: { clearing: Clearing; height: number }[];

  constructor(definition: TerrainDefinition, bounds: Bounds, placePads: PadPlacer) {
    this.definition = definition;
    this.bounds = bounds;
    this.columns = ceil((bounds.max[0] - bounds.min[0] + MARGIN * 2) / CELL);
    this.rows = ceil((bounds.max[1] - bounds.min[1] + MARGIN * 2) / CELL);
    this.origin = [bounds.min[0] - MARGIN, bounds.min[1] - MARGIN];
    this.waterLevel = definition.waterLevel;
    this.isSnowy = definition.isSnowy ?? false;
    this.roads = definition.roads.map(({ points, width }) => ({
      line: new Polyline(points),
      width,
    }));
    this.mountains = definition.mountains.map(({ points, radius, height }) => ({
      line: new Polyline(points),
      radius,
      height,
    }));
    this.river = definition.river ? new Polyline(definition.river.points) : null;
    this.ice = definition.clearings
      .filter(({ surface }) => surface === 'ice')
      .map((clearing) => ({ clearing, height: this.getMeadowHeight(...clearing.center) }));
    this.pads = placePads(([x, z]) => this.getMeadowHeight(x, z));

    const side = this.columns + 1;
    this.heights = new Float32Array(side * (this.rows + 1));
    for (let row = 0; row <= this.rows; row++)
      for (let column = 0; column < side; column++)
        this.heights[row * side + column] = this.computeHeight(
          this.origin[0] + column * CELL,
          this.origin[1] + row * CELL,
        );
    this.cutTerraces();
  }

  /** Высота земли. За пределами сетки — высота её края. */
  getHeight(x: number, z: number): number {
    const side = this.columns + 1;
    const gx = min(this.columns - 1e-6, max(0, (x - this.origin[0]) / CELL));
    const gz = min(this.rows - 1e-6, max(0, (z - this.origin[1]) / CELL));
    const column = floor(gx);
    const row = floor(gz);
    const tx = gx - column;
    const tz = gz - row;
    const index = row * side + column;
    const top = this.heights[index]! * (1 - tx) + this.heights[index + 1]! * tx;
    const bottom = this.heights[index + side]! * (1 - tx) + this.heights[index + side + 1]! * tx;
    return top * (1 - tz) + bottom * tz;
  }

  /** Крутизна: метров высоты на метр пути. 1 — это 45°. */
  getSlope(x: number, z: number): number {
    const dx = this.getHeight(x + CELL, z) - this.getHeight(x - CELL, z);
    const dz = this.getHeight(x, z + CELL) - this.getHeight(x, z - CELL);
    return hypot(dx, dz) / (2 * CELL);
  }

  /** Покрытие — для картинки и чтобы не сажать деревья на дорогах. */
  getSurface(x: number, z: number): Surface {
    // Рваный край вместо ровной линии: дороги вытоптаны, а не начерчены.
    const ragged = (fractalNoise(x * 0.35, z * 0.35, 71, 3) - 0.5) * 3.2;
    let dirt = 0;
    for (const { line, width } of this.roads) {
      const distance = line.distance(x, z, width) + ragged;
      dirt = max(dirt, 1 - smoothstep(width * 0.32, width * 0.62, distance));
    }

    const surface: Surface = { dirt, cobble: 0, sand: 0, ice: 0, rock: 0 };
    for (const { center, radius, surface: kind } of this.definition.clearings) {
      const reach = min(...radius);
      const ratio = hypot((x - center[0]) / radius[0], (z - center[1]) / radius[1]);
      const outside = (ratio - 1) * reach + ragged * (kind === 'cobble' ? 0.25 : 0.7);
      surface[kind] = max(surface[kind], 1 - smoothstep(-0.6, 0.6, outside));
      // Вокруг мощёной площади земля вытоптана.
      if (kind !== 'dirt' && kind !== 'ice')
        surface.dirt = max(surface.dirt, 1 - smoothstep(1, 4.5, outside + ragged));
    }
    for (const pad of this.pads) {
      const outside = hypot(x - pad.x, z - pad.z) - pad.radius + ragged;
      surface.dirt = max(surface.dirt, 0.75 * (1 - smoothstep(-1.5, 2, outside)));
    }

    surface.rock = smoothstep(0.75, 1.15, this.getSlope(x, z) + ragged * 0.06);
    return surface;
  }

  private computeHeight(x: number, z: number): number {
    const { seed, roughness, rim, river, lakes = [] } = this.definition;

    const broad = this.getMeadowHeight(x, z);
    const detail = (fractalNoise(x * 0.09, z * 0.09, seed + 5, 3) - 0.5) * roughness * 0.7;
    let height = broad + detail * (1 - this.getRoadFlatness(x, z));
    height = this.applyPads(x, z, height);
    for (const { clearing, height: level } of this.ice) {
      const { center, radius } = clearing;
      const ratio = hypot((x - center[0]) / radius[0], (z - center[1]) / radius[1]);
      if (ratio < ICE_BANK) height = level + (height - level) * smoothstep(1.02, ICE_BANK, ratio);
    }

    if (this.river && river) {
      const reach = river.width / 2 + river.bank;
      const wobble = (noise(x * 0.12, z * 0.12, seed + 9) - 0.5) * 3;
      const distance = this.river.distance(x, z, reach + 3) + wobble;
      const bed = this.waterLevel - river.depth;
      height = bed + (height - bed) * smoothstep(river.width * 0.3, reach, distance);
    }

    for (const lake of lakes) {
      const wobble = (noise(x * 0.07, z * 0.07, seed + 12) - 0.5) * 7;
      const distance = getLakeDistance(lake, x, z) + wobble;
      const bed = this.waterLevel - lake.depth;
      if (distance < LAKE_BANK) height = bed + (height - bed) * smoothstep(-9, LAKE_BANK, distance);
    }

    // Крупные гребни задают вершины и перевалы, мелкие — складки на склонах.
    const peaks = ridgedNoise(x * 0.011, z * 0.011, seed + 20, 2);
    const folds = ridgedNoise(x * 0.034, z * 0.034, seed + 26, 4);
    const crags = 0.25 + 1.05 * peaks ** 1.6 + 0.42 * folds;
    const uneven = (noise(x * 0.03, z * 0.03, seed + 30) - 0.5) * 16;
    height +=
      rim *
      smoothstep(-RIM_START, RIM_WIDTH - RIM_START, this.getEdgeDistance(x, z) + uneven) *
      crags;

    for (const mountain of this.mountains) {
      const { radius } = mountain;
      const nearest = mountain.line.distance(x, z, radius * 1.3);
      if (nearest === Infinity) continue;
      // Рваное подножие: отроги и ложбины вместо ровного вала.
      const spurs = (fractalNoise(x * 0.035, z * 0.035, seed + 50, 3) - 0.5) * radius * 0.9;
      const distance = max(0, nearest + spurs);
      height += mountain.height * smoothstep(0, 0.9, 1 - distance / radius) * crags;
    }
    return height;
  }

  /**
   * Нарезает пологие склоны ступенями. Работает по готовой сетке: на крутом склоне
   * ступень вышла бы уже клетки и превратилась в зубцы, поэтому там всё остаётся как было.
   */
  private cutTerraces(): void {
    const { seed, terraces = [] } = this.definition;
    const side = this.columns + 1;
    const source = this.heights.slice();
    for (const { center, radius, step } of terraces)
      for (let row = 1; row < this.rows; row++)
        for (let column = 1; column < this.columns; column++) {
          const x = this.origin[0] + column * CELL;
          const z = this.origin[1] + row * CELL;
          const distance = hypot(x - center[0], z - center[1]) / radius;
          if (distance > 1) continue;
          const index = row * side + column;
          const slope =
            hypot(
              source[index + 1]! - source[index - 1]!,
              source[index + side]! - source[index - side]!,
            ) /
            (2 * CELL);
          // Местами ступени сглажены: там можно подняться и без дороги.
          const steepness = smoothstep(0.34, 0.52, noise(x * 0.03, z * 0.03, seed + 60));
          const share =
            steepness *
            (1 - smoothstep(0.72, 1, distance)) *
            (1 - smoothstep(0.5, 0.72, slope)) *
            (1 - this.getRoadFlatness(x, z));
          const height = source[index]!;
          const level = floor(height / step);
          const stepped = (level + smoothstep(0.34, 0.66, height / step - level)) * step;
          this.heights[index] = height + (stepped - height) * share;
        }
  }

  /** Высота луга без дорог, реки и гор: ровно у деревни, холмы вдали, низина у воды. */
  private getMeadowHeight(x: number, z: number): number {
    const { seed, roughness, hills, lakes = [] } = this.definition;
    const plain = (fractalNoise(x * 0.018, z * 0.018, seed, 2) - 0.5) * 2 * roughness;
    if (!hills) return plain;

    const { center, radius } = hills.calm;
    const fromCalm = hypot(x - center[0], z - center[1]) - radius;
    const wildness = smoothstep(0, CALM_BLEND, fromCalm);
    if (wildness === 0) return plain;

    let toWater = this.river?.distance(x, z, VALLEY.to) ?? Infinity;
    for (const lake of lakes) toWater = min(toWater, getLakeDistance(lake, x, z));
    const rise = fractalNoise(x * 0.0105, z * 0.0105, seed + 40, 3);
    const hill = 0.8 + hills.height * smoothstep(0.28, 0.78, rise);
    return plain + hill * wildness * smoothstep(VALLEY.from, VALLEY.to, toWater);
  }

  /** Насколько точка вышла за край карты; углы скруглены, чтобы горы шли не рамкой. */
  private getEdgeDistance(x: number, z: number): number {
    const [west, north] = this.bounds.min;
    const [east, south] = this.bounds.max;
    const halfX = (east - west) / 2;
    const halfZ = (south - north) / 2;
    const dx = abs(x - west - halfX) / halfX;
    const dz = abs(z - north - halfZ) / halfZ;
    return ((dx ** SQUARE + dz ** SQUARE) ** (1 / SQUARE) - 1) * min(halfX, halfZ);
  }

  private getRoadFlatness(x: number, z: number): number {
    let flatness = 0;
    for (const { line, width } of this.roads) {
      const distance = line.distance(x, z, width / 2 + ROAD_BLEND);
      flatness = max(flatness, 1 - smoothstep(width / 2, width / 2 + ROAD_BLEND, distance));
    }
    return flatness;
  }

  /** Площадки выравнивают землю под постройками. */
  private applyPads(x: number, z: number, height: number): number {
    let weightSum = 0;
    let padHeight = 0;
    let strongest = 0;
    for (const pad of this.pads) {
      const distance = hypot(x - pad.x, z - pad.z);
      if (distance > pad.radius + PAD_BLEND) continue;
      const weight = 1 - smoothstep(pad.radius, pad.radius + PAD_BLEND, distance);
      weightSum += weight;
      padHeight += weight * pad.height;
      strongest = max(strongest, weight);
    }
    if (weightSum === 0) return height;
    return height + (padHeight / weightSum - height) * strongest;
  }
}
