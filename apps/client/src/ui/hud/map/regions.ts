import { ZONES, findRegion, type Point, type RegionDefinition, type ZoneId } from '@game/shared';
import { REGION_NAMES } from '@/content/zones';
import { drawLabel, toScreen, type MapView } from './drawMap';

export interface RegionLabel {
  name: string;
  /** Чего ждать: «безопасно» или уровни мобов. */
  note: string | null;
  isSafe: boolean;
  area: RegionDefinition['area'];
  center: Point;
}

const getCenter = (area: RegionDefinition['area']): Point => {
  if ('center' in area) return area.center;
  const { polygon } = area;
  const average = (axis: 0 | 1) =>
    polygon.reduce((sum, point) => sum + point[axis], 0) / polygon.length;
  return [average(0), average(1)];
};

/** Уровни мобов, чьи логова внутри местности. */
const getMobLevels = (zoneId: ZoneId, region: RegionDefinition): string | null => {
  const { regions, spawners } = ZONES[zoneId];
  const levels = spawners
    .filter(({ at }) => findRegion(regions, at[0], at[1]) === region)
    .map(({ level }) => level);
  if (levels.length === 0) return null;
  const lowest = Math.min(...levels);
  const highest = Math.max(...levels);
  return lowest === highest ? `мобы ${lowest} ур.` : `мобы ${lowest}–${highest} ур.`;
};

export const getRegionLabels = (zoneId: ZoneId): RegionLabel[] =>
  ZONES[zoneId].regions.map((region) => ({
    name: REGION_NAMES[region.id],
    note: region.isSafe ? 'безопасно' : getMobLevels(zoneId, region),
    isSafe: region.isSafe ?? false,
    area: region.area,
    center: getCenter(region.area),
  }));

/** Границы, за которыми начинаются бои. */
export const drawSafeAreas = (
  context: CanvasRenderingContext2D,
  view: MapView,
  labels: readonly RegionLabel[],
): void => {
  context.save();
  context.setLineDash([7, 6]);
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(178, 255, 186, 0.9)';
  context.fillStyle = 'rgba(143, 227, 154, 0.1)';
  for (const { area, isSafe } of labels) {
    if (!isSafe) continue;
    context.beginPath();
    if ('polygon' in area)
      area.polygon.forEach(([x, z]) => context.lineTo(...toScreen(view, x, z)));
    else
      context.arc(
        ...toScreen(view, area.center[0], area.center[1]),
        area.radius * view.scale,
        0,
        Math.PI * 2,
      );
    context.closePath();
    context.fill();
    context.stroke();
  }
  context.restore();
};

/** Примерные размеры подписи с пометкой, пиксели: половина ширины буквы и высота. */
const LABEL_LETTER = 4.6;
const LABEL_HEIGHT = 32;
const LABEL_SHIFTS = [0, -6, 6, -12, 12, -18, 18, -24, 24, -30, 30];

export const drawRegionLabels = (
  context: CanvasRenderingContext2D,
  view: MapView,
  labels: readonly RegionLabel[],
): void => {
  const placed: { x: number; y: number; half: number }[] = [];
  for (const { name, note, isSafe, center } of labels) {
    const [x, top] = toScreen(view, center[0], center[1]);
    const half = name.length * LABEL_LETTER;
    const isTaken = (y: number) =>
      placed.some(
        (label) =>
          Math.abs(label.x - x) < label.half + half && Math.abs(label.y - y) < LABEL_HEIGHT,
      );
    // Соседние названия не должны налезать друг на друга: берём ближайшее свободное место.
    const y = top + (LABEL_SHIFTS.find((shift) => !isTaken(top + shift)) ?? 0);
    placed.push({ x, y, half });
    drawLabel(context, name, x, y, { size: 15, color: '#fff3d0' });
    if (note)
      drawLabel(context, note, x, y + 17, { size: 12, color: isSafe ? '#a9f2b2' : '#ffb39a' });
  }
};
