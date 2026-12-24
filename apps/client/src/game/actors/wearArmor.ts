import type { WornItem } from '@game/shared';
import { Skeleton, SkinnedMesh, type Bone, type MeshStandardMaterial, type Object3D } from 'three';
import { getRefineLook } from '@/content/armor';
import { reflectScene } from '@/engine/materials/shine';
import { getArmorMaterial } from './armorMaterial';

/** Имена частей героя и доспеха; их задаёт сборка моделей, см. scripts/outfit.mjs. */
const BODY = 'BodyMesh';
const HEAD = 'HeadMesh';
const ARMOR = 'ArmorMesh';

/**
 * Одевает героя: тело доспеха вешается на его скелет, а от прежнего вида остаётся голова.
 * Без доспеха показывается тело целиком. Возвращает, что нужно освободить.
 */
export const wearArmor = (hero: Object3D, worn?: WornItem, armor?: Object3D): Skeleton | null => {
  const body = hero.getObjectByName(BODY);
  const head = hero.getObjectByName(HEAD);
  const source = armor?.getObjectByName(ARMOR);
  const isDressed = worn !== undefined && body !== undefined && source instanceof SkinnedMesh;
  if (head) head.visible = isDressed;
  if (body) body.visible = !isDressed;
  if (!isDressed) return null;

  const bones = source.skeleton.bones.map(({ name }) => hero.getObjectByName(name) as Bone);
  const skeleton = new Skeleton(bones, source.skeleton.boneInverses);
  const material = getArmorMaterial(source.material as MeshStandardMaterial, worn);
  const mesh = new SkinnedMesh(source.geometry, material);
  if (getRefineLook(worn.refine)?.metal) reflectScene(mesh, material);
  mesh.bind(skeleton, source.bindMatrix);
  body.parent?.add(mesh);
  return skeleton;
};
