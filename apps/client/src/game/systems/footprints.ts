import { Vector3 } from 'three';
import { getActorView } from '@/content/registry';
import type { System } from '../context';
import { footprints } from '../footprints';
import { getCurrentMap } from '../levelMap';
import { Health, Identity, Position, Steps, world } from '../world';

/** Выше над землёй — уже прыжок. */
const AIRBORNE = 0.45;
/** Больше за кадр не пройти: это перенос, а не шаг. */
const TELEPORT = 6;
const DEFAULT_STEP = { kind: 'boot', size: 0.72, stride: 1.05, spread: 0.2 } as const;
const SLOPE_REACH = 0.8;

const normal = new Vector3();

/** Каждый, кто идёт по снегу, оставляет следы: левый, правый, левый… */
export const footprintsSystem: System = ({ now }) => {
  footprints.update(now);
  const map = getCurrentMap();
  const { terrain } = map;
  if (!terrain?.isSnowy) return;

  for (const entity of world.query(Position, Steps, Identity)) {
    const { x, y, z } = entity.get(Position)!;
    const steps = entity.get(Steps)!;
    const dx = x - steps.x;
    const dz = z - steps.z;
    const distance = Math.hypot(dx, dz);
    const view = getActorView(entity.get(Identity)!.archetypeId);
    const { kind, size, stride, spread } = view.footprint ?? DEFAULT_STEP;
    if (distance < stride) continue;

    steps.x = x;
    steps.z = z;
    if (distance > TELEPORT || entity.get(Health)!.hp <= 0) continue;
    if (y - map.getGroundHeight(x, z) > AIRBORNE) continue;
    if (terrain.getSurface(x, z).ice > 0.5) continue;

    steps.side = -steps.side;
    const at = {
      x: x - (dz / distance) * spread * steps.side,
      z: z + (dx / distance) * spread * steps.side,
    };
    const { x: px, z: pz } = at;
    normal
      .set(
        terrain.getHeight(px - SLOPE_REACH, pz) - terrain.getHeight(px + SLOPE_REACH, pz),
        SLOPE_REACH * 2,
        terrain.getHeight(px, pz - SLOPE_REACH) - terrain.getHeight(px, pz + SLOPE_REACH),
      )
      .normalize();
    footprints.add({
      kind,
      size,
      position: { ...at, y: terrain.getHeight(px, pz) },
      yaw: Math.atan2(dx, dz),
      normal,
    });
  }
};
