import type { ItemIdInSlot, WornItem } from '@game/shared';
import { Bone, Skeleton, SkinnedMesh, type MeshStandardMaterial, type Object3D } from 'three';
import { ARMOR_VIEWS } from '@/content/armor';
import { getRefineLook } from '@/content/refineLook';
import { reflectScene } from '@/engine/materials/shine';
import { getGearMaterial } from './gearMaterial';

/** Имена частей героя и доспеха; их задаёт сборка моделей, см. scripts/outfit.mjs. */
const BODY = 'BodyMesh';
/** Голова под глухой воротник, где шея сужена, и под открытый — с шеей как она есть. */
const HEADS = { closed: 'HeadMesh', open: 'OpenHeadMesh' } as const;
/** Кисти у героя одни на все наряды; у доспеха своих нет. */
const HANDS = 'HandsMesh';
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
 * Одевает героя: тело доспеха вешается на его скелет, а от прежнего вида остаются голова и
 * кисти. Без доспеха показывается тело целиком. Возвращает, что нужно освободить.
 */
export const wearArmor = (
  hero: Object3D,
  worn?: WornItem<ItemIdInSlot<'armor'>>,
  armor?: Object3D,
): Skeleton | null => {
  const shared = [...Object.values(HEADS), HANDS].map((name) => hero.getObjectByName(name));
  for (const part of shared) if (part) part.visible = false;

  const source = armor?.getObjectByName(ARMOR);
  if (!worn || !(source instanceof SkinnedMesh)) return null;
  const collar = source.userData.collar === 'open' ? 'open' : 'closed';
  const parts = [BODY, HEADS[collar], HANDS];
  const [body, head, hands] = parts.map((name) => hero.getObjectByName(name));
  if (!body || !head || !hands) {
    console.error(`Герой не готов к доспеху «${worn.itemId}»: ему нужны ${parts.join(', ')}`);
    return null;
  }
  const names = source.skeleton.bones.map(({ name }) => name);
  const bones = findBones(hero, names, worn.itemId);
  if (!bones) return null;

  body.visible = false;
  head.visible = true;
  hands.visible = true;
  const skeleton = new Skeleton(bones, source.skeleton.boneInverses);
  const { glow, fabric } = ARMOR_VIEWS[worn.itemId];
  const material = getGearMaterial(source.material as MeshStandardMaterial, worn, {
    color: glow,
    silk: fabric === 'cloth' ? 1 : 0,
  });
  const mesh = new SkinnedMesh(source.geometry, material);
  if (getRefineLook(worn.refine)?.metal) reflectScene(mesh);
  mesh.bind(skeleton, source.bindMatrix);
  body.parent?.add(mesh);
  return skeleton;
};
