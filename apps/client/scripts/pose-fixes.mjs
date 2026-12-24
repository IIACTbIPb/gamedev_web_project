import { Quaternion, Vector3 } from 'three';
import { setWorldRotation, worldMatrix, worldPosition, worldRotation } from './skeleton.mjs';

/**
 * Правки позы для скелета Tripo. Модель здесь ещё в осях исходника: смотрит на +x,
 * левая сторона — −z.
 */
const SIDES = [
  { prefix: 'L_', outward: 1 },
  { prefix: 'R_', outward: -1 },
];
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const TO_LEFT_SIDE = new Vector3(0, 0, -1);
const DEGREES = Math.PI / 180;

/** Угол задают парой [сзади, спереди] или одним числом, если он не меняется. */
const mix = (angle, amount) =>
  typeof angle === 'number' ? angle : angle[0] + (angle[1] - angle[0]) * amount;

/** Направление висящей руки: `pitch` — вперёд, `out` — в сторону от тела, градусы. */
const limbDirection = (pitch, out, outward) =>
  new Vector3(
    Math.sin(pitch * DEGREES) * Math.cos(out * DEGREES),
    -Math.cos(pitch * DEGREES) * Math.cos(out * DEGREES),
    0,
  ).addScaledVector(TO_LEFT_SIDE, outward * Math.sin(out * DEGREES));

/** Создавать, пока скелет стоит в исходной позе: она служит образцом. */
export const createPoseFixes = (nodes) => {
  const find = (name) => nodes.find((node) => node.getName() === name);
  const chest = find('Spine02');
  const chestBind = worldRotation(chest).invert();

  const limbs = SIDES.map(({ prefix, outward }) => {
    const [upper, lower, hand, thigh, calf, foot, toe] = [
      'Upperarm',
      'Forearm',
      'Hand',
      'Thigh',
      'Calf',
      'Foot',
      'ToeBase',
    ].map((name) => find(prefix + name));
    // Подошва: точки под пяткой и носком, в осях своих костей.
    const along = worldPosition(toe).sub(worldPosition(foot)).setY(0).normalize();
    const solePoint = (bone, offset) =>
      worldPosition(bone)
        .addScaledVector(along, offset)
        .setY(0)
        .applyMatrix4(worldMatrix(bone).invert());
    const soles = [
      { bone: foot, point: solePoint(foot, -0.025) },
      { bone: toe, point: solePoint(toe, 0.035) },
    ];
    return { outward, upper, lower, hand, thigh, calf, foot, soles };
  });

  const bind = new Map(
    limbs.flatMap(({ upper, lower, hand }) =>
      [
        [upper, lower],
        [lower, hand],
      ].map(([bone, next]) => {
        const rest = new Quaternion(...bone.getRotation());
        const axis = new Vector3(...next.getTranslation()).normalize().applyQuaternion(rest);
        return [bone, { rest, axis }];
      }),
    ),
  );

  /** Направляет кость, не скручивая её вокруг собственной оси относительно меша. */
  const aim = (bone, direction) => {
    const { rest, axis } = bind.get(bone);
    const local = direction
      .clone()
      .applyQuaternion(worldRotation(bone.getParentNode()).invert())
      .normalize();
    const swing = new Quaternion().setFromUnitVectors(axis, local);
    bone.setRotation(swing.multiply(rest).normalize().toArray());
  };

  /** Куда повёрнута грудь, без наклона: руки висят отвесно, но крутятся вместе с телом. */
  const chestYaw = () => {
    const facing = FORWARD.clone().applyQuaternion(worldRotation(chest).multiply(chestBind));
    return new Quaternion().setFromAxisAngle(UP, Math.atan2(-facing.z, facing.x));
  };

  return {
    /** Насколько левое бедро впереди правого, радианы: по этому шагу машут руки. */
    stride() {
      const [left, right] = limbs.map(({ thigh, calf }) => {
        const direction = worldPosition(calf).sub(worldPosition(thigh));
        return Math.atan2(direction.x, -direction.y);
      });
      return left - right;
    },

    /** Высота самой низкой точки подошв. */
    lowestSole: () =>
      Math.min(
        ...limbs.flatMap(({ soles }) =>
          soles.map(({ bone, point }) => point.clone().applyMatrix4(worldMatrix(bone)).y),
        ),
      ),

    /**
     * Убирает скрутку предплечий. Движение рассчитано на то, что предплечье лежит вдоль
     * оси +y своей кости; у этой модели оно от оси отклонено, поэтому наводим по сетке.
     */
    untwistArms() {
      for (const { lower } of limbs) aim(lower, UP.clone().applyQuaternion(worldRotation(lower)));
    },

    /**
     * Ставит руки по углам. Между углами «сзади» и «спереди» рука ходит вместе с шагом:
     * `step` 1 — впереди левая нога и правая рука, −1 — наоборот.
     *
     * @param pitch подъём плеча вперёд
     * @param out   отведение плеча в сторону
     * @param bend  сгиб локтя
     * @param lowerOut отведение предплечья; меньше нуля — к середине тела
     * @param chestLeft на сколько градусов грудь довёрнута, чтобы смотреть вперёд: руки
     *   считаются от этого положения
     */
    poseArms({ pitch, out, bend, lowerOut }, step, chestLeft = 0) {
      const straight = new Quaternion().setFromAxisAngle(UP, -chestLeft * DEGREES);
      const yaw = chestYaw().multiply(straight);
      for (const { upper, lower, outward } of limbs) {
        const forward = (1 - outward * step) / 2;
        const upperPitch = mix(pitch, forward);
        const lowerPitch = upperPitch + mix(bend, forward);
        aim(upper, limbDirection(upperPitch, mix(out, forward), outward).applyQuaternion(yaw));
        aim(lower, limbDirection(lowerPitch, mix(lowerOut, forward), outward).applyQuaternion(yaw));
      }
    },

    /** Разводит ноги в стороны на `degrees`; стопы сохраняют свой наклон к земле. */
    spreadLegs(degrees) {
      for (const { thigh, foot, outward } of limbs) {
        const footRotation = worldRotation(foot);
        const turn = new Quaternion().setFromAxisAngle(FORWARD, outward * degrees * DEGREES);
        setWorldRotation(thigh, turn.multiply(worldRotation(thigh)));
        setWorldRotation(foot, footRotation);
      }
    },
  };
};

/**
 * Плавная волна шага вместо неровного замера: основная гармоника, от −1 до 1.
 *
 * @param samples замеры `stride` по кадрам, последний кадр повторяет первый
 * @param cycles  сколько полных циклов (левый и правый шаг) в клипе
 */
export const fitStep = (samples, cycles) => {
  const count = samples.length - 1;
  let [cos, sin] = [0, 0];
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * cycles * i) / count;
    cos += samples[i] * Math.cos(angle);
    sin += samples[i] * Math.sin(angle);
  }
  const phase = Math.atan2(sin, cos);
  return (frame) => Math.cos((2 * Math.PI * cycles * frame) / count - phase);
};

/** Сводит конец цикла с началом: остаток расхождения размазан по всем кадрам. */
export const closeLoop = (values, size) => {
  const frames = values.length / size - 1;
  const at = (frame) => values.slice(frame * size, (frame + 1) * size);
  const [first, last] = [at(0), at(frames)];
  if (size === 4) {
    const gap = new Quaternion(...first).multiply(new Quaternion(...last).invert());
    if (gap.w < 0) gap.set(-gap.x, -gap.y, -gap.z, -gap.w);
    for (let frame = 0; frame <= frames; frame++) {
      const fixed = new Quaternion()
        .slerp(gap, frame / frames)
        .multiply(new Quaternion(...at(frame)))
        .normalize();
      values.splice(frame * size, size, ...fixed.toArray());
    }
    return;
  }
  for (let frame = 0; frame <= frames; frame++)
    for (let axis = 0; axis < size; axis++)
      values[frame * size + axis] += ((first[axis] - last[axis]) * frame) / frames;
};
