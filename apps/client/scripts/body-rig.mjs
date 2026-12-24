import { Matrix4, Quaternion, Vector3 } from 'three';
import { setWorldRotation, worldMatrix, worldPosition, worldRotation } from './skeleton.mjs';

/**
 * Управление телом для поз, построенных с нуля: таз и корпус ставятся поворотами, ноги —
 * точкой опоры, колено считается само.
 *
 * Модель в осях исходника: смотрит на +x, левая сторона — −z. Длины в метрах готового
 * персонажа, углы в градусах.
 */

/**
 * Как модель развёрнута в исходной позе, сняты с сетки: ноги — наружу, таз и грудь —
 * вправо. Всё это выпрямляется, поэтому нулевые углы — это «смотрит ровно вперёд».
 */
export const BIND_TURN = {
  L_: { knee: 22, shin: 8, foot: 20 },
  R_: { knee: 28, shin: 14, foot: 40 },
  hips: 6,
  chest: 4,
};

const DEGREES = Math.PI / 180;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const TOES_UP = new Vector3(0, 0, 1);

/** Влево, вперёд-назад (больше нуля — назад, носком вверх) и крен вправо. */
export const yawTurn = (degrees) => new Quaternion().setFromAxisAngle(UP, degrees * DEGREES);
export const pitchTurn = (degrees) => new Quaternion().setFromAxisAngle(TOES_UP, degrees * DEGREES);
export const rollTurn = (degrees) => new Quaternion().setFromAxisAngle(FORWARD, degrees * DEGREES);

/** Базис кости с осью `axis`, развёрнутой лицом к `front`. */
const basis = (axis, front) => {
  const side = axis.clone().cross(front).normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(axis, side.clone().cross(axis), side),
  );
};

/**
 * Создавать, пока скелет стоит в исходной позе.
 *
 * @param size метров в единице исходника
 */
export const createBodyRig = (nodes, size) => {
  const find = (name) => nodes.find((node) => node.getName() === name);
  const bindRotation = new Map(nodes.map((node) => [node, worldRotation(node)]));
  const turnFromBind = (node, turn) =>
    setWorldRotation(node, turn.clone().multiply(bindRotation.get(node)));

  const hips = find('Hip');
  const hipsBind = worldPosition(hips);
  const pelvis = find('Pelvis');
  const spine = ['Waist', 'Spine01', 'Spine02'].map(find);
  const neck = ['NeckTwist01', 'NeckTwist02', 'Head'].map(find);

  const createLeg = (prefix) => {
    const outward = prefix === 'L_' ? 1 : -1;
    const turns = BIND_TURN[prefix];
    const [thigh, calf, foot, toe] = ['Thigh', 'Calf', 'Foot', 'ToeBase'].map((name) =>
      find(prefix + name),
    );
    const [hip, knee, ankle, ball] = [thigh, calf, foot, toe].map(worldPosition);
    const facing = (degrees) => FORWARD.clone().applyQuaternion(yawTurn(outward * degrees));
    const straightFoot = yawTurn(-outward * turns.foot);
    return {
      outward,
      thigh,
      calf,
      foot,
      toe,
      straightFoot,
      ballHeight: ball.y * size,
      ankleFromBall: ankle.clone().sub(ball).applyQuaternion(straightFoot).setZ(0),
      lengths: [hip.distanceTo(knee), knee.distanceTo(ankle)],
      thighBind: basis(knee.clone().sub(hip).normalize(), facing(turns.knee)).invert(),
      calfBind: basis(ankle.clone().sub(knee).normalize(), facing(turns.shin)).invert(),
    };
  };
  const legs = { L_: createLeg('L_'), R_: createLeg('R_') };

  return {
    /** Высота подушечки стопы, когда стопа стоит на земле. */
    ballHeight: (side) => legs[side].ballHeight,

    /** Где щиколотка относительно подушечки при таком наклоне стопы: [вперёд, вверх]. */
    ankleOffset(side, pitch) {
      const offset = legs[side].ankleFromBall.clone().applyQuaternion(pitchTurn(pitch));
      return [offset.x * size, offset.y * size];
    },

    /**
     * @param shift смещение таза от исходного места: вперёд, вверх, влево
     * @param hipsTurn, chestTurn, headTurn повороты относительно «ровно вперёд»
     */
    poseTorso({ forward = 0, up = 0, left = 0, hipsTurn, chestTurn, headTurn }) {
      const lower = hipsTurn.clone().multiply(yawTurn(BIND_TURN.hips));
      const upper = chestTurn.clone().multiply(yawTurn(BIND_TURN.chest));
      const place = hipsBind.clone().add(new Vector3(forward, up, -left).divideScalar(size));
      turnFromBind(hips, lower);
      hips.setTranslation(place.applyMatrix4(worldMatrix(hips.getParentNode()).invert()).toArray());
      turnFromBind(pelvis, lower);
      spine.forEach((bone, i) =>
        turnFromBind(bone, lower.clone().slerp(upper, (i + 1) / spine.length)),
      );
      neck.forEach((bone, i) =>
        turnFromBind(bone, upper.clone().slerp(headTurn, (i + 1) / neck.length)),
      );
    },

    /**
     * Ставит ногу по подушечке стопы. Вызывать после `poseTorso`.
     *
     * @param forward, height, out место подушечки: вперёд от исходного таза, над землёй,
     *   в сторону от середины тела
     * @param pitch наклон стопы, `toePitch` — носка
     * @param yaw разворот стопы наружу, `kneeOut` — колена
     */
    poseLeg(side, { forward, height, out, pitch = 0, toePitch = pitch, yaw = 0, kneeOut = 0 }) {
      const leg = legs[side];
      const { outward } = leg;
      const footYaw = yawTurn(outward * yaw);
      const footTurn = footYaw.clone().multiply(pitchTurn(pitch));
      const ankle = new Vector3(
        hipsBind.x + forward / size,
        height / size,
        (-outward * out) / size,
      ).add(leg.ankleFromBall.clone().applyQuaternion(footTurn));

      // Колено: треугольник из двух костей в плоскости, которая смотрит туда же, куда оно.
      const hip = worldPosition(leg.thigh);
      const [upper, lower] = leg.lengths;
      const reach = ankle.clone().sub(hip);
      const distance = Math.min(reach.length(), (upper + lower) * 0.998);
      reach.normalize();
      const kneeFacing = FORWARD.clone().applyQuaternion(yawTurn(outward * kneeOut));
      const hinge = reach.clone().cross(kneeFacing).normalize();
      const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
      const knee = hip
        .clone()
        .addScaledVector(reach, along)
        .addScaledVector(hinge.clone().cross(reach), Math.sqrt(upper ** 2 - along ** 2));
      const end = hip.clone().addScaledVector(reach, distance);

      for (const [bone, bind, from, to] of [
        [leg.thigh, leg.thighBind, hip, knee],
        [leg.calf, leg.calfBind, knee, end],
      ]) {
        const axis = to.clone().sub(from).normalize();
        turnFromBind(bone, basis(axis, hinge.clone().cross(axis)).multiply(bind));
      }
      turnFromBind(leg.foot, footTurn.multiply(leg.straightFoot));
      turnFromBind(leg.toe, footYaw.multiply(pitchTurn(toePitch)).multiply(leg.straightFoot));
    },
  };
};
