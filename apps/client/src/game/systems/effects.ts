import { MAX_REFINE } from '@game/shared';
import { armorSparks } from '@/content/armorSparks';
import { STATUS_VIEWS } from '@/content/statuses';
import { updateShine } from '@/engine/materials/shine';
import type { TrailDefinition } from '@/engine/vfx/types';
import type { System } from '../context';
import { vfx } from '../vfx';
import {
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

const emitArmorSparks: System = ({ now, delta }) => {
  const steps = countSteps(armorSparks, now, delta);
  if (steps === 0) return;
  for (const entity of world.query(Outfit, Health, Position)) {
    const { armor } = entity.get(Outfit)!.equipment;
    if (armor?.refine !== MAX_REFINE || entity.get(Health)!.hp <= 0) continue;
    if (isHidden(entity, now)) continue;
    for (let i = 0; i < steps; i++) armorSparks.emit(vfx.particles, entity.get(Position)!, false);
  }
};

/** Запускает эффекты по состоянию мира и двигает уже запущенные. */
export const effectsSystem: System = (context) => {
  playDueEffects(context);
  emitTrails(context);
  emitArmorSparks(context);
  updateShine(context.now);
  vfx.update(context.delta);
};
