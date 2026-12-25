import { createBodyRig, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';

/**
 * Стойка с оружием: левая нога вынесена вперёд и смотрит на противника, правая сзади и
 * развёрнута в сторону, колени согнуты, корпус вполоборота вправо. Рука с мечом отведена от
 * тела, клинок поднят. Так меч виден игроку и спереди, и со спины. Снята с картинок Metin2.
 *
 * Метры готового персонажа и градусы, см. body-rig.mjs. Отсюда же начинается и сюда
 * возвращается атака, см. attack.mjs.
 */
export const GUARD = {
  hipsDrop: 0.2,
  hipsForward: 0,
  /** Больше нуля — влево. */
  hipsTwist: -24,
  chestTwist: -28,
  /** Больше нуля — вперёд. */
  chestLean: 5,
  chestRoll: 0,
  /** Углы рук, см. poseArms. */
  swordArm: { pitch: 2, out: 34, bend: 34, lowerOut: 36 },
  freeArm: { pitch: 2, out: 28, bend: 34, lowerOut: 20 },
  /** Запястье поднимает клинок вверх и наружу. */
  wrist: { raise: -3, turn: 41 },
};
/** Стопы: `forward` и `out` — от таза до подушечки, `yaw` и `kneeOut` — разворот наружу. */
export const LEGS = [
  { side: 'L_', forward: 0.64, out: 0.3, yaw: 6, kneeOut: 12 },
  { side: 'R_', forward: -0.3, out: 0.38, yaw: 58, kneeOut: 48 },
];

/**
 * Покачивание, чтобы герой не застывал: за цикл он дважды пружинит в коленях и один раз
 * переносит вес с ноги на ногу, поворачивая корпус. Стопы стоят на месте. Размах в каждую
 * сторону от стойки.
 */
const SWAY = {
  knees: 0.035,
  forward: 0.03,
  side: 0.025,
  hipsTwist: 3,
  chestTwist: 6,
  chestLean: 1.5,
  headTurn: 7,
  headNod: 2,
  arms: 2.5,
};
/** На какую долю цикла голова и руки отстают от корпуса: так движение идёт волной. */
const LAG = { head: 0.07, arms: 0.05 };

/** Ставит ноги в стойку. Вызывать после `poseTorso`. */
const plantFeet = (rig) => {
  for (const { side, ...leg } of LEGS) rig.poseLeg(side, { ...leg, height: rig.ballHeight(side) });
};

/** Углы левой и правой руки вместе, как их ждёт `poseArms` с шагом 1. */
const pairArms = (left, right) =>
  Object.fromEntries(Object.keys(left).map((angle) => [angle, [left[angle], right[angle]]]));

/** Создавать, пока скелет стоит в исходной позе. */
export const createGuard = (nodes, fixes, { size, stance, grip }) => {
  const rig = createBodyRig(nodes, size, stance);
  const wrist = grip.bendWrist(GUARD.wrist);
  return (cycle) => {
    /** Волна от −1 до 1, `times` раз за цикл. */
    const wave = (times, lag = 0) => Math.sin(2 * Math.PI * times * (cycle - lag));
    const turn = wave(1);
    const spring = wave(2);
    rig.poseTorso({
      forward: GUARD.hipsForward + SWAY.forward * turn,
      up: -GUARD.hipsDrop + SWAY.knees * spring,
      left: SWAY.side * turn,
      hipsTurn: yawTurn(GUARD.hipsTwist + SWAY.hipsTwist * turn),
      chestTurn: yawTurn(GUARD.chestTwist + SWAY.chestTwist * turn)
        .multiply(pitchTurn(SWAY.chestLean * spring - GUARD.chestLean))
        .multiply(rollTurn(GUARD.chestRoll)),
      headTurn: yawTurn(SWAY.headTurn * wave(1, LAG.head)).multiply(
        pitchTurn(SWAY.headNod * wave(2, LAG.head)),
      ),
    });
    plantFeet(rig);
    const lift = SWAY.arms * wave(2, LAG.arms);
    const sway = (arm) => ({ ...arm, out: arm.out + lift, bend: arm.bend + lift });
    fixes.poseArms(pairArms(sway(GUARD.freeArm), sway(GUARD.swordArm)), 1);
    grip.bone.setRotation(wrist);
  };
};
