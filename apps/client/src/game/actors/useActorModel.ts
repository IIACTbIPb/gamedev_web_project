import { getArchetype, getStatus, type ArchetypeId, type Equipment } from '@game/shared';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { Mesh, type Material, type Object3D } from 'three';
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

  const instance = useMemo<ActorModel>(() => {
    const object = cloneSkinned(files[0].scene);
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
  }, [files, animations, id, armor, weapon]);

  useEffect(() => () => instance.dispose(), [instance]);

  return instance;
};
