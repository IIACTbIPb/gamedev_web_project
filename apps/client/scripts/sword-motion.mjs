import { Quaternion, Vector3 } from 'three';
import { createArm } from './arm-solver.mjs';
import { createBodyRig, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';
import { createBodyVolume } from './body-volume.mjs';
import { openCurve } from './curves.mjs';
import { GUARD, LEGS, createGuard } from './guard.mjs';
import { setWorldRotation, worldMatrix, worldPosition, worldRotation } from './skeleton.mjs';

/**
 * Камера, которой видны направления клинка: вправо по экрану, вверх и к камере. Она стоит справа
 * спереди от героя, как в видео, с которого снята связка.
 */
const CAMERA = (48 * Math.PI) / 180;
/** За сколько вторая рука уходит с рукояти, секунды. */
const LET_GO = 0.12;
/** На сколько вторая рука ниже по рукояти. */
const SECOND_GRIP = 0.17;

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Насколько мелко просчитаны руки, замеров в секунду видео. */
const RATE = 60;
/** На сколько середина головы выше её кости, метры. */
const HEAD_MIDDLE = 0.18;
/** Поднятая рука поднимает и плечо, вынесенная вперёд или назад — уводит его туда же, градусы. */
const SHRUG = 20;
const PROTRACT = 22;
/** Таз начинает поворот раньше груди, секунды: удар идёт снизу вверх. */
const HIPS_LEAD = 0.02;

/** Место, высота и разворот стопы в этот момент. */
const createFoot = ({ forward, out, yaw, kneeOut }, steps) => {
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

const DEGREES = Math.PI / 180;
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const ARMS = [
  { side: 'L_', outward: 1 },
  { side: 'R_', outward: -1 },
];
const createScene = (motion, nodes, fixes, { size, stance, grip, body }) => {
  const { end } = motion;
  /** Кривые по столбцам таблицы; на концах движения — значения стойки. */
  const track = (rows, guard) =>
    guard.map((value, i) =>
      openCurve([[0, value], ...rows.map((row) => [row[0], row[i + 1]]), [end, value]]),
    );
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

  const torso = track(motion.torso, [hipsAngle, chestAngle, 0, chestLean, 0]);
  const [hipsTwist, chestTwist, hipsLean, lean, roll] = torso;
  const [drop] = track(motion.hipsDrop, [GUARD.hipsDrop]);
  const [headTurn, headLean, headRoll] = track(motion.head, [0, 0, 0]);
  left.path = track(motion.freeHand, guard.free);
  right.path = track(motion.swordHand, guard.sword);
  const bladePath = track(motion.blade, guard.blade);
  const feet = LEGS.map((leg) => ({ side: leg.side, at: createFoot(leg, motion.feet[leg.side]) }));
  const readTrack = (curves, at) => curves.map((curve) => curve(at));
  /** Насколько плечо ушло вперёд за рукой, доля полного хода; назад — меньше нуля. */
  const protraction = ([forward, up, left]) =>
    forward / Math.max(0.3, Math.hypot(forward, up, left));

  /** Ставит корпус, ноги и ключицы. Возвращает поворот груди и куда тянутся кисти. */
  const poseBody = (at) => {
    const travelled = motion.travel(at);
    const hipsAt = at + HIPS_LEAD * Math.min(1, at / 0.1, (end - at) / 0.1);
    const chest = yawTurn(chestTwist(at))
      .multiply(pitchTurn(-lean(at)))
      .multiply(rollTurn(roll(at)));
    rig.poseTorso({
      forward: motion.hipsPath(at) - travelled,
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

  const count = Math.round(end * RATE);
  const moments = Array.from({ length: count + 1 }, (_, i) => (end * i) / count);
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
  const [grab, release] = motion.twoHanded ?? [];
  const leftFrames = frames.map(({ left: frame, right: other }, i) => {
    if (grab === undefined) return frame;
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

  return { poseBody, arms, paths: [leftPath, rightPath], readShoulder, count, hips: find('Hip') };
};

/**
 * Движение с мечом по таблицам поз. Начинается и заканчивается стойкой, см. guard.mjs; всё
 * время герой едет вперёд с постоянной скоростью: сдвиг делает игра, а здесь стопы уезжают назад
 * ровно на столько же и поэтому стоят на земле.
 *
 * Строка любой таблицы начинается со времени в секундах.
 *
 * @param motion.end       длительность
 * @param motion.travel    сколько метров герой проехал к этому времени
 * @param motion.hipsPath  сколько метров по земле прошёл таз
 * @param motion.hipsDrop  насколько таз ниже исходного, метры
 * @param motion.torso     поворот таза, поворот груди, наклон таза, наклон груди, крен. Градусы:
 *   повороты больше нуля — влево, наклоны — вперёд, крен — вправо
 * @param motion.head      поворот, наклон и крен головы в мире, знаки те же
 * @param motion.swordHand, freeHand кисть от своего плеча в осях груди: вперёд, вверх, влево, метры
 * @param motion.blade     куда смотрит клинок в осях камеры, см. CAMERA
 * @param motion.feet      шаги, см. createFoot
 * @param motion.spin      оборот всего тела вокруг таза к этому времени, градусы, больше нуля —
 *   влево. Поза в таблицах — как если бы герой не крутился. Пока он крутится, стопы должны быть
 *   в воздухе: иначе поедут по земле
 * @param motion.twoHanded когда вторая рука держит рукоять: [с, по]
 *
 * Возвращает создателя клипов для BUILT в prepare-character.mjs; `from` и `to` вырезают из
 * движения часть. Создавать клип, пока скелет стоит в исходной позе.
 */
export const createSwordMotion = (motion) => {
  /** Руки просчитываются один раз на всё движение, а клипов в нём бывает несколько. */
  const solved = new WeakMap();
  return (nodes, fixes, { from = 0, to = motion.end, ...options }) => {
    if (!solved.has(nodes)) solved.set(nodes, createScene(motion, nodes, fixes, options));
    const { poseBody, arms, paths, readShoulder, count, hips } = solved.get(nodes);
    return (cycle) => {
      const at = from + (to - from) * cycle;
      poseBody(at);
      const sample = Math.min(count - 1e-9, (at / motion.end) * count);
      const i = Math.floor(sample);
      arms.forEach((entry, k) => {
        const [before, after] = [paths[k][i], paths[k][i + 1]];
        const angles = before.map((value, j) => value + (after[j] - value) * (sample - i));
        const rotations = entry.arm.toBones(angles, readShoulder(entry).body);
        [entry.upper, entry.lower, entry.hand]
          .slice(0, rotations.length)
          .forEach((bone, j) => setWorldRotation(bone, rotations[j]));
      });
      // Таз — корень всего тела: поворот кости поворачивает героя целиком.
      const turned = motion.spin?.(at);
      if (turned) setWorldRotation(hips, yawTurn(turned).multiply(worldRotation(hips)));
    };
  };
};
