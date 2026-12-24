import { Figure, linear, mixColor } from './figure.mjs';
import { cells, fbm, smoothstep } from './noise.mjs';

const { sin, cos, max, PI } = Math;
const TAU = PI * 2;
const DARK = linear('#17120f');
const BONE = linear('#d8cba8');
const plain = (color) => () => color;

/** Окрас: спина темнее, брюхо светлее; `pattern` добавляет полосы или пятна. */
const coat = ({ back, side, belly, pattern }) => {
  const [backColor, sideColor, bellyColor] = [back, side, belly].map(linear);
  return ([x, y, z], [, up]) => {
    const mottled = fbm((x + 4) / 8, (z + 4) / 8, 9, 9, 7, 3) - 0.5;
    let color = mixColor(bellyColor, sideColor, smoothstep(-0.85, -0.25, up + mottled * 0.5));
    color = mixColor(color, backColor, smoothstep(0.1, 0.8, up + mottled * 0.6));
    return pattern ? pattern(color, [x, y, z], up) : color;
  };
};

/**
 * Четвероногий зверь. Размеры — в метрах игры, вперёд — +z. `hind` и `front` —
 * где стоят задние и передние ноги, `height` — высота в холке.
 */
const createBeast = (name, spec) => {
  const { height: h, hind, front, body, neck, head, leg, tail, paint, ears, extra } = spec;
  const hipY = h * (spec.hipRatio ?? 0.97);
  const hx = body.hips[0] * 0.62;
  const fx = body.chest[0] * 0.62;
  const [headY, headZ] = head.at;
  const f = new Figure(name, spec.texture ?? 'fur');

  f.bone('root', null, [0, 0, 0])
    .bone('hips', 'root', [0, hipY, hind])
    .bone('chest', 'hips', [0, h, front])
    .bone('neck', 'chest', [0, h + neck.rise * 0.35, front + neck.reach * 0.4])
    .bone('head', 'neck', [0, headY, headZ])
    .bone('jaw', 'head', [0, headY - head.size * 0.35, headZ + head.size * 0.3])
    .bone('tail', 'hips', [0, hipY + body.hips[1] * 0.45, hind - body.hips[1] * 0.75])
    .bone('tailTip', 'tail', [
      0,
      hipY + tail.end[0] * 0.5,
      hind - body.hips[1] * 0.75 - tail.end[1] * 0.5,
    ]);
  f.both((side, tag) => {
    f.bone(`front${tag}`, 'chest', [side * fx, h * 0.82, front])
      .bone(`frontKnee${tag}`, `front${tag}`, [side * fx, h * 0.42, front - 0.02])
      .bone(`frontPaw${tag}`, `frontKnee${tag}`, [side * fx, h * 0.12, front + 0.01])
      .bone(`hind${tag}`, 'hips', [side * hx, hipY * 0.84, hind])
      .bone(`hindKnee${tag}`, `hind${tag}`, [side * hx, h * 0.46, hind + h * 0.1])
      .bone(`hindPaw${tag}`, `hindKnee${tag}`, [side * hx, h * 0.24, hind - h * 0.14]);
  });

  // Туловище
  const middle = (hind + front) / 2;
  f.limb(
    [
      {
        at: [0, hipY + body.hips[1] * 0.1, hind - body.hips[1] * 0.95],
        r: body.hips.map((r) => r * 0.3),
        on: 'hips',
      },
      { at: [0, hipY, hind - body.hips[1] * 0.6], r: body.hips.map((r) => r * 0.82), on: 'hips' },
      { at: [0, hipY - 0.02, hind + 0.05], r: body.hips, on: 'hips' },
      {
        at: [0, (hipY + h) / 2 + body.sag, middle],
        r: body.belly,
        on: [
          ['hips', 0.5],
          ['chest', 0.5],
        ],
      },
      { at: [0, h - body.chest[1] * 0.14, front - 0.12], r: body.chest, on: 'chest' },
      {
        at: [0, h + neck.rise * 0.12, front + neck.reach * 0.3],
        r: [(body.chest[0] + neck.r) * 0.52, (body.chest[1] + neck.r) * 0.55],
        on: [
          ['chest', 0.6],
          ['neck', 0.4],
        ],
      },
      {
        at: [0, h + neck.rise * 0.55, front + neck.reach * 0.65],
        r: [neck.r, neck.r * 1.12],
        on: 'neck',
      },
      {
        at: [0, headY - head.size * 0.05, headZ - head.size * 0.25],
        r: [neck.r * 0.86, neck.r * 0.92],
        on: [
          ['neck', 0.45],
          ['head', 0.55],
        ],
      },
    ],
    paint,
    { sides: 16 },
  );
  // Голова и челюсть
  const s = head.size;
  f.limb(
    [
      { at: [0, headY + s * 0.08, headZ - s * 0.42], r: [s * 0.36, s * 0.34], on: 'head' },
      { at: [0, headY + s * 0.12, headZ], r: [s * 0.5, s * 0.46], on: 'head' },
      {
        at: [0, headY + s * 0.02, headZ + s * 0.42],
        r: [s * 0.4 * head.cheek, s * 0.36],
        on: 'head',
      },
      {
        at: [0, headY - s * head.drop * 0.6, headZ + s * 0.42 + head.muzzle * 0.45],
        r: [s * head.snout, s * head.snout * 0.92],
        on: 'head',
      },
      {
        at: [0, headY - s * head.drop, headZ + s * 0.42 + head.muzzle],
        r: [s * head.snout * 0.86, s * head.snout * 0.8],
        on: 'head',
      },
    ],
    paint,
    { sides: 14 },
  );
  f.limb(
    [
      { at: [0, headY - s * 0.3, headZ + s * 0.2], r: [s * 0.3, s * 0.12], on: 'jaw' },
      {
        at: [0, headY - s * (0.34 + head.drop * 0.5), headZ + s * 0.42 + head.muzzle * 0.45],
        r: [s * head.snout * 0.78, s * 0.1],
        on: 'jaw',
      },
      {
        at: [0, headY - s * (0.28 + head.drop), headZ + s * 0.42 + head.muzzle * 0.9],
        r: [s * head.snout * 0.5, s * 0.07],
        on: 'jaw',
      },
    ],
    paint,
    { sides: 10 },
  );
  f.blob(
    [0, headY - s * (head.drop - head.snout * 0.35), headZ + s * 0.42 + head.muzzle + s * 0.06],
    [s * head.snout * 0.6, s * head.snout * 0.42, s * 0.12],
    'head',
    plain(DARK),
    8,
  );
  f.both((side) => {
    f.blob(
      [side * s * 0.33, headY + s * 0.2, headZ + s * 0.42],
      [s * 0.075, s * 0.085, s * 0.07],
      'head',
      plain(linear(head.eyes)),
      7,
    );
    f.blob(
      [side * s * 0.345, headY + s * 0.2, headZ + s * 0.475],
      [s * 0.035, s * 0.055, s * 0.03],
      'head',
      plain(DARK),
      6,
    );
    const base = [side * s * ears.spread, headY + s * 0.42, headZ - s * 0.08];
    f.limb(
      [
        { at: base, r: [s * ears.width, s * 0.09], on: 'head' },
        {
          at: [base[0] + side * s * 0.05, base[1] + s * ears.length * 0.55, base[2]],
          r: [s * ears.width * 0.8, s * 0.06],
          on: 'head',
        },
        {
          at: [base[0] + side * s * ears.tilt, base[1] + s * ears.length, base[2] + s * 0.02],
          r: [s * ears.tip, s * 0.02],
          on: 'head',
        },
      ],
      paint,
      { sides: 8 },
    );
  });
  // Ноги
  f.both((side, tag) => {
    const paw = leg.paw;
    f.limb(
      [
        {
          at: [side * fx * 0.8, h * 0.98, front - 0.04],
          r: [leg.shoulder[0] * 0.55, leg.shoulder[1] * 0.75],
          on: [
            ['chest', 0.7],
            [`front${tag}`, 0.3],
          ],
        },
        { at: [side * fx, h * 0.76, front], r: leg.shoulder, on: `front${tag}` },
        {
          at: [side * fx, h * 0.45, front - 0.03],
          r: [leg.shin * 1.2, leg.shin * 1.3],
          on: [
            [`front${tag}`, 0.45],
            [`frontKnee${tag}`, 0.55],
          ],
        },
        { at: [side * fx, h * 0.26, front], r: leg.shin, on: `frontKnee${tag}` },
        {
          at: [side * fx, h * 0.1, front + 0.02],
          r: leg.shin * 1.05,
          on: [
            [`frontKnee${tag}`, 0.4],
            [`frontPaw${tag}`, 0.6],
          ],
        },
        { at: [side * fx, 0.02, front + 0.03], r: leg.shin * 0.95, on: `frontPaw${tag}` },
      ],
      paint,
      { sides: 10 },
    );
    f.limb(
      [
        {
          at: [side * hx * 0.78, hipY * 1.02, hind - 0.02],
          r: [leg.thigh[0] * 0.6, leg.thigh[1] * 0.75],
          on: [
            ['hips', 0.7],
            [`hind${tag}`, 0.3],
          ],
        },
        { at: [side * hx, hipY * 0.76, hind + 0.04], r: leg.thigh, on: `hind${tag}` },
        {
          at: [side * hx, h * 0.47, hind + h * 0.09],
          r: [leg.shin * 1.35, leg.shin * 1.55],
          on: [
            [`hind${tag}`, 0.45],
            [`hindKnee${tag}`, 0.55],
          ],
        },
        {
          at: [side * hx, h * 0.27, hind - h * 0.12],
          r: leg.shin * 0.95,
          on: [
            [`hindKnee${tag}`, 0.5],
            [`hindPaw${tag}`, 0.5],
          ],
        },
        { at: [side * hx, h * 0.1, hind - h * 0.08], r: leg.shin * 0.95, on: `hindPaw${tag}` },
        { at: [side * hx, 0.02, hind - h * 0.05], r: leg.shin * 0.95, on: `hindPaw${tag}` },
      ],
      paint,
      { sides: 10 },
    );
    for (const [x, z, bone] of [
      [fx, front + 0.02, `frontPaw${tag}`],
      [hx, hind - h * 0.06, `hindPaw${tag}`],
    ]) {
      const at = [side * x, paw[1] * 0.75, z + paw[2] * 0.45];
      f.blob(at, paw, bone, leg.hoof ? plain(DARK) : paint, 10);
      if (!leg.hoof)
        for (const claw of [-0.5, 0, 0.5])
          f.blob(
            [at[0] + claw * paw[0], paw[1] * 0.35, at[2] + paw[2] * 0.95],
            [paw[0] * 0.14, paw[1] * 0.2, paw[2] * leg.claws],
            bone,
            plain(DARK),
            5,
          );
    }
  });
  // Хвост
  const tailRoot = [0, hipY + body.hips[1] * 0.45, hind - body.hips[1] * 0.75];
  f.limb(
    [
      {
        at: tailRoot,
        r: tail.r[0],
        on: [
          ['hips', 0.4],
          ['tail', 0.6],
        ],
      },
      {
        at: [0, tailRoot[1] + tail.end[0] * 0.5, tailRoot[2] - tail.end[1] * 0.5],
        r: tail.r[1],
        on: [
          ['tail', 0.5],
          ['tailTip', 0.5],
        ],
      },
      {
        at: [0, tailRoot[1] + tail.end[0], tailRoot[2] - tail.end[1]],
        r: tail.r[2],
        on: 'tailTip',
      },
    ],
    paint,
    { sides: 9 },
  );
  extra?.(f, { paint, headY, headZ, s });
  addClips(f, spec);
  return f;
};

const LEGS = ['frontL', 'frontR', 'hindL', 'hindR'];
const knee = (name) => name.replace('front', 'frontKnee').replace('hind', 'hindKnee');
const paw = (name) => name.replace('front', 'frontPaw').replace('hind', 'hindPaw');

/** Шаг: нога идёт вперёд согнутой, назад — прямой. */
const stride = (phases, swing, lift, t) =>
  Object.fromEntries(
    LEGS.flatMap((name, i) => {
      const phase = (t + phases[i]) * TAU;
      const fold = max(0, cos(phase)) * lift;
      return [
        [name, [-sin(phase) * swing, 0, 0]],
        [knee(name), [name.startsWith('hind') ? -fold * 0.5 : fold, 0, 0]],
        [paw(name), [name.startsWith('hind') ? fold * 0.7 : fold * 0.5, 0, 0]],
      ];
    }),
  );

const addClips = (f, { height: h, gait = 1 }) => {
  f.clip(
    'Idle',
    3.6,
    (t) => ({
      chest: [sin(t * TAU) * 0.012, 0, 0],
      neck: [0.05 + sin(t * TAU) * 0.05, sin(t * TAU + 1) * 0.12, 0],
      head: [sin(t * TAU * 2) * 0.05, sin(t * TAU + 1) * 0.2, 0],
      tail: [0.1, sin(t * TAU * 2) * 0.25, 0],
      tailTip: [0, sin(t * TAU * 2 - 0.8) * 0.3, 0],
      move: [0, sin(t * TAU) * 0.008 * h, 0],
    }),
    24,
  );
  f.clip('Walk', 1.1, (t) => ({
    ...stride([0, 0.5, 0.75, 0.25], 0.38 * gait, 0.6, t),
    hips: [0, sin(t * TAU) * 0.03, sin(t * TAU) * 0.03],
    chest: [0, -sin(t * TAU) * 0.05, -sin(t * TAU) * 0.03],
    neck: [0.12 + sin(t * TAU * 2) * 0.04, 0, 0],
    head: [-0.05 - sin(t * TAU * 2) * 0.03, 0, 0],
    tail: [0, sin(t * TAU) * 0.2, 0],
    move: [0, sin(t * TAU * 2) * 0.018 * h, 0],
  }));
  f.clip('Run', 0.52, (t) => ({
    ...stride([0, 0.12, 0.5, 0.62], 0.85 * gait, 1.1, t),
    hips: [sin(t * TAU) * 0.16, 0, 0],
    chest: [-sin(t * TAU) * 0.24, 0, 0],
    neck: [0.12 + sin(t * TAU) * 0.1, 0, 0],
    head: [-0.1, 0, 0],
    tail: [-0.45 + sin(t * TAU) * 0.2, 0, 0],
    move: [0, max(0, sin(t * TAU + 0.6)) * 0.16 * h, 0],
  }));
  // Удар приходится на середину клипа: столько же ждёт сервер.
  const lunge = (t) => smoothstep(0.2, 0.48, t) * (1 - smoothstep(0.6, 1, t));
  const crouch = (t) => smoothstep(0, 0.2, t) * (1 - smoothstep(0.25, 0.45, t));
  f.clip('Attack', 0.6, (t) => ({
    hips: [-crouch(t) * 0.08 + lunge(t) * 0.1, 0, 0],
    chest: [crouch(t) * 0.14 - lunge(t) * 0.12, 0, 0],
    neck: [-crouch(t) * 0.45 + lunge(t) * 0.4, 0, 0],
    head: [-crouch(t) * 0.25 + lunge(t) * 0.1, 0, lunge(t) * 0.25],
    jaw: [(crouch(t) + smoothstep(0.2, 0.36, t) * (1 - smoothstep(0.42, 0.52, t))) * 0.75, 0, 0],
    frontL: [-lunge(t) * 0.4, 0, 0],
    frontR: [-lunge(t) * 0.25, 0, 0],
    hindL: [lunge(t) * 0.35, 0, 0],
    hindR: [lunge(t) * 0.35, 0, 0],
    tail: [-lunge(t) * 0.5, 0, 0],
    move: [0, -crouch(t) * 0.1 * h, (lunge(t) * 0.5 - crouch(t) * 0.16) * h],
  }));
  // Встаёт на дыбы и бьёт лапами.
  f.clip('Pounce', 0.8, (t) => {
    const up = smoothstep(0, 0.35, t) * (1 - smoothstep(0.42, 0.62, t));
    const down = smoothstep(0.42, 0.56, t) * (1 - smoothstep(0.7, 1, t));
    return {
      hips: [-up * 0.75 + down * 0.12, 0, 0],
      neck: [up * 0.35, 0, 0],
      jaw: [up * 0.6, 0, 0],
      frontL: [-up * 1.1 - down * 0.3, 0, 0],
      frontR: [-up * 0.8 - down * 0.3, 0, 0],
      frontKneeL: [up * 0.9, 0, 0],
      frontKneeR: [up * 1.1, 0, 0],
      hindL: [up * 0.7, 0, 0],
      hindR: [up * 0.7, 0, 0],
      move: [0, up * 0.08 * h, (up * 0.12 + down * 0.45) * h],
    };
  });
  f.clip(
    'Hit',
    0.35,
    (t) => {
      const jolt = sin(t * PI);
      return {
        chest: [jolt * 0.1, jolt * 0.16, 0],
        neck: [-jolt * 0.25, jolt * 0.25, 0],
        head: [0, 0, jolt * 0.3],
        move: [0, -jolt * 0.05 * h, -jolt * 0.1 * h],
      };
    },
    8,
  );
  f.clip('Death', 0.9, (t) => {
    const fall = smoothstep(0.1, 0.75, t);
    const limp = smoothstep(0.3, 1, t);
    return {
      root: [0, 0, fall * 1.45],
      neck: [limp * 0.35, 0, limp * 0.2],
      head: [limp * 0.2, 0, limp * 0.25],
      jaw: [limp * 0.25, 0, 0],
      frontL: [-limp * 0.5, 0, 0],
      frontR: [-limp * 0.2, 0, 0],
      frontKneeL: [limp * 0.7, 0, 0],
      hindL: [limp * 0.4, 0, 0],
      hindR: [limp * 0.15, 0, 0],
      tail: [limp * 0.5, 0, 0],
      move: [fall * h * 0.45, fall * h * 0.2, 0],
    };
  });
};

const wildDog = () =>
  createBeast('wildDog', {
    height: 1.12,
    hind: -0.62,
    front: 0.55,
    body: { hips: [0.2, 0.24], belly: [0.19, 0.21], chest: [0.24, 0.31], sag: 0.03 },
    neck: { r: 0.17, rise: 0.36, reach: 0.42 },
    head: {
      at: [1.5, 1.02],
      size: 0.36,
      muzzle: 0.26,
      snout: 0.24,
      drop: 0.18,
      cheek: 0.9,
      eyes: '#c98a2c',
    },
    ears: { spread: 0.26, width: 0.17, length: 0.44, tilt: 0.12, tip: 0.02 },
    leg: {
      shoulder: [0.11, 0.16],
      thigh: [0.12, 0.2],
      shin: 0.062,
      paw: [0.085, 0.06, 0.12],
      claws: 0.25,
    },
    tail: { end: [0.3, 0.42], r: [0.06, 0.08, 0.02] },
    paint: coat({ back: '#6d4e30', side: '#a67c4c', belly: '#d8c19a' }),
  });

const wolfLike =
  (name, { eyes, paint, texture }) =>
  () =>
    createBeast(name, {
      texture,
      height: 1.42,
      hind: -0.8,
      front: 0.68,
      body: { hips: [0.28, 0.34], belly: [0.27, 0.31], chest: [0.35, 0.46], sag: 0.03 },
      neck: { r: 0.31, rise: 0.38, reach: 0.52 },
      head: {
        at: [1.78, 1.24],
        size: 0.46,
        muzzle: 0.36,
        snout: 0.23,
        drop: 0.2,
        cheek: 1,
        eyes,
      },
      ears: { spread: 0.27, width: 0.16, length: 0.42, tilt: 0.1, tip: 0.02 },
      leg: {
        shoulder: [0.15, 0.22],
        thigh: [0.16, 0.27],
        shin: 0.08,
        paw: [0.11, 0.075, 0.16],
        claws: 0.3,
      },
      tail: { end: [-0.42, 0.62], r: [0.09, 0.15, 0.03] },
      paint,
    });

const boar = () =>
  createBeast('boar', {
    height: 1.32,
    hipRatio: 0.9,
    hind: -0.72,
    front: 0.5,
    body: { hips: [0.33, 0.37], belly: [0.38, 0.44], chest: [0.4, 0.52], sag: -0.03 },
    neck: { r: 0.36, rise: -0.06, reach: 0.5 },
    head: {
      at: [1.18, 1.02],
      size: 0.52,
      muzzle: 0.44,
      snout: 0.23,
      drop: 0.5,
      cheek: 0.95,
      eyes: '#5a2a16',
    },
    ears: { spread: 0.34, width: 0.17, length: 0.38, tilt: 0.24, tip: 0.02 },
    leg: {
      shoulder: [0.16, 0.22],
      thigh: [0.18, 0.26],
      shin: 0.078,
      paw: [0.085, 0.075, 0.1],
      hoof: true,
    },
    tail: { end: [-0.26, 0.14], r: [0.035, 0.025, 0.035] },
    gait: 0.8,
    paint: coat({ back: '#2c2019', side: '#5b4331', belly: '#7d6450' }),
    extra: (f, { headY, headZ, s }) => {
      const bristle = plain(linear('#1d1410'));
      for (let i = 0; i < 13; i++) {
        const z = 0.95 - i * 0.13;
        const y = 1.32 + 0.5 - Math.abs(i - 4) * 0.028;
        f.limb(
          [
            { at: [0, y - 0.13, z], r: [0.04, 0.075], on: 'chest' },
            { at: [0, y + 0.13, z - 0.1], r: [0.008, 0.012], on: 'chest' },
          ],
          bristle,
          { sides: 5, smooth: 1 },
        );
      }
      f.both((side) =>
        f.limb(
          [
            { at: [side * s * 0.2, headY - s * 0.5, headZ + s * 0.42 + 0.3], r: 0.045, on: 'jaw' },
            {
              at: [side * s * 0.36, headY - s * 0.42, headZ + s * 0.42 + 0.38],
              r: 0.036,
              on: 'jaw',
            },
            {
              at: [side * s * 0.38, headY - s * 0.12, headZ + s * 0.42 + 0.36],
              r: 0.008,
              on: 'jaw',
            },
          ],
          plain(BONE),
          { sides: 7 },
        ),
      );
    },
  });

const bearLike =
  (name, { eyes, paint, texture }) =>
  () =>
    createBeast(name, {
      texture,
      height: 1.95,
      hipRatio: 0.93,
      hind: -1.05,
      front: 0.82,
      body: { hips: [0.52, 0.56], belly: [0.55, 0.6], chest: [0.56, 0.66], sag: -0.02 },
      neck: { r: 0.42, rise: 0.14, reach: 0.72 },
      head: {
        at: [1.98, 1.56],
        size: 0.7,
        muzzle: 0.36,
        snout: 0.25,
        drop: 0.3,
        cheek: 1,
        eyes,
      },
      ears: { spread: 0.4, width: 0.16, length: 0.2, tilt: 0.05, tip: 0.1 },
      leg: {
        shoulder: [0.27, 0.34],
        thigh: [0.29, 0.38],
        shin: 0.175,
        paw: [0.21, 0.12, 0.27],
        claws: 0.45,
      },
      tail: { end: [-0.06, 0.12], r: [0.09, 0.09, 0.04] },
      gait: 0.8,
      paint,
      extra: (f, { paint }) => f.blob([0, 2.32, 0.55], [0.4, 0.32, 0.5], 'chest', paint, 12),
    });

const stripes = (color, [x, y, z], up) => {
  const warp = fbm((x + 4) / 8, (y + z + 4) / 8, 12, 12, 9, 3) * 1.6;
  const band = sin((z * 1 + warp * 0.45) * 15 + Math.abs(x) * 3);
  return mixColor(color, DARK, smoothstep(0.42, 0.62, band) * smoothstep(-0.55, -0.1, up));
};

const tigerLike =
  (name, { eyes, paint, texture }) =>
  () =>
    createBeast(name, {
      texture,
      height: 1.6,
      hind: -1.05,
      front: 0.85,
      body: { hips: [0.33, 0.37], belly: [0.33, 0.36], chest: [0.38, 0.47], sag: -0.03 },
      neck: { r: 0.29, rise: 0.24, reach: 0.6 },
      head: {
        at: [1.8, 1.46],
        size: 0.6,
        muzzle: 0.2,
        snout: 0.3,
        drop: 0.24,
        cheek: 1.08,
        eyes,
      },
      ears: { spread: 0.36, width: 0.15, length: 0.24, tilt: 0.06, tip: 0.08 },
      leg: {
        shoulder: [0.2, 0.28],
        thigh: [0.22, 0.33],
        shin: 0.118,
        paw: [0.16, 0.1, 0.21],
        claws: 0.3,
      },
      tail: { end: [-0.35, 1.1], r: [0.075, 0.065, 0.05] },
      paint,
      extra: (f, { headY, headZ, s }) =>
        f.both((side) =>
          f.blob(
            [side * s * 0.42, headY - s * 0.08, headZ + s * 0.02],
            [s * 0.16, s * 0.24, s * 0.22],
            'head',
            plain(linear('#e8dcc4')),
            9,
          ),
        ),
    });

/** Розетки барса: тёмные кольца со светлой серединой, к брюху бледнее. */
const rosettes = (color, [x, y, z], up) => {
  const along = z * 0.32 + 3;
  const around = (Math.atan2(x, y - 1.2) / TAU + 1) % 1;
  const { center, id } = cells(along % 1, around, 13, 63, 0.7);
  const ring = smoothstep(0.42, 0.34, center) * smoothstep(0.1, 0.22, center);
  return mixColor(color, DARK, ring * (0.55 + id * 0.35) * smoothstep(-0.6, -0.1, up));
};

const wolf = wolfLike('wolf', {
  eyes: '#e0b23a',
  paint: coat({ back: '#3d4045', side: '#7d7f80', belly: '#c9c4b8' }),
});
const frostWolf = wolfLike('frostWolf', {
  texture: 'snowFur',
  eyes: '#59c7f0',
  paint: coat({ back: '#93acc4', side: '#dbe7f1', belly: '#ffffff' }),
});
const bear = bearLike('bear', {
  eyes: '#3a2110',
  paint: coat({ back: '#2f1f15', side: '#513523', belly: '#6d4c33' }),
});
const iceBear = bearLike('iceBear', {
  texture: 'snowFur',
  eyes: '#1a1410',
  paint: coat({ back: '#f4f2ea', side: '#ffffff', belly: '#e6e1d2' }),
});
const tiger = tigerLike('tiger', {
  eyes: '#d9c24a',
  paint: coat({ back: '#a4541a', side: '#c9772c', belly: '#ece0c8', pattern: stripes }),
});
const snowLeopard = tigerLike('snowLeopard', {
  texture: 'snowFur',
  eyes: '#8fd0c0',
  paint: coat({ back: '#c4c4c2', side: '#ebe9e4', belly: '#ffffff', pattern: rosettes }),
});

export const BEASTS = [wildDog, wolf, boar, bear, tiger, frostWolf, snowLeopard, iceBear];
