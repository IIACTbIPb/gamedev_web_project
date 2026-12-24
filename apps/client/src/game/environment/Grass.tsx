import type { LevelMap, RegionDefinition, Terrain } from '@game/shared';
import { Color } from 'three';
import { GRASS_VIEW, type ObjectView } from '@/content/world';
import { getInfluences, mixTint, type GroundInfluence } from './groundStyle';
import { Instances, type Transform } from './Instances';

/** Шаг посадки, метры. Реже — быстрее. */
const STEP = 2.2;
const MAX_SLOPE = 0.55;
const DENSITY = 0.65;
/** Средний цвет самого пучка травы: на него делим, чтобы получить цвет местности. */
const TUFT_COLOR = new Color('#5c6632');

type Field = Map<ObjectView, Transform[]>;

const tint = new Color();

/** Во сколько раз умножить цвет пучка, чтобы он слился с землёй под ним. */
const getTuftColor = (influences: readonly GroundInfluence[]): Transform['color'] => {
  const strength = mixTint(influences, tint);
  if (strength === 0) return undefined;
  const channel = (name: 'r' | 'g' | 'b') => 1 + (tint[name] / TUFT_COLOR[name] - 1) * strength;
  return [channel('r'), channel('g'), channel('b')];
};

/** Что вырастет в точке; `roll` — случайное число 0..1. `null` — голая земля. */
const chooseView = (influences: readonly GroundInfluence[], roll: number): ObjectView | null => {
  let left = roll;
  let bare = 0;
  for (const { style, weight } of influences) {
    for (const { view, share } of style.cover ?? []) {
      left -= share * weight;
      if (left < 0) return view;
    }
    bare += (1 - (style.density ?? 1)) * weight;
  }
  return left < bare ? null : GRASS_VIEW;
};

/** Трава и то, что растёт вместо неё: ни на дорогах, ни под домами, ни в воде их нет. */
const plant = (map: LevelMap, terrain: Terrain, regions: readonly RegionDefinition[]): Field => {
  const field: Field = new Map();
  const { min, max } = map.bounds;
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let z = min[1]; z < max[1]; z += STEP)
    for (let x = min[0]; x < max[0]; x += STEP) {
      const at = { x: x + random() * STEP, z: z + random() * STEP };
      const yaw = random() * Math.PI * 2;
      const scale = 0.55 + random() * 0.75;
      const roll = random();
      if (random() > DENSITY) continue;
      const y = terrain.getHeight(at.x, at.z);
      if (y < terrain.waterLevel + 0.6 || terrain.getSlope(at.x, at.z) > MAX_SLOPE) continue;
      const { dirt, cobble, sand } = terrain.getSurface(at.x, at.z);
      if (Math.max(dirt, cobble, sand) > 0.25) continue;

      const influences = getInfluences(regions, at.x, at.z);
      const view = chooseView(influences, roll);
      if (!view) continue;
      const color = view === GRASS_VIEW ? getTuftColor(influences) : undefined;
      const plants = field.get(view);
      const transform = { position: { ...at, y }, yaw, scale, color };
      if (plants) plants.push(transform);
      else field.set(view, [transform]);
    }
  return field;
};

const fields = new WeakMap<LevelMap, Field>();

const getField = (map: LevelMap, terrain: Terrain, regions: readonly RegionDefinition[]): Field => {
  let field = fields.get(map);
  if (!field) fields.set(map, (field = plant(map, terrain, regions)));
  return field;
};

interface GrassProps {
  map: LevelMap;
  terrain: Terrain;
  regions: readonly RegionDefinition[];
}

export const Grass = ({ map, terrain, regions }: GrassProps) =>
  // Под снегом травы не видно.
  !terrain.isSnowy &&
  [...getField(map, terrain, regions)].map(([view, transforms]) => (
    <Instances key={view.node} view={view} transforms={transforms} castShadow={false} />
  ));
