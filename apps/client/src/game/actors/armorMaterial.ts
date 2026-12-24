import type { WornItem } from '@game/shared';
import type { MeshStandardMaterial } from 'three';
import { ARMOR_VIEWS, getRefineLook } from '@/content/armor';
import { addShine } from '@/engine/materials/shine';

/** Одинаково заточенные доспехи делят один материал, поэтому толпа не создаёт лишних. */
const materials = new Map<string, MeshStandardMaterial>();

/** Материал доспеха с учётом заточки; незаточенному хватает исходного. */
export const getArmorMaterial = (
  source: MeshStandardMaterial,
  { itemId, refine }: WornItem,
): MeshStandardMaterial => {
  const look = getRefineLook(refine);
  if (!look) return source;
  const key = `${source.uuid}:${refine}`;
  let material = materials.get(key);
  if (!material) {
    const { polish, ...shine } = look;
    material = source.clone();
    material.color.multiplyScalar(1 + 0.55 * polish);
    material.roughness *= 1 - 0.3 * polish;
    if (shine.metal > 0) addShine(material, { color: ARMOR_VIEWS[itemId].glow, ...shine });
    materials.set(key, material);
  }
  return material;
};
