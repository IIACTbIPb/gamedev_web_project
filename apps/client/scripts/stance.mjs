import { Vector3 } from 'three';
import { bulge } from './skinned-body.mjs';

/**
 * Как герой развёрнут в исходной позе, градусы: колени, голени и стопы — наружу, таз и грудь —
 * вправо. Сборка всё это выпрямляет, поэтому ошибка здесь видна сразу: стопы и корпус смотрят
 * вбок. Углы снимаются с модели, а неточные можно поправить в описании героя.
 */
const DEGREES = Math.PI / 180;
/** Насколько колено должно выступать, чтобы верить ему, а не стопе; в долях роста. */
const CLEAR_BEND = 0.06;

/** Разворот стопы — главная ось её отпечатка на земле, радианы. */
export const footYaw = ({ vertices, weightOf }, prefix) => {
  const sole = vertices
    .filter((v) => v.position.y < 0.05 && weightOf(v, new RegExp(`^${prefix}(Foot|Toe)`)) > 0.5)
    .map((v) => v.position);
  if (sole.length === 0) throw new Error(`У модели нет подошвы «${prefix}»: стоит ли она на нуле?`);
  const center = sole.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(sole.length);
  let [xx, zz, xz] = [0, 0, 0];
  for (const { x, z } of sole) {
    xx += (x - center.x) ** 2;
    zz += (z - center.z) ** 2;
    xz += (x - center.x) * (z - center.z);
  }
  const angle = Math.atan2(2 * xz, xx - zz) / 2;
  return Math.cos(angle) < 0 ? angle + Math.PI : angle;
};

const measureLeg = (body, prefix, outward) => {
  const foot = (-outward * footYaw(body, prefix)) / DEGREES;
  const joints = ['Thigh', 'Calf', 'Foot'].map((name) => body.jointAt(prefix + name));
  const { direction, length } = bulge(...joints);
  // Почти прямая нога о колене ничего не говорит: обычно оно смотрит чуть прямее стопы.
  const knee =
    length > CLEAR_BEND ? (outward * Math.atan2(-direction.z, direction.x)) / DEGREES : foot * 0.75;
  return { knee, shin: foot * 0.4, foot };
};

/** Поворот вправо по паре суставов. Они стоят грубее сетки, поэтому берётся половина. */
const measureTurn = ({ jointAt }, name) => {
  const across = jointAt(`R_${name}`).sub(jointAt(`L_${name}`));
  return Math.atan2(-across.x, across.z) / DEGREES / 2;
};

/** @param known углы из описания героя; чего в нём нет, снимается с модели */
export const getStance = (body, known = {}) => ({
  hips: known.hips ?? measureTurn(body, 'Thigh'),
  chest: known.chest ?? measureTurn(body, 'Upperarm'),
  L_: { ...measureLeg(body, 'L_', 1), ...known.L_ },
  R_: { ...measureLeg(body, 'R_', -1), ...known.R_ },
});
