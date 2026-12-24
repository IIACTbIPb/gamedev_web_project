import {
  fractalNoise,
  smoothstep,
  type LevelMap,
  type RegionDefinition,
  type Terrain,
} from '@game/shared';
import { Color } from 'three';
import { REGION_GROUND, type GroundStyle } from '@/content/ground';
import { getArea } from './coverage';

/** Стиль местности и насколько он проявлен в точке: к границе сходит на нет. */
export interface GroundInfluence {
  style: GroundStyle;
  weight: number;
}

/** На этих долях радиуса местность переходит в обычный луг; край рваный. */
const EDGE = { from: 0.74, to: 1.12, ragged: 0.45 };

/** Чьи стили действуют в точке. Местности с границей-многоугольником не красим. */
export const getInfluences = (
  regions: readonly RegionDefinition[],
  x: number,
  z: number,
): GroundInfluence[] => {
  const influences: GroundInfluence[] = [];
  for (const { id, area } of regions) {
    const style = REGION_GROUND[id];
    if (!style || !('center' in area)) continue;
    const distance = Math.hypot(x - area.center[0], z - area.center[1]) / area.radius;
    if (distance > EDGE.to + EDGE.ragged / 2) continue;
    const ragged = (fractalNoise(x * 0.045, z * 0.045, 61, 3) - 0.5) * EDGE.ragged;
    const weight = 1 - smoothstep(EDGE.from, EDGE.to, distance + ragged);
    if (weight > 0) influences.push({ style, weight });
  }
  return influences;
};

/** Квадратная картинка всей местности: RGB — цвет луга, A — насколько он проявлен. */
export interface GroundTint {
  data: Uint8Array;
  size: number;
}

const SIZE = 256;
const MEADOW = '#6f7a3c';

/** Смешивает цвета местностей; сила — сумма их влияний. */
export const mixTint = (influences: readonly GroundInfluence[], target: Color): number => {
  const total = influences.reduce((sum, { style, weight }) => sum + style.strength * weight, 0);
  if (total === 0) return 0;
  target.setRGB(0, 0, 0);
  for (const { style, weight } of influences) {
    const share = (style.strength * weight) / total;
    const { r, g, b } = getColor(style.color);
    target.r += r * share;
    target.g += g * share;
    target.b += b * share;
  }
  return Math.min(1, total);
};

const colors = new Map<string, Color>();
const getColor = (hex: string): Color => {
  let color = colors.get(hex);
  if (!color) colors.set(hex, (color = new Color(hex)));
  return color;
};

const createTint = (terrain: Terrain, regions: readonly RegionDefinition[]): GroundTint => {
  const { origin, size } = getArea(terrain);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const color = new Color();
  for (let row = 0; row < SIZE; row++)
    for (let column = 0; column < SIZE; column++) {
      const x = origin[0] + ((column + 0.5) / SIZE) * size[0];
      const z = origin[1] + ((row + 0.5) / SIZE) * size[1];
      const strength = mixTint(getInfluences(regions, x, z), color);
      if (strength === 0) color.set(MEADOW);
      const hex = color.getHex();
      data.set([hex >> 16, (hex >> 8) & 255, hex & 255, strength * 255], (row * SIZE + column) * 4);
    }
  return { data, size: SIZE };
};

const tints = new WeakMap<LevelMap, GroundTint>();

/** Нужна и земле, и карте мира; считается один раз на зону. */
export const getGroundTint = (
  map: LevelMap,
  terrain: Terrain,
  regions: readonly RegionDefinition[],
): GroundTint => {
  let tint = tints.get(map);
  if (!tint) tints.set(map, (tint = createTint(terrain, regions)));
  return tint;
};
