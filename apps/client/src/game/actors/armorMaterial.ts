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
  // Два доспеха могут делить модель, но светиться по-разному.
  const key = `${source.uuid}:${itemId}:${refine}`;
  let material = materials.get(key);
  if (!material) {
    const { polish, ...shine } = look;
    material = source.clone();
    material.color.multiplyScalar(1 + 0.55 * polish);
    material.roughness *= 1 - 0.3 * polish;
    const { glow, fabric } = ARMOR_VIEWS[itemId];
    const silk = fabric === 'cloth' ? shine.metal : 0;
    if (shine.metal > 0) addShine(material, { color: glow, silk, ...shine });
    materials.set(key, material);
  }
  return material;
};
