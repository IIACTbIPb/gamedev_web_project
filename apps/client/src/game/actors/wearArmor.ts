import type { WornItem } from '@game/shared';
import { Bone, Skeleton, SkinnedMesh, type MeshStandardMaterial, type Object3D } from 'three';
import { getRefineLook } from '@/content/armor';
import { reflectScene } from '@/engine/materials/shine';
import { getArmorMaterial } from './armorMaterial';

/** Имена частей героя и доспеха; их задаёт сборка моделей, см. scripts/outfit.mjs. */
const BODY = 'BodyMesh';
/** Голова под глухой воротник, где шея сужена, и под открытый — с шеей как она есть. */
const HEADS = { closed: 'HeadMesh', open: 'OpenHeadMesh' } as const;
const ARMOR = 'ArmorMesh';

/**
 * Кости героя для доспеха. Чужой скелет исказил бы модель без единой ошибки, поэтому
 * несовпадение — повод показать героя в обычной одежде и сказать, в чём дело.
 */
const findBones = (hero: Object3D, names: readonly string[], itemId: string): Bone[] | null => {
  const bones = names.map((name) => hero.getObjectByName(name));
  if (bones.every((bone) => bone instanceof Bone)) return bones;
  const missing = names.filter((_, i) => !(bones[i] instanceof Bone));
  console.error(
    `Доспех «${itemId}» собран не для этого героя: у него нет костей ${missing.join(', ')}`,
  );
  return null;
};

/**
 * Одевает героя: тело доспеха вешается на его скелет, а от прежнего вида остаётся голова.
 * Без доспеха показывается тело целиком. Возвращает, что нужно освободить.
 */
export const wearArmor = (hero: Object3D, worn?: WornItem, armor?: Object3D): Skeleton | null => {
  const heads = Object.values(HEADS).map((name) => hero.getObjectByName(name));
  for (const head of heads) if (head) head.visible = false;

  const body = hero.getObjectByName(BODY);
  const source = armor?.getObjectByName(ARMOR);
  if (!worn || !(source instanceof SkinnedMesh)) return null;
  const collar = source.userData.collar === 'open' ? 'open' : 'closed';
  const head = hero.getObjectByName(HEADS[collar]);
  if (!body || !head) {
    console.error(`Герой не готов к доспеху «${worn.itemId}»: нет ${BODY} или ${HEADS[collar]}`);
    return null;
  }
  const names = source.skeleton.bones.map(({ name }) => name);
  const bones = findBones(hero, names, worn.itemId);
  if (!bones) return null;

  body.visible = false;
  head.visible = true;
  const skeleton = new Skeleton(bones, source.skeleton.boneInverses);
  const material = getArmorMaterial(source.material as MeshStandardMaterial, worn);
  const mesh = new SkinnedMesh(source.geometry, material);
  if (getRefineLook(worn.refine)?.metal) reflectScene(mesh, material);
  mesh.bind(skeleton, source.bindMatrix);
  body.parent?.add(mesh);
  return skeleton;
};
