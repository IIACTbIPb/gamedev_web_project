import { smoothPolyline } from './map/polyline';
import type { ObjectModel } from './objects';
import type { ObjectPlacement, Point, ScatterRule } from './types';

/** Ставит одинаковые секции вплотную по ломаной: стены, заборы. */
export const alongLine = (
  model: ObjectModel,
  sectionLength: number,
  points: readonly Point[],
): ObjectPlacement[] =>
  points.slice(1).flatMap(([toX, toZ], index) => {
    const [fromX, fromZ] = points[index]!;
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const count = Math.max(1, Math.round(Math.hypot(dx, dz) / sectionLength));
    return Array.from({ length: count }, (_, section): ObjectPlacement => {
      const t = (section + 0.5) / count;
      return { model, at: [fromX + dx * t, fromZ + dz * t], yaw: Math.atan2(-dz, dx) };
    });
  });

/**
 * Расставляет объекты вдоль дороги лицом по ходу: `distances` — метры от её начала,
 * `offset` — на сколько сдвинуть вправо от середины.
 */
export const alongRoad = (
  model: ObjectModel,
  road: readonly Point[],
  distances: readonly number[],
  {
    offset = 0,
    turn = 0,
    ...options
  }: Partial<ObjectPlacement> & { offset?: number; turn?: number } = {},
): ObjectPlacement[] => {
  const points = smoothPolyline(road);
  return distances.map((distance): ObjectPlacement => {
    let left = distance;
    let index = 1;
    const lengthOf = (i: number) =>
      Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
    while (index < points.length - 1 && left > lengthOf(index)) left -= lengthOf(index++);
    const [fromX, fromZ] = points[index - 1]!;
    const length = lengthOf(index);
    const dx = (points[index]![0] - fromX) / length;
    const dz = (points[index]![1] - fromZ) / length;
    return {
      ...options,
      model,
      at: [fromX + dx * left - dz * offset, fromZ + dz * left + dx * offset],
      yaw: Math.atan2(dx, dz) + turn,
    };
  });
};

/** Ровные ряды: грядки, посадки. */
export const inRows = (
  model: ObjectModel,
  [x, z]: Point,
  [columns, rows]: readonly [number, number],
  step: number,
): ObjectPlacement[] =>
  Array.from({ length: columns * rows }, (_, index): ObjectPlacement => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      model,
      at: [x + (column - (columns - 1) / 2) * step, z + (row - (rows - 1) / 2) * step],
    };
  });

/** Точки окружности; `gap` — сколько секций пропустить для входа. */
export const arc = (
  [x, z]: Point,
  radius: number,
  sections: number,
  gap: number,
  startAngle: number,
): Point[] =>
  Array.from({ length: sections - gap + 1 }, (_, index): Point => {
    const angle = startAngle + (index / sections) * Math.PI * 2;
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
  });

/** Поворот, при котором объект в `at` смотрит на `target`. */
export const facing = (at: Point, target: Point): number =>
  Math.atan2(target[0] - at[0], target[1] - at[1]);

/** Врата портала лицом к `target`. Сам переход описывает `portals` зоны с тем же `at`. */
export const portalGate = (at: Point, target: Point): ObjectPlacement[] => [
  { model: 'portalBase', at },
  { model: 'portalArch', at, yaw: facing(at, target) },
];

export const placeAll = (
  model: ObjectModel,
  points: readonly Point[],
  options: Partial<ObjectPlacement> = {},
): ObjectPlacement[] => points.map((at) => ({ model, at, ...options }));

/** Роща: россыпь внутри круга, к краю реже. */
export const grove = (
  center: Point,
  radius: number,
  rule: Pick<
    ScatterRule,
    'models' | 'count' | 'clearance' | 'scale' | 'aboveWater' | 'floats' | 'except'
  >,
): ScatterRule => ({
  ...rule,
  from: [center[0] - radius, center[1] - radius],
  to: [center[0] + radius, center[1] + radius],
  within: { center, radius },
});
