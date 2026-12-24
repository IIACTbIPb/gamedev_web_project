import {
  ZONES,
  getLevelMap,
  type LevelMap,
  type LevelObject,
  type Obstacle,
  type Point,
  type RegionDefinition,
  type ZoneId,
} from '@game/shared';
import { OBJECT_MARKS, RELIEF_PALETTE } from '@/content/map';
import { createReliefImage } from '@/engine/world/reliefImage';
import { getArea, getCoverage } from '../environment/coverage';
import { getGroundTint } from '../environment/groundStyle';
import { getSnowField } from '../environment/snowField';

/** Картинка местности сверху. Север вверху, x растёт вправо, z — вниз. */
export interface MapPicture {
  canvas: HTMLCanvasElement;
  /** Какой прямоугольник мира на ней, метры. */
  origin: Point;
  size: Point;
}

const PIXELS_PER_METER = 2;
const OUTLINE = 'rgba(48, 34, 22, 0.75)';
const SHADOW = 'rgba(24, 32, 16, 0.35)';

const paintRelief = (
  context: CanvasRenderingContext2D,
  map: LevelMap,
  regions: readonly RegionDefinition[],
): void => {
  const { terrain } = map;
  const coverage = getCoverage(map)?.image;
  const { width, height } = context.canvas;
  if (!terrain || !coverage) {
    const [red, green, blue] = RELIEF_PALETTE.heights[0][1];
    context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    context.fillRect(0, 0, width, height);
    return;
  }
  const relief = createReliefImage({
    grid: terrain,
    waterLevel: terrain.waterLevel,
    coverage: { data: coverage.data as Uint8Array, size: coverage.width },
    tint: getGroundTint(map, terrain, regions),
    snow: getSnowField(map, terrain) ?? undefined,
    palette: RELIEF_PALETTE,
    width,
    height,
  });
  context.putImageData(relief, 0, 0);
};

const paintCrown = (
  context: CanvasRenderingContext2D,
  { position: { x, z }, scale }: LevelObject,
  color: string,
  radius: number,
): void => {
  const circle = (offset: number, size: number, fill: string) => {
    context.beginPath();
    context.arc(x + offset, z + offset, size, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
  };
  const size = radius * scale;
  circle(size * 0.3, size, SHADOW);
  circle(0, size, color);
  circle(-size * 0.3, size * 0.45, 'rgba(255, 255, 220, 0.16)');
};

const paintRoof = (
  context: CanvasRenderingContext2D,
  { center, halfExtents, yaw }: Obstacle,
  color: string,
): void => {
  context.save();
  context.translate(center.x, center.z);
  context.rotate(-yaw);
  const { x, z } = halfExtents;
  context.fillStyle = color;
  context.fillRect(-x, -z, x * 2, z * 2);
  context.strokeRect(-x, -z, x * 2, z * 2);
  context.restore();
};

const getTop = ({ center, halfExtents }: Obstacle): number => center.y + halfExtents.y;

const createMapPicture = (map: LevelMap, regions: readonly RegionDefinition[]): MapPicture => {
  const { terrain, bounds } = map;
  const { origin, size } = terrain
    ? getArea(terrain)
    : {
        origin: bounds.min,
        size: [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1]] as const,
      };
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size[0] * PIXELS_PER_METER);
  canvas.height = Math.round(size[1] * PIXELS_PER_METER);
  const context = canvas.getContext('2d')!;
  paintRelief(context, map, regions);

  // Дальше рисуем прямо в метрах мира.
  context.scale(PIXELS_PER_METER, PIXELS_PER_METER);
  context.translate(-origin[0], -origin[1]);
  for (const object of map.objects) {
    const mark = OBJECT_MARKS[object.model];
    if (mark && 'crown' in mark) paintCrown(context, object, mark.crown, mark.radius);
  }
  context.strokeStyle = OUTLINE;
  context.lineWidth = 0.6;
  // Высокое поверх низкого: башня пагоды над её помостом.
  for (const obstacle of [...map.obstacles].sort((a, b) => getTop(a) - getTop(b))) {
    const mark = OBJECT_MARKS[obstacle.model];
    if (mark && 'roof' in mark) paintRoof(context, obstacle, mark.roof);
  }
  return { canvas, origin, size };
};

const pictures = new WeakMap<LevelMap, MapPicture>();

/** Рисуется один раз на зону: каждый кадр карта только показывает нужный кусок. */
export const getMapPicture = (zoneId: ZoneId): MapPicture => {
  const { level, regions } = ZONES[zoneId];
  const map = getLevelMap(level);
  let picture = pictures.get(map);
  if (!picture) pictures.set(map, (picture = createMapPicture(map, regions)));
  return picture;
};
