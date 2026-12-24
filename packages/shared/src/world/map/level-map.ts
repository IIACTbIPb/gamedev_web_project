import { ACTOR_CAPSULE } from '../../config';
import type { Vec3 } from '../../math';
import { segmentVsObstacle } from '../../simulation/geometry';
import { OBJECT_SHAPES, type ObjectModel } from '../objects';
import type {
  Bounds,
  LevelDefinition,
  LevelObject,
  ObjectPlacement,
  Obstacle,
  Point,
  ScatterRule,
} from '../types';
import { hash } from './noise';
import { Terrain, type Pad } from './terrain';

/** Круче этого не взобраться: метров вверх на метр вперёд. */
const MAX_SLOPE = 1;
/** Глубже этого в воду не зайти, метры. */
const MAX_WADE = 0.7;
const BUCKET = 8;
/** Ни в воде, ни высоко в горах ничего не растёт. */
const DRY_LAND = [0.8, 26] as const;
/** Шаг проверки земли вдоль полёта, метры. */
const TRACE_STEP = 1;
/** Насколько можно шагнуть вверх на помост с земли рядом. */
const STEP_UP = 0.6;

const getDistance = (center: Point, x: number, z: number): number =>
  Math.hypot(x - center[0], z - center[1]);

const bucketKey = (column: number, row: number): number => (column + 512) * 1024 + row + 512;

/**
 * Готовая карта: рельеф, расставленные объекты и столкновения. Отвечает на вопросы
 * «какая здесь высота», «можно ли здесь стоять» и «что на пути».
 */
export class LevelMap {
  readonly bounds: Bounds;
  readonly terrain: Terrain | null;
  readonly objects: readonly LevelObject[];
  readonly obstacles: readonly Obstacle[];

  private readonly buckets = new Map<number, Obstacle[]>();

  constructor({ bounds, terrain, objects, scatter = [] }: LevelDefinition) {
    this.bounds = bounds;
    this.terrain = terrain
      ? new Terrain(terrain, bounds, (getHeight) => getPads(getHeight, objects))
      : null;

    const placements = [
      ...objects,
      ...scatter.flatMap((rule, index) => this.scatter(rule, index, objects)),
    ];
    this.objects = placements.map((placement) => {
      const { model, at, yaw = 0, scale = 1, lift = 0, floats } = placement;
      // Мост опирается на берег, остальное стоит там, где поставлено.
      const [x, z] = getBridgeEnds(placement)?.[0] ?? at;
      const base = floats && this.terrain ? this.terrain.waterLevel : this.getTerrainHeight(x, z);
      return {
        model,
        position: { x: at[0], y: base + lift, z: at[1] },
        yaw,
        scale,
      };
    });
    this.obstacles = this.objects.flatMap(toObstacles);
    for (const obstacle of this.obstacles) this.addToBuckets(obstacle);
  }

  /** Высота земли или моста под точкой. `fromY` — откуда смотрим: под мостом земля своя. */
  getGroundHeight(x: number, z: number, fromY = Infinity): number {
    const ground = this.getTerrainHeight(x, z);
    return Math.max(ground, this.getPlatformHeight(x, z, fromY) ?? ground);
  }

  /** Можно ли здесь стоять: не обрыв, не глубокая вода и не край мира. */
  canStand(x: number, z: number): boolean {
    const { min, max } = this.bounds;
    if (x < min[0] || x > max[0] || z < min[1] || z > max[1]) return false;
    if (!this.terrain || this.getPlatformHeight(x, z, Infinity) !== null) return true;
    return (
      this.terrain.getHeight(x, z) > this.terrain.waterLevel - MAX_WADE &&
      this.terrain.getSlope(x, z) < MAX_SLOPE
    );
  }

  /** Поместится ли здесь существо: есть на чём стоять и оно не внутри стены. */
  isOpen({ x, y, z }: Vec3): boolean {
    if (!this.canStand(x, z)) return false;
    const body = { x, y: y + ACTOR_CAPSULE.centerY, z };
    const above = { ...body, y: body.y + 0.01 };
    return this.bucketAt(x, z).every(
      (obstacle) => segmentVsObstacle(body, above, obstacle) === null,
    );
  }

  /** Точка карты на поверхности земли. */
  onGround([x, z]: Point): Vec3 {
    return { x, y: this.getGroundHeight(x, z), z };
  }

  /** Ближайшее препятствие или земля на отрезке a→b, доля пути 0..1. */
  trace(a: Vec3, b: Vec3): number | null {
    let nearest = this.traceGround(a, b);
    for (const obstacle of this.near(a, b)) {
      const t = segmentVsObstacle(a, b, obstacle);
      if (t !== null && (nearest === null || t < nearest)) nearest = t;
    }
    return nearest;
  }

  private getTerrainHeight(x: number, z: number): number {
    return this.terrain?.getHeight(x, z) ?? 0;
  }

  private getPlatformHeight(x: number, z: number, fromY: number): number | null {
    let height: number | null = null;
    for (const { center, halfExtents, yaw, walkable } of this.bucketAt(x, z)) {
      if (!walkable) continue;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const dx = x - center.x;
      const dz = z - center.z;
      if (Math.abs(dx * cos - dz * sin) > halfExtents.x) continue;
      if (Math.abs(dx * sin + dz * cos) > halfExtents.z) continue;
      const top = center.y + halfExtents.y;
      if (top <= fromY + STEP_UP && (height === null || top > height)) height = top;
    }
    return height;
  }

  private traceGround(a: Vec3, b: Vec3): number | null {
    const steps = this.terrain
      ? Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / TRACE_STEP))
      : 1;
    let previous = a.y - this.getTerrainHeight(a.x, a.z);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const ground = this.getTerrainHeight(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      const above = a.y + (b.y - a.y) * t - ground;
      if (above <= 0 && previous > above) {
        const crossing = Math.min(1, Math.max(0, previous / (previous - above)));
        return (step - 1 + crossing) / steps;
      }
      previous = above;
    }
    return null;
  }

  private bucketAt(x: number, z: number): readonly Obstacle[] {
    return this.buckets.get(bucketKey(Math.floor(x / BUCKET), Math.floor(z / BUCKET))) ?? [];
  }

  private near(a: Vec3, b: Vec3): Iterable<Obstacle> {
    const minColumn = Math.floor(Math.min(a.x, b.x) / BUCKET);
    const maxColumn = Math.floor(Math.max(a.x, b.x) / BUCKET);
    const minRow = Math.floor(Math.min(a.z, b.z) / BUCKET);
    const maxRow = Math.floor(Math.max(a.z, b.z) / BUCKET);
    if (minColumn === maxColumn && minRow === maxRow) return this.bucketAt(a.x, a.z);

    const found = new Set<Obstacle>();
    for (let column = minColumn; column <= maxColumn; column++)
      for (let row = minRow; row <= maxRow; row++)
        for (const obstacle of this.buckets.get(bucketKey(column, row)) ?? []) found.add(obstacle);
    return found;
  }

  private addToBuckets(obstacle: Obstacle): void {
    const { center, halfExtents } = obstacle;
    const reach = Math.hypot(halfExtents.x, halfExtents.z);
    const last = (value: number) => Math.floor((value + reach) / BUCKET);
    for (let column = Math.floor((center.x - reach) / BUCKET); column <= last(center.x); column++)
      for (let row = Math.floor((center.z - reach) / BUCKET); row <= last(center.z); row++) {
        const key = bucketKey(column, row);
        const bucket = this.buckets.get(key);
        if (bucket) bucket.push(obstacle);
        else this.buckets.set(key, [obstacle]);
      }
  }

  /**
   * Каждое место зависит только от своего номера: если на границе условия сервер и
   * клиент разойдутся в последнем знаке, это затронет одно дерево, а не весь лес.
   */
  private scatter(
    rule: ScatterRule,
    ruleIndex: number,
    objects: readonly ObjectPlacement[],
  ): ObjectPlacement[] {
    const { models, count, from, to, except, within, scale, floats } = rule;
    const placed: ObjectPlacement[] = [];
    for (let i = 0; i < count; i++) {
      const random = (channel: number) => hash(i, channel, 1000 + ruleIndex);
      const x = from[0] + random(0) * (to[0] - from[0]);
      const z = from[1] + random(1) * (to[1] - from[1]);
      if (except && getDistance(except.center, x, z) < except.radius) continue;
      if (within && getDistance(within.center, x, z) > within.radius * (0.55 + random(5) * 0.45))
        continue;
      if (!this.isFree(x, z, rule, objects)) continue;
      placed.push({
        model: models[Math.floor(random(2) * models.length)]!,
        at: [x, z],
        yaw: random(3) * Math.PI * 2,
        scale: scale[0] + random(4) * (scale[1] - scale[0]),
        floats,
      });
    }
    return placed;
  }

  private isFree(
    x: number,
    z: number,
    { clearance, aboveWater: [lowest, highest] = DRY_LAND }: ScatterRule,
    objects: readonly ObjectPlacement[],
  ): boolean {
    const { terrain } = this;
    if (terrain) {
      const height = terrain.getHeight(x, z) - terrain.waterLevel;
      if (height < lowest || height > highest) return false;
      if (terrain.getSlope(x, z) > 0.8) return false;
      const around = [
        [0, 0],
        [clearance, 0],
        [-clearance, 0],
        [0, clearance],
        [0, -clearance],
      ] as const;
      for (const [dx, dz] of around) {
        const { dirt, cobble, sand, ice } = terrain.getSurface(x + dx, z + dz);
        if (Math.max(dirt, cobble, sand, ice) > 0.3) return false;
      }
    }
    return objects.every(({ model, at, scale = 1 }) => {
      const radius = getFootprint(model) * scale;
      return Math.hypot(x - at[0], z - at[1]) > radius + clearance;
    });
  }
}

/** Радиус круга, в который объект помещается вместе с площадкой. */
const getFootprint = (model: ObjectModel): number => {
  const { boxes, pad = 0 } = OBJECT_SHAPES[model];
  const reach = boxes.map(({ center: [x, , z], size: [width, , depth] }) =>
    Math.hypot(Math.abs(x) + width / 2, Math.abs(z) + depth / 2),
  );
  return Math.max(pad, ...reach);
};

const getBridgeEnds = ({
  model,
  at: [x, z],
  yaw = 0,
  scale = 1,
}: ObjectPlacement): [Point, Point] | null => {
  const { span } = OBJECT_SHAPES[model];
  if (!span) return null;
  const dx = (Math.sin(yaw) * span * scale) / 2;
  const dz = (Math.cos(yaw) * span * scale) / 2;
  return [
    [x + dx, z + dz],
    [x - dx, z - dz],
  ];
};

const getPads = (height: (at: Point) => number, objects: readonly ObjectPlacement[]): Pad[] =>
  objects.flatMap((placement): Pad[] => {
    const { model, at, scale = 1 } = placement;
    const ends = getBridgeEnds(placement);
    if (ends) {
      const bank = Math.max(...ends.map(height));
      return ends.map(([x, z]) => ({ x, z, radius: 4, height: bank }));
    }
    const { pad } = OBJECT_SHAPES[model];
    return pad ? [{ x: at[0], z: at[1], radius: pad * scale, height: height(at) }] : [];
  });

const toObstacles = ({ model, position, yaw, scale }: LevelObject): Obstacle[] => {
  const { boxes, walkable = false } = OBJECT_SHAPES[model];
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return boxes.map(({ center: [x, y, z], size: [width, height, depth] }) => ({
    center: {
      x: position.x + (x * cos + z * sin) * scale,
      y: position.y + y * scale,
      z: position.z + (z * cos - x * sin) * scale,
    },
    halfExtents: {
      x: (width / 2) * scale,
      y: (height / 2) * scale,
      z: (depth / 2) * scale,
    },
    yaw,
    walkable,
    model,
  }));
};

const maps = new WeakMap<LevelDefinition, LevelMap>();

/** Карта строится один раз на описание: расчёт рельефа занимает десятки миллисекунд. */
export const getLevelMap = (level: LevelDefinition): LevelMap => {
  let map = maps.get(level);
  if (!map) maps.set(level, (map = new LevelMap(level)));
  return map;
};
