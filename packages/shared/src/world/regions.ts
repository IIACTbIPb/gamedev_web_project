import type { Point } from './types';

/** Местность внутри зоны: от неё зависят название на экране и правила. */
export interface RegionDefinition {
  id: RegionId;
  /** Круг или многоугольник. */
  area: { center: Point; radius: number } | { polygon: readonly Point[] };
  /** Здесь никто никому не может нанести урон, а мобы сюда не заходят. */
  isSafe?: boolean;
}

export type RegionId =
  | 'village'
  | 'fishery'
  | 'windMeadows'
  | 'boarFields'
  | 'cedarForest'
  | 'mirrorLake'
  | 'bambooGrove'
  | 'bearTerraces'
  | 'mapleGrove'
  | 'whisperingOaks'
  | 'oldTemple'
  | 'banditOutpost'
  | 'frostCamp'
  | 'frozenLake'
  | 'whitePines'
  | 'mammothFields';

/** Чётное число пересечений луча с границей — точка снаружи. */
const isInPolygon = (polygon: readonly Point[], x: number, z: number): boolean => {
  let isInside = false;
  let [ax, az] = polygon[polygon.length - 1]!;
  for (const [bx, bz] of polygon) {
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isInside = !isInside;
    [ax, az] = [bx, bz];
  }
  return isInside;
};

/** Местность в точке; если их несколько, побеждает первая в списке. */
export const findRegion = (
  regions: readonly RegionDefinition[],
  x: number,
  z: number,
): RegionDefinition | undefined =>
  regions.find(({ area }) =>
    'polygon' in area
      ? isInPolygon(area.polygon, x, z)
      : Math.hypot(x - area.center[0], z - area.center[1]) <= area.radius,
  );
