import type { RegionId } from '@game/shared';
import type { ObjectView } from './world';

/** Как выглядит луг внутри местности. */
export interface GroundStyle {
  /** Цвет травы и доля, на которую он вытесняет обычный зелёный. */
  color: string;
  strength: number;
  /** Сколько травы остаётся, 0..1; по умолчанию вся. */
  density?: number;
  /** Что растёт вместо части травы: `share` — доля пучков. */
  cover?: readonly { view: ObjectView; share: number }[];
}

const plant = (node: string, visibleFor: number): ObjectView => ({
  url: '/world/kit.glb',
  node,
  visibleFor,
});

const TALL_GRASS = plant('tallGrass', 120);
const POPPIES = plant('poppies', 110);
const LILIES = plant('lilies', 120);
const FERN = plant('fern', 80);

/** Чего здесь нет, там растёт обычная трава. Цвета же попадают и на карту. */
export const REGION_GROUND: Partial<Record<RegionId, GroundStyle>> = {
  windMeadows: {
    color: '#a8984a',
    strength: 0.8,
    cover: [
      { view: TALL_GRASS, share: 0.5 },
      { view: POPPIES, share: 0.14 },
    ],
  },
  boarFields: {
    color: '#93984a',
    strength: 0.6,
    cover: [
      { view: POPPIES, share: 0.1 },
      { view: TALL_GRASS, share: 0.12 },
    ],
  },
  cedarForest: {
    color: '#42532f',
    strength: 0.85,
    density: 0.75,
    cover: [{ view: FERN, share: 0.3 }],
  },
  mirrorLake: { color: '#6d9447', strength: 0.7 },
  bambooGrove: { color: '#98a352', strength: 0.7, density: 0.6 },
  bearTerraces: {
    color: '#8c8a45',
    strength: 0.85,
    density: 0.8,
    cover: [
      { view: TALL_GRASS, share: 0.16 },
      { view: FERN, share: 0.14 },
      { view: POPPIES, share: 0.06 },
    ],
  },
  mapleGrove: {
    color: '#984a2a',
    strength: 0.85,
    cover: [{ view: LILIES, share: 0.3 }],
  },
  whisperingOaks: {
    color: '#3f7257',
    strength: 0.8,
    cover: [{ view: FERN, share: 0.22 }],
  },
  oldTemple: { color: '#83836a', strength: 0.75, density: 0.7 },
  banditOutpost: { color: '#5d4b3b', strength: 0.92, density: 0.22 },
};
