import { createBodyRig, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';

/**
 * Бег, построенный с нуля по покадровому разбору видео Metin2 спереди, сзади и сбоку (16
 * кадров на цикл, 30 к/с): корпус наклонён и скручивается за руками, руки ходят размашисто,
 * ноги — строго вперёд-назад под тазом, толчковая нога вытягивается далеко назад.
 *
 * Фаза ноги 0 — касание земли. Метры готового персонажа и градусы, см. body-rig.mjs;
 * наклон стопы больше нуля — носок вверх.
 */
const CONTACT = 0.28; // доля цикла, пока стопа на земле
const LANDING = 0.44; // на сколько впереди таза она касается земли
const FOOT_GAP = 0.145; // от середины тела до стопы
/** Колени чуть наружу, чтобы широкие штаны не входили друг в друга. */
const KNEE_OUT = 4;

const FOOT_PITCH = [
  [0, 10],
  [0.07, 0],
  [0.14, 0],
  [0.21, -14],
  [0.28, -48],
  [0.36, -86],
  [0.42, -110],
  [0.48, -126],
  [0.54, -130],
  [0.6, -120],
  [0.66, -92],
  [0.72, -66],
  [0.78, -44],
  [0.845, -10],
  [0.91, 12],
  [0.965, 16],
];
/** Пока стопа перекатывается, носок остаётся на земле. */
const TOE_PITCH = FOOT_PITCH.map(([phase, pitch]) => {
  if (phase > 0.14 && phase < 0.28) return [phase, 0];
  if (phase === 0.28) return [phase, -10];
  return [phase, pitch];
});
/** Щиколотка в переносе: [фаза, вперёд от таза, высота]. */
const SWING = [
  [0.36, -0.84, 0.58],
  [0.42, -0.93, 0.76],
  [0.48, -0.87, 0.93],
  [0.54, -0.69, 0.99],
  [0.6, -0.54, 0.91],
  [0.66, -0.35, 0.75],
  [0.72, -0.08, 0.62],
  [0.78, 0.22, 0.53],
  [0.845, 0.48, 0.5],
  [0.91, 0.55, 0.43],
  [0.965, 0.37, 0.31],
];

/** Таз ниже исходного и подпрыгивает дважды за цикл: ниже всего в середине опоры. */
const HIPS_DROP = 0.1;
const HIPS_BOB = 0.1;
const LOWEST_AT = 0.12;
/**
 * Корпус наклонён туда, куда повёрнута грудь: плечо передней руки уходит вперёд и вниз, а
 * голова покачивается к ноге, на которую персонаж приземляется. Таз идёт за ногой, грудь —
 * навстречу.
 */
const HIPS_LEAN = 12;
const CHEST_LEAN = 24;
const HIPS_TWIST = 7;
const CHEST_TWIST = 20;
/** Крен: плечо передней руки ниже. */
const CHEST_ROLL = 4;
/** Тело переносит вес к ноге, которая сейчас приземлится. */
const HIPS_SWAY = 0.04;
/** Фаза, когда нога дальше всего впереди: тогда же впереди противоположная рука. */
const REACH_AT = 0.9;
const ARMS = { pitch: [-56, 44], out: [30, 20], bend: [56, 42], lowerOut: [16, -8] };

const wave = (phase) => Math.cos(2 * Math.PI * phase);

/** Гладкая замкнутая кривая через ключи [фаза, значение]. */
const loopCurve = (keys) => {
  const count = keys.length;
  const key = (i) => {
    const turn = Math.floor(i / count);
    const [phase, value] = keys[i - turn * count];
    return [phase + turn, value];
  };
  const slope = (i) => {
    const [[p0, v0], [p1, v1], [p2, v2]] = [key(i - 1), key(i), key(i + 1)];
    const [before, after] = [(v1 - v0) / (p1 - p0), (v2 - v1) / (p2 - p1)];
    return (before * (p2 - p1) + after * (p1 - p0)) / (p2 - p0);
  };
  return (at) => {
    const phase = at - Math.floor(at);
    let i = count - 1;
    while (i > 0 && keys[i][0] > phase) i--;
    const [[p0, v0], [p1, v1]] = [key(i), key(i + 1)];
    const span = p1 - p0;
    const t = (phase - p0) / span;
    return (
      v0 * (1 + 2 * t) * (1 - t) ** 2 +
      slope(i) * span * t * (1 - t) ** 2 +
      v1 * t * t * (3 - 2 * t) +
      slope(i + 1) * span * t * t * (t - 1)
    );
  };
};

/**
 * Создавать, пока скелет стоит в исходной позе.
 *
 * @param size  метров в единице исходника
 * @param stance развороты исходной позы, см. stance.mjs
 * @param speed скорость бега, м/с: с ней опорная стопа не скользит
 */
export const createRunCycle = (nodes, fixes, { size, stance, speed, duration }) => {
  const rig = createBodyRig(nodes, size, stance);
  const pitch = loopCurve(FOOT_PITCH);
  const toePitch = loopCurve(TOE_PITCH);

  // Всю траекторию ведём за подушечку стопы: она и стоит на земле.
  const createPath = (side) => {
    const travel = speed * duration * CONTACT;
    const ground = rig.ballHeight(side);
    const stance = [0, 0.25, 0.5, 0.75, 1].map((part) => [
      part * CONTACT,
      LANDING - travel * part,
      ground + (part === 0 ? 0.03 : 0),
    ]);
    const swing = SWING.map(([phase, forward, height]) => {
      const [x, y] = rig.ankleOffset(side, pitch(phase));
      return [phase, forward - x, height - y];
    });
    const path = [...stance, ...swing];
    return {
      forward: loopCurve(path.map(([phase, forward]) => [phase, forward])),
      height: loopCurve(path.map(([phase, , height]) => [phase, height])),
    };
  };
  const legs = [
    { side: 'L_', phaseOffset: 0, path: createPath('L_') },
    { side: 'R_', phaseOffset: 0.5, path: createPath('R_') },
  ];

  /** `cycle` — доля цикла от 0 до 1; 0 — касание левой ногой. */
  return (cycle) => {
    // 1 — впереди левая нога и правая рука: таз повёрнут вправо, грудь влево. −1 — наоборот.
    const step = wave(cycle - REACH_AT);
    rig.poseTorso({
      up: -HIPS_DROP - HIPS_BOB * wave(2 * (cycle - LOWEST_AT)),
      left: HIPS_SWAY * step,
      hipsTurn: yawTurn(-HIPS_TWIST * step).multiply(pitchTurn(-HIPS_LEAN)),
      chestTurn: yawTurn(CHEST_TWIST * step)
        .multiply(pitchTurn(-CHEST_LEAN))
        .multiply(rollTurn(CHEST_ROLL * step)),
      headTurn: pitchTurn(0),
    });
    for (const { side, phaseOffset, path } of legs) {
      const phase = cycle + phaseOffset;
      rig.poseLeg(side, {
        forward: path.forward(phase),
        height: path.height(phase),
        out: FOOT_GAP,
        pitch: pitch(phase),
        toePitch: toePitch(phase),
        kneeOut: KNEE_OUT,
      });
    }
    fixes.poseArms(ARMS, step);
  };
};
