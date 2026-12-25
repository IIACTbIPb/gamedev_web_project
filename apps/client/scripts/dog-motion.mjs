import { loopCurve, openCurve } from './curves.mjs';

/**
 * Движения собаки. Лапа задана точкой на земле, остальное считает `createPoser` из dog.mjs,
 * поэтому на ходу стопа едет назад ровно со скоростью зверя и не скользит.
 *
 * Поворот сустава — [наклон вперёд, влево, крен], радианы. Сначала корпус, потом голова.
 */
const { sin, cos, PI, max } = Math;
const TAU = PI * 2;

/** Скорости из правил, м/с: `moveSpeed` дикого пса и доля от неё, с которой мобы бродят. */
const RUN_SPEED = 5;
const WALK_SPEED = 1.5;

/** Где лапы стоят, когда собака просто стоит: вперёд от середины тела, в длинах тела. */
const STAND = { frontL: 0.14, frontR: 0.11, hindL: -0.21, hindR: -0.25 };
const STAND_HOCK = 0.32;

const fraction = (value) => value - Math.floor(value);
const keys = (...pairs) => openCurve(pairs);

/**
 * Лапа на ходу. `phase` — доля круга от касания земли, `duty` — сколько из неё лапа стоит,
 * `reach` — половина пути по земле, `middle` — его середина.
 */
const stepPaw = (phase, { duty, reach, middle, lift, isFront }) => {
  if (phase < duty) {
    const passed = phase / duty;
    const roll = max(0, passed - 0.6) / 0.4;
    return {
      forward: middle + reach * (1 - 2 * passed),
      pitch: 0.55 * roll ** 2,
      hock: 0.5 - 0.5 * passed,
    };
  }
  const passed = (phase - duty) / (1 - duty);
  // Скорость на концах та же, что у земли: лапа отрывается и ставится без рывка.
  const slope = ((-2 * reach) / duty) * (1 - duty);
  const [a, b] = [passed ** 2, passed ** 3];
  return {
    forward:
      middle +
      -reach * (2 * b - 3 * a + 1) +
      reach * (3 * a - 2 * b) +
      slope * (b - 2 * a + passed) +
      slope * (b - a),
    up: lift * sin(PI * passed ** 0.85) ** 1.3,
    pitch: isFront
      ? 0.55 * (1 - passed) ** 2 + 1.25 * sin(PI * passed ** 0.7) ** 2 * (1 - passed * 0.4)
      : 0.55 * (1 - passed) ** 2 + 0.8 * sin(PI * passed ** 0.7) ** 2 * (1 - passed * 0.4),
    hock: 0.5 * passed + 0.75 * sin(PI * passed) ** 1.5,
  };
};

const walkPaws = (t, touchdowns, settings) => {
  const paws = {};
  const hock = {};
  for (const [limb, touchdown] of Object.entries(touchdowns)) {
    const isFront = limb.startsWith('front');
    const middle = isFront ? settings.front : settings.hind;
    const state = stepPaw(fraction(t - touchdown), { ...settings, middle, isFront });
    paws[limb] = state;
    hock[limb] = state.hock;
  }
  return { paws, hock };
};

const standPaws = (shift = {}) => ({
  paws: Object.fromEntries(
    Object.entries(STAND).map(([limb, forward]) => {
      const { forward: extra = 0, ...rest } = shift[limb] ?? {};
      return [limb, { forward: forward + extra, ...rest }];
    }),
  ),
  hock: { hindL: STAND_HOCK, hindR: STAND_HOCK },
});

const idle = (t) => {
  const breath = sin(t * TAU * 2);
  const look = loopCurve([
    [0, 0],
    [0.2, 0.32],
    [0.42, 0.3],
    [0.58, -0.18],
    [0.8, -0.22],
  ])(t);
  return {
    ...standPaws(),
    move: [0, 0.008 + breath * 0.002, 0],
    turns: {
      hips: [0, 0, sin(t * TAU) * 0.02],
      chest: [breath * 0.012, 0, 0],
      neck: [0.04 + breath * 0.02, look * 0.45, 0],
      head: [-0.02, look * 0.6, look * 0.25],
      tail: [0.12, sin(t * TAU * 4) * 0.16, 0],
      tailTip: [0, sin(t * TAU * 4 - 0.7) * 0.22, 0],
    },
  };
};

const createWalk = (speed) => {
  const [seconds, duty] = [0.86, 0.62];
  const settings = {
    duty,
    reach: (speed * seconds * duty) / 2,
    front: 0.13,
    hind: -0.23,
    lift: 0.045,
  };
  return {
    seconds,
    at: (t) => {
      const wave = sin(t * TAU);
      const nod = sin(t * TAU * 2 + 0.6);
      return {
        ...walkPaws(t, { hindL: 0, frontL: 0.25, hindR: 0.5, frontR: 0.75 }, settings),
        move: [wave * 0.006, 0.006 + cos(t * TAU * 2) * 0.004, 0],
        turns: {
          hips: [0, wave * 0.05, wave * 0.05],
          spine: [0, -wave * 0.05, -wave * 0.03],
          chest: [0, -wave * 0.05, cos(t * TAU) * 0.05],
          neck: [0.16 + nod * 0.03, wave * 0.05, -cos(t * TAU) * 0.03],
          head: [-0.12 - nod * 0.03, 0, 0],
          tail: [0.1, wave * 0.14, 0],
          tailTip: [0, sin(t * TAU - 0.7) * 0.2, 0],
        },
      };
    },
  };
};

/** Галоп: задние, полёт в растяжке, передние, полёт в сборе. Спина работает как пружина. */
const createRun = (speed) => {
  const [seconds, duty] = [0.44, 0.27];
  const settings = {
    duty,
    reach: (speed * seconds * duty) / 2,
    front: 0.17,
    hind: -0.18,
    lift: 0.075,
  };
  const GATHERED = 0.94;
  return {
    seconds,
    at: (t) => {
      const curl = cos((t - GATHERED) * TAU);
      const flight = cos((t - GATHERED) * TAU * 2);
      const pitch = -cos((t - 0.2) * TAU) * 0.09;
      return {
        ...walkPaws(t, { hindL: 0, hindR: 0.11, frontL: 0.47, frontR: 0.6 }, settings),
        move: [0, 0.002 + flight * 0.016, 0],
        turns: {
          hips: [pitch - curl * 0.26, 0, 0],
          spine: [curl * 0.3, 0, 0],
          chest: [curl * 0.2, 0, 0],
          neck: [0.3 - pitch * 0.6 - curl * 0.14, 0, 0],
          head: [-0.26 - pitch * 0.3 - curl * 0.08, 0, 0],
          tail: [-0.35 + curl * 0.2, 0, 0],
          tailTip: [-0.1 + cos((t - GATHERED - 0.15) * TAU) * 0.25, 0, 0],
        },
      };
    },
  };
};

/** Укус приходится на середину клипа: столько же ждёт сервер. */
const createBite = () => {
  const lunge = keys([0, 0], [0.24, -0.055], [0.5, 0.17], [0.6, 0.16], [1, 0]);
  const drop = keys([0, 0.006], [0.24, -0.035], [0.48, 0.004], [0.62, -0.01], [1, 0.006]);
  const neck = keys([0, 0.04], [0.26, -0.38], [0.48, 0.42], [0.6, 0.34], [1, 0.04]);
  const head = keys([0, -0.02], [0.26, -0.2], [0.5, 0.12], [0.62, 0.02], [1, -0.02]);
  const shake = keys([0, 0], [0.42, 0], [0.52, 0.32], [0.66, -0.24], [0.8, 0.08], [1, 0]);
  const hop = keys([0, 0], [0.22, 0], [0.48, 0.16], [0.68, 0.16], [0.94, 0], [1, 0]);
  const lift = (t) =>
    0.05 * max(0, sin(((t - 0.22) / 0.26) * PI)) * Number(t > 0.22 && t < 0.48) +
    0.03 * max(0, sin(((t - 0.68) / 0.26) * PI)) * Number(t > 0.68 && t < 0.94);
  return {
    seconds: 0.6,
    at: (t) => {
      const up = lift(t);
      const front = { forward: hop(t), up, pitch: up * 9 };
      return {
        ...standPaws({ frontL: front, frontR: front }),
        move: [0, drop(t), lunge(t)],
        turns: {
          hips: [lunge(t) * -0.2, 0, 0],
          spine: [lunge(t) * 0.4, 0, 0],
          chest: [neck(t) * -0.25, 0, 0],
          neck: [neck(t), 0, shake(t) * 0.4],
          head: [head(t), shake(t) * 0.3, shake(t)],
          tail: [-0.25 * max(0, neck(t)), shake(t) * 0.4, 0],
        },
      };
    },
  };
};

/** Встаёт на дыбы и обрушивается передними лапами. */
const createPounce = () => {
  const rear = keys(
    [0, 0],
    [0.12, -0.12],
    [0.36, 0.72],
    [0.44, 0.7],
    [0.56, -0.06],
    [0.7, 0],
    [1, 0],
  );
  const forward = keys([0, 0], [0.12, -0.05], [0.38, 0.04], [0.56, 0.2], [0.7, 0.19], [1, 0]);
  const height = keys(
    [0, 0.006],
    [0.12, -0.05],
    [0.38, 0.03],
    [0.58, -0.04],
    [0.74, 0],
    [1, 0.006],
  );
  const reach = keys(
    [0, 0],
    [0.12, 0],
    [0.38, 0.12],
    [0.55, 0.24],
    [0.72, 0.22],
    [0.96, 0],
    [1, 0],
  );
  const raise = keys([0, 0], [0.13, 0], [0.36, 0.3], [0.44, 0.31], [0.55, 0], [1, 0]);
  const fold = keys([0, 0], [0.13, 0], [0.3, 1.1], [0.44, 0.3], [0.55, 0], [1, 0]);
  return {
    seconds: 0.8,
    at: (t) => {
      const step = 0.03 * max(0, sin(((t - 0.72) / 0.24) * PI)) * Number(t > 0.72 && t < 0.96);
      const paw = (extra) => ({
        forward: reach(t) + extra * raise(t),
        up: raise(t) * (1 - extra) + step,
        pitch: fold(t) + step * 9,
      });
      return {
        ...standPaws({ frontL: paw(0.12), frontR: paw(-0.08) }),
        move: [0, height(t), forward(t)],
        turns: {
          hips: [-rear(t), 0, 0],
          spine: [-rear(t) * 0.12, 0, 0],
          neck: [rear(t) * 0.55, 0, 0],
          head: [rear(t) * 0.35, 0, 0],
          tail: [rear(t) * 0.4, 0, 0],
        },
      };
    },
  };
};

const createHit = () => ({
  seconds: 0.35,
  at: (t) => {
    const jolt = sin(PI * t ** 0.6);
    return {
      ...standPaws(),
      move: [jolt * 0.012, 0.006 - jolt * 0.03, -jolt * 0.05],
      turns: {
        spine: [0, jolt * 0.08, 0],
        chest: [jolt * 0.06, jolt * 0.12, jolt * 0.08],
        neck: [-jolt * 0.2, jolt * 0.28, 0],
        head: [jolt * 0.1, jolt * 0.1, jolt * 0.3],
        tail: [jolt * 0.35, 0, 0],
      },
    };
  },
});

/** Лапы подгибаются, собака валится на бок и вытягивается. */
const createDeath = () => {
  const sink = keys([0, 0.006], [0.35, -0.07], [1, -0.05]);
  const fall = keys([0, 0], [0.18, 0.05], [0.68, 1.5], [0.8, 1.42], [1, 1.47]);
  const limp = keys([0, 0], [0.3, 0.15], [0.85, 1], [1, 1]);
  return {
    seconds: 0.95,
    at: (t) => {
      const [angle, loose] = [fall(t), limp(t)];
      const lying = sin(angle);
      return {
        paws: {
          frontL: { forward: STAND.frontL + loose * 0.1, up: loose * 0.03, pitch: loose * 0.7 },
          frontR: { forward: STAND.frontR + loose * 0.02, up: loose * 0.05, pitch: loose * 0.9 },
          hindL: { forward: STAND.hindL + loose * 0.03, up: loose * 0.03, pitch: loose * 0.5 },
          hindR: { forward: STAND.hindR - loose * 0.05, up: loose * 0.02, pitch: loose * 0.6 },
        },
        hock: { hindL: STAND_HOCK + loose * 0.2, hindR: STAND_HOCK },
        move: [lying * 0.2, sink(t) * (1 - lying) + lying * 0.105, 0],
        turns: {
          root: [0, 0, angle],
          spine: [loose * 0.08, 0, 0],
          neck: [loose * 0.2, 0, loose * 0.1],
          head: [loose * 0.15, 0, loose * 0.12],
          tail: [loose * 0.3, 0, 0],
          tailTip: [loose * 0.2, 0, 0],
        },
      };
    },
  };
};

/** @param size метров в единице исходника */
export const createDogClips = (size) => ({
  Idle: { seconds: 4, at: idle },
  Walk: createWalk(WALK_SPEED / size),
  Run: createRun(RUN_SPEED / size),
  Attack: createBite(),
  Pounce: createPounce(),
  Hit: createHit(),
  Death: createDeath(),
});
