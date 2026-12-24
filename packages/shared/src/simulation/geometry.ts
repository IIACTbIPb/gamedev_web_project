import { ACTOR_CAPSULE } from '../config';
import type { Vec3 } from '../math';
import type { Obstacle } from '../world';

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Пересечение отрезка a→b с коробкой, повёрнутой вокруг Y.
 * Возвращает долю пути до входа в коробку (0..1) или null.
 */
export const segmentVsObstacle = (
  a: Vec3,
  b: Vec3,
  { center, halfExtents, yaw }: Obstacle,
): number | null => {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const toLocal = (p: Vec3): [number, number, number] => {
    const dx = p.x - center.x;
    const dz = p.z - center.z;
    return [dx * cos - dz * sin, p.y - center.y, dx * sin + dz * cos];
  };

  const start = toLocal(a);
  const end = toLocal(b);
  const half = [halfExtents.x, halfExtents.y, halfExtents.z] as const;

  let enter = 0;
  let exit = 1;
  for (let axis = 0; axis < 3; axis++) {
    const origin = start[axis]!;
    const delta = end[axis]! - origin;
    const extent = half[axis]!;

    if (Math.abs(delta) < 1e-9) {
      if (Math.abs(origin) > extent) return null;
      continue;
    }

    const t1 = (-extent - origin) / delta;
    const t2 = (extent - origin) / delta;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (enter > exit) return null;
  }
  return enter;
};

/**
 * Пересечение отрезка a→b с капсулой существа, стоящего в `feet`.
 * Возвращает долю пути в точке наибольшего сближения или null.
 */
export const segmentVsActor = (a: Vec3, b: Vec3, feet: Vec3): number | null => {
  const { radius, halfHeight, centerY } = ACTOR_CAPSULE;
  const axisBottom = feet.y + centerY - halfHeight;
  const axisLength = halfHeight * 2;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const ox = a.x - feet.x;
  const oy = a.y - axisBottom;
  const oz = a.z - feet.z;

  // Ближайшие точки двух отрезков, второй из которых вертикален.
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq < 1e-12) return null;
  const horizontalSq = dx * dx + dz * dz;

  let t = horizontalSq > 1e-9 ? clamp01(-(ox * dx + oz * dz) / horizontalSq) : 0;
  let h = oy + dy * t;
  if (h < 0 || h > axisLength) {
    h = Math.min(axisLength, Math.max(0, h));
    t = clamp01(-(ox * dx + (oy - h) * dy + oz * dz) / lengthSq);
    h = Math.min(axisLength, Math.max(0, oy + dy * t));
  }

  const distanceSq = (ox + dx * t) ** 2 + (oy + dy * t - h) ** 2 + (oz + dz * t) ** 2;
  return distanceSq <= radius * radius ? t : null;
};

/** Стоит ли цель в секторе удара. */
export const isInMeleeArc = (
  attacker: Vec3,
  yaw: number,
  target: Vec3,
  range: number,
  halfAngle: number,
): boolean => {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const dz = target.z - attacker.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance > range) return false;
  if (distance < 1e-6) return true;
  const cosAngle = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance;
  return cosAngle >= Math.cos(halfAngle);
};
