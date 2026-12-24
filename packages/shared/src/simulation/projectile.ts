import { PROJECTILE_GRAVITY } from '../config';
import type { Vec3 } from '../math';

const CHEST_HEIGHT = 1.4;
const MUZZLE_FORWARD = 1.5;
const MUZZLE_RIGHT = 0.5;

/** Точка, откуда проверяем вылет: стена или враг вплотную должны ловить стрелу. */
export const getChestPosition = (feet: Vec3): Vec3 => ({
  x: feet.x,
  y: feet.y + CHEST_HEIGHT,
  z: feet.z,
});

/** Точка вылета: перед стрелком и чуть правее, у лука. */
export const getMuzzlePosition = (feet: Vec3, direction: Vec3): Vec3 => {
  const length = Math.hypot(direction.x, direction.z);
  const forwardX = length > 1e-3 ? direction.x / length : 0;
  const forwardZ = length > 1e-3 ? direction.z / length : 1;
  return {
    x: feet.x + forwardX * MUZZLE_FORWARD - forwardZ * MUZZLE_RIGHT,
    y: feet.y + CHEST_HEIGHT,
    z: feet.z + forwardZ * MUZZLE_FORWARD + forwardX * MUZZLE_RIGHT,
  };
};

/**
 * Траектория задана формулой, а не шагами интегратора, поэтому не зависит от
 * частоты кадров и у клиента с сервером совпадает.
 */
export const getProjectilePosition = (origin: Vec3, velocity: Vec3, seconds: number): Vec3 => ({
  x: origin.x + velocity.x * seconds,
  y: origin.y + velocity.y * seconds - 0.5 * PROJECTILE_GRAVITY * seconds * seconds,
  z: origin.z + velocity.z * seconds,
});
