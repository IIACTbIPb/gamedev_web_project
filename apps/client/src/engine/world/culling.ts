import type { Camera, Object3D } from 'three';

interface Cullable {
  object: Object3D;
  x: number;
  z: number;
  radius: number;
  visibleFor: number;
}

const cullables = new Set<Cullable>();

/** Прячет объект, когда камера дальше `visibleFor` метров от его края. Возвращает отмену. */
export const cullByDistance = (cullable: Cullable): (() => void) => {
  cullables.add(cullable);
  return () => cullables.delete(cullable);
};

export const updateCulling = ({ position }: Camera): void => {
  for (const { object, x, z, radius, visibleFor } of cullables)
    object.visible = Math.hypot(position.x - x, position.z - z) - radius < visibleFor;
};
