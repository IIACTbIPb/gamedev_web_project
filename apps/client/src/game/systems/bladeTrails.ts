import type { Entity } from 'koota';
import { Vector3 } from 'three';
import { WEAPON_VIEWS } from '@/content/weapons';
import { BladeTrail } from '@/engine/vfx/BladeTrail';
import { readHeldBlade } from '../actors/holdWeapon';
import type { System } from '../context';
import { vfx } from '../vfx';
import { Action, Avatar, Health, Outfit, isHidden, world } from '../world';

const trails = new Map<Entity, { itemId: string; trail: BladeTrail }>();
const blade = { from: new Vector3(), to: new Vector3() };

const getTrail = (entity: Entity): BladeTrail | null => {
  const weapon = entity.get(Outfit)?.equipment.weapon;
  if (!weapon) return null;
  const current = trails.get(entity);
  if (current?.itemId === weapon.itemId) return current.trail;
  current?.trail.dispose();
  const trail = new BladeTrail(WEAPON_VIEWS[weapon.itemId].trail);
  vfx.root.add(trail.mesh);
  trails.set(entity, { itemId: weapon.itemId, trail });
  return trail;
};

/** Рисует след за клинком, пока идёт взмах, и даёт ему погаснуть. */
export const bladeTrailsSystem: System = ({ now }) => {
  for (const entity of world.query(Outfit, Action, Avatar, Health)) {
    const { hasTrail, until } = entity.get(Action)!;
    if (!hasTrail || now >= until || entity.get(Health)!.hp <= 0 || isHidden(entity, now)) continue;
    if (readHeldBlade(entity.get(Avatar), blade)) getTrail(entity)?.add(blade.from, blade.to, now);
  }
  for (const [entity, { trail }] of trails) {
    if (trail.update(now) && entity.isAlive()) continue;
    trail.dispose();
    trails.delete(entity);
  }
};
