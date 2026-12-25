import { MAX_REFINE } from '@game/shared';
import type { Entity } from 'koota';
import { Vector3 } from 'three';
import { ARMOR_SPARKS, WEAPON_SPARKS } from '@/content/gearSparks';
import { STATUS_VIEWS } from '@/content/statuses';
import { updateShine } from '@/engine/materials/shine';
import type { HeldBlade, TrailDefinition } from '@/engine/vfx/types';
import { readHeldBlade } from '../actors/holdWeapon';
import type { System } from '../context';
import { vfx } from '../vfx';
import {
  Avatar,
  Health,
  Motion,
  Outfit,
  PendingEffects,
  Position,
  Statuses,
  getActiveStatuses,
  isHidden,
  world,
} from '../world';

const createBlade = (): HeldBlade => ({ from: new Vector3(), to: new Vector3() });

/** Клинок героя, пока тот жив: за ним следят эффекты, которые длятся. */
const followBlade = (entity: Entity): (() => HeldBlade | null) => {
  const blade = createBlade();
  return () =>
    entity.isAlive() && entity.get(Health)!.hp > 0 && readHeldBlade(entity.get(Avatar), blade)
      ? blade
      : null;
};

const playDueEffects: System = ({ now }) => {
  for (const entity of world.query(PendingEffects)) {
    const pending = entity.get(PendingEffects)!;
    const due = pending.queue.filter(({ at }) => at <= now);
    if (due.length === 0) continue;
    pending.queue = pending.queue.filter(({ at }) => at > now);
    if (entity.get(Health)!.hp <= 0) pending.queue = [];
    else
      for (const { effect } of due)
        vfx.play(effect, {
          position: entity.get(Position)!,
          yaw: entity.get(Motion)!.yaw,
          refine: pending.refine,
          blade: followBlade(entity),
          body: () => (entity.isAlive() ? entity.get(Position)! : null),
        });
    if (pending.queue.length === 0) entity.remove(PendingEffects);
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

const sparkingBlade = createBlade();
const bladePoint = new Vector3();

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
      const steps = countSteps(sparks, now, delta);
      if (steps === 0 || !readHeldBlade(entity.get(Avatar), sparkingBlade)) continue;
      const { from, to } = sparkingBlade;
      for (let i = 0; i < steps; i++)
        sparks.emit(vfx.particles, bladePoint.lerpVectors(from, to, Math.random()), false);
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
