import type { Vec3 } from '../math';
import type { ObjectModel } from './objects';

/** Точка на карте: x — восток, z — юг. Высоту подставляет рельеф. */
export type Point = readonly [x: number, z: number];

export interface ObjectPlacement {
  model: ObjectModel;
  at: Point;
  /** Поворот вокруг вертикали, радианы. При 0 объект смотрит на юг (+z). */
  yaw?: number;
  scale?: number;
  /** Приподнять над землёй, метры. */
  lift?: number;
  /** Держится на воде, а не стоит на дне. */
  floats?: boolean;
}

/** Случайная, но одинаковая у всех россыпь объектов: лес, камни. */
export interface ScatterRule {
  models: readonly ObjectModel[];
  count: number;
  /** Прямоугольник, где искать места. */
  from: Point;
  to: Point;
  /** Круг, где не сажаем: обжитое место. */
  except?: { center: Point; radius: number };
  /** Сажаем только внутри круга, к краю реже. */
  within?: { center: Point; radius: number };
  /** На какой высоте над водой растёт, метры; по умолчанию — на сухом месте. */
  aboveWater?: readonly [min: number, max: number];
  /** Держится на поверхности воды: кувшинки. */
  floats?: boolean;
  /** Не ближе стольких метров к дорогам, площадям и постройкам. */
  clearance: number;
  scale: readonly [min: number, max: number];
}

export interface Road {
  points: readonly Point[];
  width: number;
}

/** Озеро или заводь: чаша с пологими берегами. */
export interface Lake {
  center: Point;
  radius: readonly [x: number, z: number];
  depth: number;
}

export interface Clearing {
  center: Point;
  radius: readonly [x: number, z: number];
  /** Лёд — ещё и ровная площадка: замёрзшее озеро. */
  surface: 'cobble' | 'dirt' | 'sand' | 'ice';
}

export interface River {
  points: readonly Point[];
  /** Ширина русла по воде и ширина берегового склона с каждой стороны. */
  width: number;
  bank: number;
  depth: number;
}

/** Возвышенность вдоль ломаной. Крутая становится скалой сама. */
export interface Mountain {
  points: readonly Point[];
  radius: number;
  height: number;
}

/** Склоны ступенями: ровные площадки и обрывы между ними. Дороги остаются пологими. */
export interface Terraces {
  center: Point;
  radius: number;
  /** Высота ступени, метры. */
  step: number;
}

export interface TerrainDefinition {
  seed: number;
  /** Плавные неровности лугов, метры. */
  roughness: number;
  /** Холмы вдали от ровного места: у воды и внутри `calm` их нет. */
  hills?: { height: number; calm: { center: Point; radius: number } };
  /** Высота гор по краям карты. */
  rim: number;
  terraces?: readonly Terraces[];
  /** Зима: земля и всё на ней под снегом. */
  isSnowy?: boolean;
  roads: readonly Road[];
  clearings: readonly Clearing[];
  mountains: readonly Mountain[];
  river?: River;
  lakes?: readonly Lake[];
  waterLevel: number;
}

export interface Bounds {
  min: Point;
  max: Point;
}

export interface LevelDefinition {
  /** Прямоугольник, внутри которого можно ходить. */
  bounds: Bounds;
  /** Без рельефа карта — плоскость на высоте 0. */
  terrain?: TerrainDefinition;
  objects: readonly ObjectPlacement[];
  scatter?: readonly ScatterRule[];
}

/** Объект, уже поставленный на землю. */
export interface LevelObject {
  model: ObjectModel;
  position: Vec3;
  yaw: number;
  scale: number;
}

/** Коробка в мире, повёрнутая вокруг вертикали. */
export interface Obstacle {
  center: Vec3;
  halfExtents: Vec3;
  yaw: number;
  /** По верхней грани можно ходить: мост, помост. */
  walkable: boolean;
  model: ObjectModel;
}
