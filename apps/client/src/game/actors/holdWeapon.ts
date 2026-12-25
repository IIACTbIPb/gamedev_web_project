import type { ItemIdInSlot, WornItem } from '@game/shared';
import {
  Box3,
  Mesh,
  Vector3,
  type BufferGeometry,
  type MeshStandardMaterial,
  type Object3D,
  type QuaternionTuple,
} from 'three';
import { getRefineLook } from '@/content/refineLook';
import { WEAPON_VIEWS } from '@/content/weapons';
import { createAura } from '@/engine/materials/aura';
import { reflectScene } from '@/engine/materials/shine';
import { getGearMaterial } from './gearMaterial';

/** Имена задаёт сборка моделей, см. scripts/weapon.mjs. */
const SOCKET = 'WeaponSocket';
const SOURCE = 'WeaponMesh';
/** Так оружие зовётся в руке: по этому имени его находят искры. */
const HELD_WEAPON = 'HeldWeapon';

export interface Blade {
  from: Vector3;
  to: Vector3;
}

const blades = new WeakMap<BufferGeometry, Blade>();

/** Середина сечения оружия между двумя высотами. */
const getMiddle = ({ attributes }: BufferGeometry, low: number, high: number): Vector3 => {
  const point = new Vector3();
  const slice = new Box3();
  for (let i = 0; i < attributes.position.count; i++) {
    point.fromBufferAttribute(attributes.position, i);
    if (point.y >= low && point.y <= high) slice.expandByPoint(point);
  }
  return slice.getCenter(point);
};

/**
 * Линия клинка от гарды до острия в осях оружия. Начало координат — в рукояти, но сам клинок
 * бывает к ней под углом, поэтому линия снимается с модели.
 */
export const getBlade = (geometry: BufferGeometry): Blade => {
  let blade = blades.get(geometry);
  if (!blade) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const tip = geometry.boundingBox!.max.y;
    blade = {
      from: getMiddle(geometry, tip * 0.2, tip * 0.4),
      to: getMiddle(geometry, tip * 0.88, tip),
    };
    blades.set(geometry, blade);
  }
  return blade;
};

/** Оружие в руке героя, если оно там есть. */
export const getHeldWeapon = (hero: Object3D | undefined): Mesh | undefined => {
  const held = hero?.getObjectByName(HELD_WEAPON);
  return held instanceof Mesh ? held : undefined;
};

/** Где сейчас клинок героя, в координатах мира; false — в руке ничего нет. */
export const readHeldBlade = (hero: Object3D | undefined, target: Blade): boolean => {
  const held = getHeldWeapon(hero);
  if (!held) return false;
  const { from, to } = getBlade(held.geometry);
  target.from.copy(from).applyMatrix4(held.matrixWorld);
  target.to.copy(to).applyMatrix4(held.matrixWorld);
  return true;
};

/** Вкладывает оружие в руку героя. Место под него отмечено на скелете, см. `grip`. */
export const holdWeapon = (
  hero: Object3D,
  worn?: WornItem<ItemIdInSlot<'weapon'>>,
  weapon?: Object3D,
): void => {
  const source = weapon?.getObjectByName(SOURCE);
  if (!worn || !(source instanceof Mesh)) return;
  const socket = hero.getObjectByName(SOCKET);
  if (!socket) {
    console.error(`Герою некуда взять «${worn.itemId}»: в его модели нет ${SOCKET}`);
    return;
  }

  const { glow: color } = WEAPON_VIEWS[worn.itemId];
  const { metal = 0, glow = 0 } = getRefineLook(worn.refine) ?? {};
  const material = getGearMaterial(source.material as MeshStandardMaterial, worn, {
    color,
    heat: glow,
  });
  const mesh = new Mesh(source.geometry as BufferGeometry, material);
  mesh.name = HELD_WEAPON;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (metal > 0) reflectScene(mesh);
  if (glow > 0) mesh.add(createAura(color, glow, getBlade(source.geometry)));
  // Кисть повёрнута под оружие: движения её не трогают, поэтому хватает одного раза.
  const { hand } = socket.userData as { hand?: QuaternionTuple };
  if (hand) socket.parent?.quaternion.fromArray(hand);
  socket.add(mesh);
};
