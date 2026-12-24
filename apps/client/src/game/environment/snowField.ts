import type { LevelMap, Terrain } from '@game/shared';
import type { SnowField } from '@/engine/world/snow';
import { getArea } from './coverage';

/** Шаг карты снега, метры. */
const STEP = 2;

const createField = (terrain: Terrain): SnowField => {
  const { origin, size } = getArea(terrain);
  const width = Math.ceil(size[0] / STEP);
  const height = Math.ceil(size[1] / STEP);
  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const x = origin[0] + ((column + 0.5) / width) * size[0];
      const z = origin[1] + ((row + 0.5) / height) * size[1];
      const at = (row * width + column) * 4;
      data[at] = 255;
      data[at + 1] = terrain.getSurface(x, z).ice * 255;
    }
  return { data, width, height, origin, size };
};

const snowFields = new WeakMap<LevelMap, SnowField>();

/** Где лежит снег и лёд. Считается один раз на зону; там, где зимы нет, — null. */
export const getSnowField = (map: LevelMap, terrain: Terrain): SnowField | null => {
  if (!terrain.isSnowy) return null;
  let field = snowFields.get(map);
  if (!field) snowFields.set(map, (field = createField(terrain)));
  return field;
};
