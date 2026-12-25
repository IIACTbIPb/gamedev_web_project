import { createBodyRig, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';
import { openCurve } from './curves.mjs';
import { GUARD, pairArms, plantFeet } from './guard.mjs';

/**
 * Удар мечом с одной руки: замах над правым плечом и рубка наискось, влево вниз. Стопы стоят
 * на месте, силу даёт корпус: он закручивается за рукой и подаётся вперёд.
 *
 * Начало и конец — стойка с оружием, поэтому удар входит в неё и выходит без рывка. Доли
 * длительности, градусы и метры готового персонажа.
 */
const START = 0;
const RAISED = 0.2; // меч над плечом
const CONTACT = 0.4; // клинок проходит перед героем: к этому моменту сервер считает удар
const THROUGH = 0.54; // меч ушёл влево вниз
const HELD = 0.68;
const END = 1;

/** Кривая через ключи удара; начинается и кончается углом стойки. */
const keys = (guard, ...values) =>
  openCurve(
    [START, RAISED, CONTACT, THROUGH, HELD, END].map((at, i) => [at, [guard, ...values, guard][i]]),
  );

/** Больше нуля — грудь повёрнута влево. */
const CHEST_TWIST = keys(GUARD.chestTwist, -42, 14, 44, 46);
const HIPS_TWIST = keys(GUARD.hipsTwist, -28, 4, 14, 14);
/** Больше нуля — наклон вперёд. */
const CHEST_LEAN = keys(GUARD.chestLean, -6, 14, 24, 22);
const CHEST_ROLL = keys(GUARD.chestRoll, -6, 4, 8, 8);
const HIPS_FORWARD = keys(GUARD.hipsForward, -0.05, 0.12, 0.16, 0.14);
const HIPS_DROP = keys(GUARD.hipsDrop, 0.2, 0.24, 0.27, 0.26);

/** Углы рук, см. poseArms: крайние — как в стойке. */
const SWORD_ARM = {
  pitch: keys(GUARD.swordArm.pitch, 118, 82, 34, 26),
  out: keys(GUARD.swordArm.out, 48, 8, -26, -26),
  bend: keys(GUARD.swordArm.bend, 62, 14, 10, 14),
  lowerOut: keys(GUARD.swordArm.lowerOut, 20, 0, -34, -34),
};
/** Свободная рука уходит навстречу. */
const FREE_ARM = {
  pitch: keys(GUARD.freeArm.pitch, 34, 0, -34, -32),
  out: keys(GUARD.freeArm.out, 24, 28, 32, 32),
  bend: keys(GUARD.freeArm.bend, 62, 58, 50, 50),
  lowerOut: keys(GUARD.freeArm.lowerOut, 4, 10, 16, 16),
};

/** Создавать, пока скелет стоит в исходной позе. */
export const createSlash = (nodes, fixes, { size, stance }) => {
  const rig = createBodyRig(nodes, size, stance);
  const sample = (arm, moment) =>
    Object.fromEntries(Object.entries(arm).map(([angle, curve]) => [angle, curve(moment)]));

  return (at) => {
    rig.poseTorso({
      forward: HIPS_FORWARD(at),
      up: -HIPS_DROP(at),
      hipsTurn: yawTurn(HIPS_TWIST(at)),
      chestTurn: yawTurn(CHEST_TWIST(at))
        .multiply(pitchTurn(-CHEST_LEAN(at)))
        .multiply(rollTurn(CHEST_ROLL(at))),
      // Взгляд остаётся на противнике.
      headTurn: pitchTurn(0),
    });
    plantFeet(rig);
    fixes.poseArms(pairArms(sample(FREE_ARM, at), sample(SWORD_ARM, at)), 1);
  };
};
