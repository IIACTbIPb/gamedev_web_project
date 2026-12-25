import { MAX_REFINE } from '@game/shared';
import { Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import { ARMOR_SPARKS, WEAPON_SPARKS } from '@/content/gearSparks';
import { STATUS_VIEWS } from '@/content/statuses';
import { updateShine } from '@/engine/materials/shine';
import type { TrailDefinition } from '@/engine/vfx/types';
import { HELD_WEAPON, getBlade } from '../actors/holdWeapon';
import type { System } from '../context';
import { vfx } from '../vfx';
import {
  Avatar,
  Health,
  Motion,
  Outfit,
  PendingEffect,
  Position,
  Statuses,
  getActiveStatuses,
  isHidden,
  world,
} from '../world';

const playDueEffects: System = ({ now }) => {
  for (const entity of world.query(PendingEffect)) {
    const { at, effect } = entity.get(PendingEffect)!;
    if (now < at) continue;
    entity.remove(PendingEffect);
    if (entity.get(Health)!.hp > 0)
      vfx.play(effect, { position: entity.get(Position)!, yaw: entity.get(Motion)!.yaw });
  }
};

/** Сколько раз шаг `interval` уложился в этот кадр. */
const countSteps = ({ interval }: TrailDefinition, now: number, delta: number): number =>
  Math.floor(now / interval) - Math.floor((now - delta) / interval);

const emitTrails: System = ({ now, delta }) => {
  for (const entity of world.query(Statuses, Motion, Position)) {
    if (entity.get(Statuses)!.size === 0) continue;
    for (const status of getActiveStatuses(entity, now)) {
      const { trail } = STATUS_VIEWS[status];
      if (!trail) continue;
      const isMoving = entity.get(Motion)!.locomotion !== 'idle';
      for (let i = countSteps(trail, now, delta); i > 0; i--)
        trail.emit(vfx.particles, entity.get(Position)!, isMoving);
    }
  }
};

const bladePoint = new Vector3();

/** Случайная точка клинка в мире. */
const pickBladePoint = (weapon: Object3D | undefined): Vector3 | null => {
  if (!(weapon instanceof Mesh)) return null;
  const { from, to } = getBlade(weapon.geometry as BufferGeometry);
  bladePoint.lerpVectors(from, to, Math.random());
  return bladePoint.applyMatrix4(weapon.matrixWorld);
};

const emitGearSparks: System = ({ now, delta }) => {
  for (const entity of world.query(Outfit, Health, Position)) {
    const { armor, weapon } = entity.get(Outfit)!.equipment;
    if (armor?.refine !== MAX_REFINE && weapon?.refine !== MAX_REFINE) continue;
    if (entity.get(Health)!.hp <= 0 || isHidden(entity, now)) continue;

    if (armor?.refine === MAX_REFINE) {
      const sparks = ARMOR_SPARKS[armor.itemId];
      for (let i = countSteps(sparks, now, delta); i > 0; i--)
        sparks.emit(vfx.particles, entity.get(Position)!, false);
    }
    if (weapon?.refine === MAX_REFINE) {
      const sparks = WEAPON_SPARKS[weapon.itemId];
      for (let i = countSteps(sparks, now, delta); i > 0; i--) {
        const point = pickBladePoint(entity.get(Avatar)?.getObjectByName(HELD_WEAPON));
        if (point) sparks.emit(vfx.particles, point, false);
      }
    }
  }
};

/** Запускает эффекты по состоянию мира и двигает уже запущенные. */
export const effectsSystem: System = (context) => {
  playDueEffects(context);
  emitTrails(context);
  emitGearSparks(context);
  updateShine(context.now);
  vfx.update(context.delta);
};
