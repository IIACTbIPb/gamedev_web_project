import { Quaternion, Vector3 } from 'three';
import { createArm } from './arm-solver.mjs';
import { createBodyRig, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';
import { createBodyVolume } from './body-volume.mjs';
import { openCurve } from './curves.mjs';
import { GUARD, LEGS, createGuard } from './guard.mjs';
import { setWorldRotation, worldMatrix, worldPosition, worldRotation } from './skeleton.mjs';

/**
 * Базовая атака мечом: связка из четырёх взмахов по покадровому разбору видео Metin2 (30 к/с).
 *
 * 1. Рубка справа сверху влево вниз, шаг правой.
 * 2. Обратный удар слева направо на уровне пояса, широкий выпад левой.
 * 3. Взмах снизу справа вверх налево, шаг правой.
 * 4. Удар сверху двумя руками с глубоким выпадом левой и возврат в стойку.
 *
 * Время — секунды видео от начала связки; в игре она идёт в PACE раз медленнее. Герой всё это время едет вперёд с постоянной скоростью:
 * сдвиг делает игра, а здесь стопы уезжают назад ровно на столько же и поэтому стоят на земле.
 * Границы взмахов и сдвиг повторяют SWORD_ATTACK из packages/shared/src/combat/swordAttack.ts.
 */
/** Во сколько раз связка в игре медленнее, чем на видео. */
export const PACE = 1.35;
export const ATTACK_STEPS = [
  { from: 0, to: 0.42, travel: 0.7 },
  { from: 0.42, to: 0.8, travel: 0.5 },
  { from: 0.8, to: 1.27, travel: 0.7 },
  { from: 1.27, to: 2.1, travel: 0.9 },
];
const END = 2.1;

const linear = (keys) => (at) => {
  const i = Math.max(
    0,
    keys.findLastIndex(([moment], k) => moment <= at && k < keys.length - 1),
  );
  const [[t0, v0], [t1, v1]] = [keys[i], keys[i + 1]];
  return v0 + ((v1 - v0) * (at - t0)) / (t1 - t0);
};
/** Сколько метров герой уже проехал. */
const TRAVEL = linear(
  ATTACK_STEPS.reduce((keys, { to, travel }) => [...keys, [to, keys.at(-1)[1] + travel]], [[0, 0]]),
);

/** Таз: сколько он прошёл по земле вместе с выпадами и насколько ниже исходного, метры. */
const HIPS_PATH = openCurve([
  [0, 0],
  [0.16, 0.42],
  [0.33, 0.62],
  [0.42, 0.74],
  [0.57, 1.28],
  [0.8, 1.45],
  [0.95, 1.78],
  [1.04, 1.93],
  [1.27, 2.02],
  [1.45, 2.18],
  [1.57, 2.5],
  [1.64, 2.74],
  [1.85, 2.8],
  [END, 2.8],
]);
const HIPS_DROP = [
  [0.04, 0.16],
  [0.17, 0.3],
  [0.33, 0.32],
  [0.44, 0.27],
  [0.6, 0.38],
  [0.8, 0.36],
  [0.95, 0.28],
  [1.04, 0.3],
  [1.2, 0.16],
  [1.45, 0.09],
  [1.56, 0.18],
  [1.64, 0.5],
  [1.84, 0.54],
  [2, 0.3],
];

/**
 * Корпус: [время, поворот таза, поворот груди, наклон таза, наклон груди, крен]. Повороты больше
 * нуля — влево, наклоны — вперёд, крен — вправо. Удар ведёт корпус: он складывается в пояснице и
 * подаёт плечо вперёд или назад, а рука лишь продолжает это движение.
 */
const TORSO = [
  [0.035, -30, -46, 0, 2, 0],
  [0.1, -30, -54, 0, -3, 0],
  [0.133, -12, -38, 2, 4, 0],
  [0.167, 14, 20, 10, 20, 0],
  [0.2, 40, 74, 22, 42, 0],
  [0.27, 48, 92, 28, 52, 0],
  [0.35, 49, 92, 28, 52, 0],
  [0.43, 47, 84, 26, 48, 0],
  [0.53, 40, 70, 22, 42, 0],
  [0.567, 16, 32, 18, 42, 0],
  [0.6, -24, -46, 16, 40, -3],
  [0.64, -44, -82, 14, 34, -8],
  [0.72, -46, -88, 14, 32, -10],
  [0.8, -42, -80, 13, 30, -9],
  [0.867, -30, -56, 11, 28, -5],
  [0.94, -20, -38, 10, 26, 0],
  [1, -10, -26, 10, 24, 0],
  [1.034, 10, 26, 6, 14, 0],
  [1.07, 34, 70, 2, 4, 0],
  [1.2, 40, 76, 0, 0, 0],
  [1.31, 28, 50, -2, -4, 0],
  [1.38, -6, -10, -3, -9, 0],
  [1.46, -16, -26, -3, -10, 0],
  [1.55, -14, -26, -2, -6, 0],
  [1.6, -6, -14, 8, 20, 0],
  [1.64, 0, -4, 20, 42, 0],
  [1.83, -1, -6, 20, 42, 0],
  [1.96, -14, -20, 10, 24, 0],
];

/**
 * Кисти: [время, вперёд, вверх, влево] от своего плеча в осях груди, метры. Они привязаны к
 * корпусу, а не к экрану: далеко назад и за голову руку уносит поворот груди, само плечо почти
 * не отводится.
 */
const SWORD_HAND = [
  [0.035, 0.08, -0.3, -0.5],
  [0.067, 0.02, 0.3, -0.38],
  [0.1, -0.05, 0.36, -0.36],
  [0.133, -0.04, 0.14, -0.3],
  [0.15, 0.42, 0.16, -0.06],
  [0.167, 0.74, -0.2, 0.06],
  [0.2, 0.66, -0.34, -0.2],
  [0.3, 0.62, -0.38, -0.15],
  [0.34, 0.49, -0.28, -0.11],
  [0.4, 0.57, -0.21, -0.04],
  [0.47, 0.62, -0.18, 0.07],
  [0.53, 0.62, -0.16, 0.16],
  [0.56, 0.68, -0.22, 0.06],
  [0.576, 0.68, -0.22, -0.16],
  [0.592, 0.58, -0.16, -0.4],
  [0.61, 0.42, 0, -0.6],
  [0.634, 0.24, 0.2, -0.69],
  [0.67, 0.12, 0.34, -0.68],
  [0.72, 0.08, 0.39, -0.66],
  [0.8, 0.12, 0.3, -0.66],
  [0.834, 0.2, 0, -0.62],
  [0.867, 0.34, -0.26, -0.52],
  [0.9, 0.42, -0.4, -0.48],
  [0.934, 0.5, -0.46, -0.4],
  [0.967, 0.62, -0.48, -0.18],
  [1, 0.68, -0.42, 0.08],
  [1.034, 0.78, 0.1, 0.14],
  [1.067, 0.49, 0.56, 0.02],
  [1.2, 0.39, 0.62, 0.07],
  [1.3, 0.35, 0.63, 0.24],
  [1.334, 0.32, 0.7, 0.35],
  [1.367, 0.19, 0.73, 0.33],
  [1.4, 0.17, 0.73, 0.45],
  [1.54, 0.12, 0.74, 0.46],
  [1.567, 0.1, 0.75, 0.4],
  [1.584, 0.58, 0.53, 0.14],
  [1.6, 0.8, 0.04, 0.2],
  [1.634, 0.78, -0.3, 0.2],
  [1.84, 0.78, -0.3, 0.2],
  [1.934, 0.68, -0.46, 0.2],
  [1.967, 0.56, -0.54, -0.01],
  [2, 0.42, -0.62, -0.16],
];
const FREE_HAND = [
  [0.035, 0.38, -0.24, -0.3],
  [0.1, 0.42, -0.22, -0.32],
  [0.133, 0.42, -0.24, -0.26],
  [0.167, 0.42, -0.32, 0.12],
  [0.185, 0.24, -0.28, 0.46],
  [0.21, -0.08, -0.08, 0.72],
  [0.27, -0.17, 0.02, 0.74],
  [0.34, -0.17, 0, 0.73],
  [0.4, -0.08, -0.2, 0.66],
  [0.46, 0.12, -0.42, 0.48],
  [0.53, 0.36, -0.36, 0.24],
  [0.567, 0.48, -0.32, 0.08],
  [0.6, 0.52, -0.18, -0.14],
  [0.634, 0.5, 0, -0.28],
  [0.7, 0.52, 0.05, -0.28],
  [0.8, 0.54, -0.08, -0.28],
  [0.867, 0.46, -0.28, -0.24],
  [0.94, 0.42, -0.4, -0.2],
  [1, 0.46, -0.42, -0.1],
  [1.034, 0.52, -0.3, 0.06],
  [1.07, 0.32, -0.14, 0.26],
  [1.2, 0.26, -0.1, 0.32],
  [1.3, 0.34, 0.06, 0.24],
  [1.334, 0.44, 0.32, 0.14],
  [1.367, 0.34, 0.56, 0.06],
  [1.88, 0.54, -0.36, 0],
  [1.94, 0.52, -0.22, 0.28],
  [2, 0.42, -0.46, 0.38],
];
/** Обе руки на рукояти, секунды. */
const TWO_HANDED = [1.4, 1.86];
/** За сколько вторая рука уходит с рукояти, секунды. */
const LET_GO = 0.12;
/** На сколько вторая рука ниже по рукояти. */
const SECOND_GRIP = 0.17;

/**
 * Клинок, как его видит камера из видео: вправо по экрану, вверх и к камере. Она стоит справа
 * спереди от героя.
 */
const CAMERA = (48 * Math.PI) / 180;
const BLADE = [
  [0.035, -0.05, 1, 0],
  [0.067, 0.25, 0.9, -0.35],
  [0.1, -0.25, 0.55, -0.8],
  [0.133, -0.85, 0.48, -0.2],
  [0.15, -0.35, 0.8, 0.5],
  [0.167, 0.2, 0.15, 0.97],
  [0.2, 0.65, -0.55, 0.5],
  [0.26, 0.74, -0.65, 0.15],
  [0.3, 0.92, -0.32, 0.2],
  [0.334, 0.98, 0, -0.15],
  [0.367, 0.8, 0.45, -0.4],
  [0.4, 0.55, 0.68, -0.5],
  [0.467, 0.4, 0.6, -0.7],
  [0.534, 0.55, 0.3, -0.78],
  [0.55, 0.85, 0.12, -0.45],
  [0.567, 0.95, 0, 0.3],
  [0.584, 0.4, -0.12, 0.9],
  [0.6, -0.3, -0.04, 0.95],
  [0.617, -0.66, 0.2, 0.72],
  [0.634, -0.74, 0.42, 0.52],
  [0.7, -0.7, 0.62, 0.36],
  [0.8, -0.68, 0.64, 0.36],
  [0.834, -0.6, 0.72, 0.34],
  [0.85, -0.5, 0.8, 0.32],
  [0.867, -0.35, 0.92, 0.2],
  [0.9, -0.45, 0.25, 0.86],
  [0.934, -0.94, -0.15, 0.3],
  [0.967, -0.97, -0.25, 0.05],
  [1, -0.88, -0.42, 0.25],
  [1.017, -0.2, -0.55, 0.8],
  [1.034, 0.72, -0.2, 0.66],
  [1.067, 0.85, 0.5, 0.1],
  [1.2, 0.8, 0.6, 0],
  [1.3, 0.55, 0.83, 0],
  [1.334, 0, 0.9, -0.35],
  [1.367, -0.8, 0.4, -0.4],
  [1.4, -0.65, 0, -0.75],
  [1.434, -0.1, -0.55, -0.83],
  [1.467, 0, -0.75, -0.66],
  [1.55, 0, -0.65, -0.76],
  [1.567, 0, 0.35, -0.93],
  [1.584, 0.2, 0.95, 0.2],
  [1.6, 0.5, 0.6, 0.62],
  [1.617, 0.6, -0.1, 0.78],
  [1.634, 0.6, -0.72, 0.36],
  [1.8, 0.62, -0.7, 0.36],
  [1.9, 0.82, -0.48, 0.3],
  [1.934, 0.72, -0.4, 0.55],
  [1.967, 0.3, -0.1, 0.94],
  [2, 0, 0.35, 0.93],
];

/**
 * Шаги по земле. `to` — место подушечки от точки старта героя, `lift` — на сколько стопа
 * поднимается; `yaw` — разворот наружу после шага.
 */
const FEET = {
  L_: [
    { from: 0.43, till: 0.57, to: 2, lift: 0.1, yaw: 8 },
    { from: 1.29, till: 1.6, to: 3.44, lift: 0.42, yaw: 6 },
  ],
  R_: [
    { from: 0.06, till: 0.17, to: 0.7, lift: 0.1, yaw: 42 },
    { from: 0.44, till: 0.6, to: 0.7, lift: 0, yaw: 66 },
    { from: 0.84, till: 0.97, to: 1.92, lift: 0.1, yaw: 45 },
    { from: 1.88, till: 2.06, to: 2.5, lift: 0.05, yaw: 58 },
  ],
};

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Насколько мелко просчитаны руки, замеров в секунду видео. */
const RATE = 60;
/** На сколько середина головы выше её кости, метры. */
const HEAD_MIDDLE = 0.18;
/** Поднятая рука поднимает и плечо, вынесенная вперёд или назад — уводит его туда же, градусы. */
const SHRUG = 20;
const PROTRACT = 22;
/** Голова: [время, поворот, наклон, крен] в мире, знаки те же. Она идёт за корпусом, чуть позже и
 * не до конца: взгляд ищет противника. */
const HEAD = [
  [0.035, -7, 2, 2],
  [0.1, -12, -4, 3],
  [0.133, -8, 0, 2],
  [0.175, 12, 16, -4],
  [0.22, 30, 28, -9],
  [0.3, 36, 26, -10],
  [0.43, 34, 22, -7],
  [0.53, 28, 18, -2],
  [0.58, 12, 22, 2],
  [0.615, -22, 21, 6],
  [0.665, -48, 18, 10],
  [0.74, -52, 14, 11],
  [0.8, -47, 13, 9],
  [0.867, -33, 13, 5],
  [0.94, -18, 14, 1],
  [1.01, -6, 14, 0],
  [1.045, 14, 8, -4],
  [1.1, 34, -3, -8],
  [1.2, 36, -7, -7],
  [1.31, 26, -12, -2],
  [1.38, 2, -16, 2],
  [1.46, -13, -14, 4],
  [1.56, -13, -8, 3],
  [1.61, -8, 12, 1],
  [1.66, 2, 30, -5],
  [1.83, -1, 26, -4],
  [1.96, -9, 12, 0],
];
/** Таз начинает поворот раньше груди, секунды: удар идёт снизу вверх. */
const HIPS_LEAD = 0.02;

/** Место, высота и разворот стопы в этот момент. */
const createFoot = ({ side, forward, out, yaw, kneeOut }) => {
  const steps = FEET[side];
  return (at) => {
    const state = { forward, lift: 0, yaw };
    for (const step of steps) {
      if (at <= step.from) break;
      const t = smooth(clamp01((at - step.from) / (step.till - step.from)));
      state.forward += (step.to - state.forward) * t;
      state.yaw += (step.yaw - state.yaw) * t;
      state.lift = step.lift * Math.sin(Math.PI * t);
    }
    return { ...state, out, kneeOut: kneeOut + (state.yaw - yaw) * 0.8 };
  };
};

/** Кривые по столбцам таблицы; на концах связки — значения стойки. */
const track = (rows, guard) =>
  guard.map((value, i) =>
    openCurve([[0, value], ...rows.map((row) => [row[0], row[i + 1]]), [END, value]]),
  );

const DEGREES = Math.PI / 180;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const ARMS = [
  { side: 'L_', outward: 1 },
  { side: 'R_', outward: -1 },
];
/** Руки просчитываются один раз на всю связку, а клипов в ней несколько. */
const solved = new WeakMap();

const createScene = (nodes, fixes, { size, stance, grip, body }) => {
  const find = (name) => nodes.find((node) => node.getName() === name);
  const rig = createBodyRig(nodes, size, stance);
  const readVolume = createBodyVolume(body, nodes, stance);
  const head = find('Head');
  const headCenter = worldPosition(head)
    .add(new Vector3(0, HEAD_MIDDLE / size, 0))
    .applyMatrix4(worldMatrix(head).invert());
  const place = (node) => ({ position: worldPosition(node), rotation: worldRotation(node) });
  const arms = ARMS.map(({ side, outward }) => {
    const names = ['Clavicle', 'Upperarm', 'Forearm', 'Hand'];
    const [clavicle, upper, lower, hand] = names.map((name) => find(side + name));
    const rest = { clavicle, upper, lower, hand };
    const places = Object.fromEntries(Object.entries(rest).map(([k, node]) => [k, place(node)]));
    return {
      outward,
      local: clavicle.getRotation(),
      ...rest,
      restBody: places.clavicle.rotation.clone().invert(),
      arm: createArm(places, hand === grip.bone ? grip : undefined),
    };
  });
  const [left, right] = arms;
  const bladeInHand = grip.blade.clone().applyQuaternion(worldRotation(right.hand).invert());

  // Камера видео: вправо по экрану, вверх, к камере — в осях исходника.
  const across = new Vector3(Math.sin(CAMERA), 0, -Math.cos(CAMERA));
  const towards = new Vector3(Math.cos(CAMERA), 0, Math.sin(CAMERA));
  const toWorld = ([x, y, z]) =>
    new Vector3(0, y, 0).addScaledVector(across, x).addScaledVector(towards, z);
  const toScreen = (vector) => [vector.dot(across), vector.y, vector.dot(towards)];
  /** Вперёд, вверх и влево относительно груди — и обратно. */
  const toChest = (vector, chest) => {
    const { x, y, z } = vector.clone().applyQuaternion(chest.clone().invert());
    return [x, y, -z];
  };
  const fromChest = ([x, y, z], chest) => new Vector3(x, y, -z).applyQuaternion(chest);
  const readBlade = () => bladeInHand.clone().applyQuaternion(worldRotation(right.hand));
  /** Как ключица повёрнута от исходной позы и где она. */
  const readShoulder = ({ clavicle, restBody }) => ({
    body: worldRotation(clavicle).multiply(restBody),
    clavicle: worldPosition(clavicle),
  });

  // Стойка — начало и конец связки: её руки и клинок снимаем с самой позы.
  createGuard(nodes, fixes, { size, stance, grip })(0);
  const [hipsAngle, chestAngle, chestLean] = [GUARD.hipsTwist, GUARD.chestTwist, GUARD.chestLean];
  const guardChest = yawTurn(chestAngle).multiply(pitchTurn(-chestLean));
  const reach = ({ upper, hand }) =>
    toChest(worldPosition(hand).sub(worldPosition(upper)).multiplyScalar(size), guardChest);
  const guard = {
    sword: reach(right),
    free: reach(left),
    blade: toScreen(readBlade()),
    angles: arms.map((entry) => {
      const bones = [entry.upper, entry.lower, ...(entry === right ? [entry.hand] : [])];
      return entry.arm.fit(bones.map(worldRotation), readShoulder(entry).body);
    }),
  };

  const torso = track(TORSO, [hipsAngle, chestAngle, 0, chestLean, 0]);
  const [hipsTwist, chestTwist, hipsLean, lean, roll] = torso;
  const [drop] = track(HIPS_DROP, [GUARD.hipsDrop]);
  const [headTurn, headLean, headRoll] = track(HEAD, [0, 0, 0]);
  left.path = track(FREE_HAND, guard.free);
  right.path = track(SWORD_HAND, guard.sword);
  const bladePath = track(BLADE, guard.blade);
  const feet = LEGS.map((leg) => ({ side: leg.side, at: createFoot(leg) }));
  const readTrack = (curves, at) => curves.map((curve) => curve(at));
  /** Насколько плечо ушло вперёд за рукой, доля полного хода; назад — меньше нуля. */
  const protraction = ([forward, up, left]) =>
    forward / Math.max(0.3, Math.hypot(forward, up, left));

  /** Ставит корпус, ноги и ключицы. Возвращает поворот груди и куда тянутся кисти. */
  const poseBody = (at) => {
    const travelled = TRAVEL(at);
    const hipsAt = at + HIPS_LEAD * Math.min(1, at / 0.1, (END - at) / 0.1);
    const chest = yawTurn(chestTwist(at))
      .multiply(pitchTurn(-lean(at)))
      .multiply(rollTurn(roll(at)));
    rig.poseTorso({
      forward: HIPS_PATH(at) - travelled,
      up: -drop(at),
      hipsTurn: yawTurn(hipsTwist(hipsAt)).multiply(pitchTurn(-hipsLean(hipsAt))),
      chestTurn: chest,
      headTurn: yawTurn(headTurn(at))
        .multiply(pitchTurn(-headLean(at)))
        .multiply(rollTurn(headRoll(at))),
    });
    for (const { side, at: footAt } of feet) {
      const { forward, lift, ...foot } = footAt(at);
      rig.poseLeg(side, {
        ...foot,
        forward: forward - travelled,
        height: rig.ballHeight(side) + lift,
        pitch: -lift * 40,
        toePitch: 0,
      });
    }
    const [facing, upwards] = [FORWARD, UP].map((axis) => axis.clone().applyQuaternion(chest));
    for (const entry of arms) entry.clavicle.setRotation(entry.local);
    const targets = arms.map((entry) => {
      const { clavicle, upper, outward, path } = entry;
      const aim = readTrack(path, at);
      const target = worldPosition(upper).addScaledVector(fromChest(aim, chest), 1 / size);
      entry.guardProtraction ??= protraction(aim);
      const lift = SHRUG * smooth(clamp01((aim[1] + 0.05) / 0.6));
      const forward = PROTRACT * (protraction(aim) - entry.guardProtraction);
      const turn = new Quaternion()
        .setFromAxisAngle(facing, outward * lift * DEGREES)
        .multiply(new Quaternion().setFromAxisAngle(upwards, -outward * forward * DEGREES));
      setWorldRotation(clavicle, turn.multiply(worldRotation(clavicle)));
      return target;
    });
    return { chest, targets };
  };

  const count = Math.round(END * RATE);
  const moments = Array.from({ length: count + 1 }, (_, i) => (END * i) / count);
  const frames = moments.map((at) => {
    const { chest, targets } = poseBody(at);
    const obstacles = {
      chest,
      volume: readVolume(),
      avoid: headCenter.clone().applyMatrix4(worldMatrix(head)),
    };
    return {
      left: { ...readShoulder(left), ...obstacles, target: targets[0] },
      right: {
        ...readShoulder(right),
        ...obstacles,
        target: targets[1],
        blade: toWorld(readTrack(bladePath, at)).normalize(),
      },
    };
  });
  const solve = (entry, angles, list) => entry.arm.solve(list, angles, angles, size);
  const rightFrames = frames.map((frame) => frame.right);
  const rightPath = solve(right, guard.angles[1], rightFrames);

  // Вторая рука держится за рукоять там, где та на самом деле оказалась.
  const [grab, release] = TWO_HANDED;
  const leftFrames = frames.map(({ left: frame, right: other }, i) => {
    const at = moments[i];
    const held =
      at < release
        ? smooth(clamp01((at - grab + 0.1) / 0.1))
        : 1 - smooth(clamp01((at - release) / LET_GO));
    const rotations = right.arm.toBones(rightPath[i], other.body);
    const blade = bladeInHand.clone().applyQuaternion(rotations[2]);
    const wrist = right.arm.locate(rightPath[i], other);
    const second = wrist.addScaledVector(blade, -SECOND_GRIP / size);
    return { ...frame, target: frame.target.clone().lerp(second, held) };
  });
  const leftPath = solve(left, guard.angles[0], leftFrames);

  return { poseBody, arms, paths: [leftPath, rightPath], readShoulder, count };
};

/**
 * Создавать, пока скелет стоит в исходной позе.
 *
 * @param grip оси меча в кулаке, см. createGrip в weapon.mjs
 * @param from, to границы взмаха, секунды видео
 */
export const createAttack = (nodes, fixes, { from, to, ...options }) => {
  if (!solved.has(nodes)) solved.set(nodes, createScene(nodes, fixes, options));
  const { poseBody, arms, paths, readShoulder, count } = solved.get(nodes);
  return (cycle) => {
    const at = from + (to - from) * cycle;
    poseBody(at);
    const sample = Math.min(count - 1e-9, (at / END) * count);
    const i = Math.floor(sample);
    arms.forEach((entry, k) => {
      const [before, after] = [paths[k][i], paths[k][i + 1]];
      const angles = before.map((value, j) => value + (after[j] - value) * (sample - i));
      const rotations = entry.arm.toBones(angles, readShoulder(entry).body);
      [entry.upper, entry.lower, entry.hand]
        .slice(0, rotations.length)
        .forEach((bone, j) => setWorldRotation(bone, rotations[j]));
    });
  };
};
