import {
  smoothstep,
  type LevelMap,
  type LevelObject,
  type Terrain as TerrainData,
} from '@game/shared';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { LIGHT_SOURCES } from '@/content/world';

const MAX_SIZE = 768;
/** Столько метров земли приходится на точку; у маленьких карт и картинка меньше. */
const METERS_PER_PIXEL = 1.1;

/** Прямоугольник земли вместе с горами за краем карты. */
export const getArea = ({ origin, columns, rows, cellSize }: TerrainData) => ({
  origin,
  size: [columns * cellSize, rows * cellSize] as const,
});

/** Карта покрытий: где дорога, мостовая, песок и куда ночью достаёт свет фонарей. */
const createCoverage = (terrain: TerrainData, objects: readonly LevelObject[]): DataTexture => {
  const lights = objects.flatMap(({ model, position, scale }) => {
    const radius = LIGHT_SOURCES[model];
    return radius ? [{ ...position, radius: radius * scale }] : [];
  });
  const { origin, size } = getArea(terrain);
  const side = Math.min(MAX_SIZE, Math.ceil(Math.max(...size) / METERS_PER_PIXEL));
  const pixels = new Uint8Array(side * side * 4);
  for (let row = 0; row < side; row++)
    for (let column = 0; column < side; column++) {
      const x = origin[0] + ((column + 0.5) / side) * size[0];
      const z = origin[1] + ((row + 0.5) / side) * size[1];
      const { dirt, cobble, sand } = terrain.getSurface(x, z);
      const light = lights.reduce(
        (sum, lamp) => sum + smoothstep(lamp.radius, 0, Math.hypot(lamp.x - x, lamp.z - z)),
        0,
      );
      pixels.set(
        [dirt, cobble, sand, Math.min(1, light)].map((share) => share * 255),
        (row * side + column) * 4,
      );
    }
  const texture = new DataTexture(pixels, side, side);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

const coverages = new WeakMap<TerrainData, DataTexture>();

/** Считается около секунды, поэтому храним: возвращаться в зону нужно без задержки. */
export const getCoverage = ({ terrain, objects }: LevelMap): DataTexture | null => {
  if (!terrain) return null;
  let coverage = coverages.get(terrain);
  if (!coverage) coverages.set(terrain, (coverage = createCoverage(terrain, objects)));
  return coverage;
};
