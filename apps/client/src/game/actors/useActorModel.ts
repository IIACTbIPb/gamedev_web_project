import { getArchetype, getStatus, type ArchetypeId, type Equipment } from '@game/shared';
import { useGLTF } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Mesh,
  SRGBColorSpace,
  TextureLoader,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ARMOR_VIEWS } from '@/content/armor';
import { getActorView } from '@/content/registry';
import { WEAPON_VIEWS } from '@/content/weapons';
import { Animator } from '@/engine/animation/Animator';
import { clonePatched } from '@/engine/world/patchMaterial';
import { holdWeapon } from './holdWeapon';
import { wearArmor } from './wearArmor';

export interface ActorModel {
  object: Object3D;
  animator: Animator;
  setYaw(yaw: number): void;
  setOpacity(opacity: number): void;
  dispose(): void;
}

const canHide = (id: ArchetypeId): boolean =>
  Object.values(getArchetype(id).abilities).some(({ effects }) =>
    effects.some((effect) => effect.type === 'applyStatus' && getStatus(effect.status).hidden),
  );

/** Материалы модели общие для всех копий; полупрозрачному персонажу нужны свои. */
const cloneMaterials = (object: Object3D): Material[] => {
  const clones = new Map<Material, Material>();
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const source = child.material as Material;
    let copy = clones.get(source);
    if (!copy) {
      copy = clonePatched(source);
      copy.transparent = true;
      clones.set(source, copy);
    }
    child.material = copy;
  });
  return [...clones.values()];
};

/** Одинаково окрашенные звери делят один материал. */
const coatMaterials = new WeakMap<Texture, MeshStandardMaterial>();

/** Меняет модели окрас: развёртка та же, другая только текстура. */
const wearCoat = (object: Object3D, coat: Texture): void =>
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    let material = coatMaterials.get(coat);
    if (!material) {
      material = (child.material as MeshStandardMaterial).clone();
      // В glTF начало текстуры сверху, а не снизу.
      coat.flipY = false;
      coat.colorSpace = SRGBColorSpace;
      material.map = coat;
      coatMaterials.set(coat, material);
    }
    child.material = material;
  });

const NOTHING: Equipment = {};

/** Копия модели существа с собственным скелетом и аниматором, одетая и вооружённая. */
export const useActorModel = (
  id: ArchetypeId,
  { armor, weapon }: Equipment = NOTHING,
): ActorModel => {
  const { model, animations } = getActorView(id);
  const armorUrl = armor && ARMOR_VIEWS[armor.itemId].url;
  const weaponUrl = weapon && WEAPON_VIEWS[weapon.itemId].url;
  const urls = [model.url, ...(model.animationUrls ?? []), armorUrl, weaponUrl].filter(
    (url) => url !== undefined,
  );
  const files = useGLTF(urls);
  const [coat] = useLoader(TextureLoader, model.coat ? [model.coat] : []);

  const instance = useMemo<ActorModel>(() => {
    const object = cloneSkinned(files[0].scene);
    if (coat) wearCoat(object, coat);
    // Снаряжение в списке последнее: сначала доспех, потом оружие.
    const gear = files.slice(files.length - Number(Boolean(armor)) - Number(Boolean(weapon)));
    const armorSkeleton = wearArmor(object, armor, armor && gear[0].scene);
    object.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    holdWeapon(object, weapon, weapon && gear.at(-1)?.scene);
    const ownMaterials = canHide(id) ? cloneMaterials(object) : [];
    const clips = files.flatMap((file) => file.animations);
    const animator = new Animator(object, clips, animations);
    return {
      object,
      animator,
      setYaw(yaw) {
        object.rotation.y = yaw;
      },
      setOpacity(opacity) {
        for (const material of ownMaterials) material.opacity = opacity;
      },
      dispose() {
        animator.stop();
        armorSkeleton?.dispose();
        for (const material of ownMaterials) material.dispose();
      },
    };
  }, [files, coat, animations, id, armor, weapon]);

  useEffect(() => () => instance.dispose(), [instance]);

  return instance;
};
