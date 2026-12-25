import type { WornItem } from '@game/shared';
import type { MeshStandardMaterial } from 'three';
import { getRefineLook } from '@/content/refineLook';
import { addShine } from '@/engine/materials/shine';

interface GearShine {
  /** Цвет свечения. */
  color: string;
  /** Доля шёлкового перелива на ткани. */
  silk?: number;
  /** Насколько раскалена сталь. */
  heat?: number;
}

/** Одинаково заточенные предметы делят один материал, поэтому толпа не создаёт лишних. */
const materials = new Map<string, MeshStandardMaterial>();

/** Материал снаряжения с учётом заточки; незаточенному хватает исходного. */
export const getGearMaterial = (
  source: MeshStandardMaterial,
  { itemId, refine }: WornItem,
  { color, silk = 0, heat = 0 }: GearShine,
): MeshStandardMaterial => {
  const look = getRefineLook(refine);
  if (!look) return source;
  // Два предмета могут делить модель, но светиться по-разному.
  const key = `${source.uuid}:${itemId}:${refine}`;
  let material = materials.get(key);
  if (!material) {
    const { polish, metal, glow, sparkle } = look;
    material = source.clone();
    material.color.multiplyScalar(1 + 0.55 * polish);
    material.roughness *= 1 - 0.3 * polish;
    if (metal > 0) addShine(material, { color, metal, silk: silk * metal, glow, heat, sparkle });
    materials.set(key, material);
  }
  return material;
};
