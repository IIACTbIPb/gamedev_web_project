import { Figure, linear, mixColor } from './figure.mjs';
import { smoothstep } from './noise.mjs';

const { sin, PI } = Math;
const TAU = PI * 2;
const plain = (color) => {
  const value = linear(color);
  return () => value;
};

/**
 * Житель в длинном халате. Рост — как у героев. `arms` — углы рук в покое:
 * [плечо вперёд, плечо вбок, локоть вперёд].
 */
const createVillager = (
  name,
  { robe, trim, sash, skin = '#d9a77c', hair = '#1d1613', arms = {}, girth = 1, extra },
) => {
  const f = new Figure(name, 'cloth');
  const { left = [0, 0.12, -0.25], right = [0, 0.12, -0.25] } = arms;
  f.bone('root', null, [0, 0, 0])
    .bone('hips', 'root', [0, 1.25, 0])
    .bone('spine', 'hips', [0, 1.5, 0])
    .bone('head', 'spine', [0, 2.22, 0.02])
    .bone('armL', 'spine', [0.4, 2.05, 0])
    .bone('elbowL', 'armL', [0.47, 1.63, 0])
    .bone('armR', 'spine', [-0.4, 2.05, 0])
    .bone('elbowR', 'armR', [-0.47, 1.63, 0]);

  const [robeColor, trimColor] = [linear(robe), linear(trim)];
  // Полы халата с каймой и запахом спереди.
  const robePaint = ([x, y, z]) => {
    const hem = smoothstep(0.32, 0.26, y);
    const front = z > 0 ? smoothstep(0.07, 0.04, Math.abs(x - (y - 1.4) * 0.22)) : 0;
    return mixColor(
      mixColor(
        robeColor,
        robeColor.map((c) => c * 0.72),
        smoothstep(1.2, 0.3, y),
      ),
      trimColor,
      Math.max(hem, front),
    );
  };
  f.limb(
    [
      { at: [0, 0.1, 0], r: [0.56 * girth, 0.5 * girth], on: 'hips' },
      { at: [0, 0.6, 0], r: [0.45 * girth, 0.4 * girth], on: 'hips' },
      { at: [0, 1.2, 0], r: [0.36 * girth, 0.31 * girth], on: 'hips' },
      {
        at: [0, 1.45, 0],
        r: [0.34 * girth, 0.28 * girth],
        on: [
          ['hips', 0.5],
          ['spine', 0.5],
        ],
      },
      { at: [0, 1.85, 0], r: [0.42, 0.3], on: 'spine' },
      { at: [0, 2.1, 0], r: [0.36, 0.24], on: 'spine' },
      { at: [0, 2.24, 0.01], r: [0.15, 0.14], on: 'spine' },
      { at: [0, 2.4, 0.03], r: [0.12, 0.12], on: 'head' },
    ],
    ([x, y, z]) => (y > 2.26 ? linear(skin) : robePaint([x, y, z])),
    { sides: 16 },
  );
  f.limb(
    [
      { at: [0, 1.24, 0], r: [0.385 * girth, 0.335 * girth], on: 'hips' },
      { at: [0, 1.48, 0], r: [0.365 * girth, 0.315 * girth], on: 'hips' },
    ],
    plain(sash),
    { sides: 16, smooth: 1 },
  );
  f.blob([0.08, 1.36, 0.33 * girth], [0.09, 0.1, 0.06], 'hips', plain(sash), 8);
  for (const [x, length] of [
    [0.05, 0.55],
    [0.13, 0.42],
  ])
    f.limb(
      [
        { at: [x, 1.32, 0.35 * girth], r: [0.045, 0.015], on: 'hips' },
        { at: [x + 0.03, 1.32 - length, 0.42 * girth], r: [0.055, 0.015], on: 'hips' },
      ],
      plain(sash),
      { sides: 6, smooth: 1 },
    );

  for (const x of [0.2, -0.2])
    f.blob([x, 0.09, 0.2], [0.14, 0.1, 0.28], 'root', plain('#2a211b'), 9);

  // Голова
  const face = plain(skin);
  f.blob([0, 2.62, 0.04], [0.29, 0.33, 0.31], 'head', face, 14);
  f.blob([0, 2.58, 0.35], [0.045, 0.06, 0.05], 'head', face, 7);
  f.both((side) => {
    f.blob([side * 0.29, 2.6, 0.03], [0.04, 0.08, 0.06], 'head', face, 7);
    f.blob([side * 0.11, 2.66, 0.325], [0.034, 0.045, 0.02], 'head', plain('#17120f'), 7);
    f.limb(
      [
        { at: [side * 0.06, 2.75, 0.335], r: 0.014, on: 'head' },
        { at: [side * 0.17, 2.76, 0.3], r: 0.012, on: 'head' },
      ],
      plain(hair),
      { sides: 5, smooth: 1 },
    );
  });
  f.limb(
    [
      { at: [-0.06, 2.46, 0.325], r: 0.012, on: 'head' },
      { at: [0.06, 2.46, 0.325], r: 0.012, on: 'head' },
    ],
    plain('#8d4a3a'),
    { sides: 5, smooth: 1 },
  );
  f.blob([0, 2.72, -0.03], [0.315, 0.3, 0.32], 'head', plain(hair), 14);

  // Руки в широких рукавах
  f.both((side, tag) => {
    const [arm, elbow] = [`arm${tag}`, `elbow${tag}`];
    f.limb(
      [
        {
          at: [side * 0.3, 2.08, 0],
          r: [0.13, 0.15],
          on: [
            ['spine', 0.5],
            [arm, 0.5],
          ],
        },
        { at: [side * 0.43, 1.9, 0], r: 0.13, on: arm },
        {
          at: [side * 0.47, 1.63, 0],
          r: 0.13,
          on: [
            [arm, 0.5],
            [elbow, 0.5],
          ],
        },
        { at: [side * 0.49, 1.34, 0.01], r: [0.17, 0.19], on: elbow },
        { at: [side * 0.49, 1.3, 0.01], r: [0.1, 0.12], on: elbow },
      ],
      ([, y]) => (y < 1.38 ? trimColor : robeColor),
      { sides: 11 },
    );
    f.blob([side * 0.49, 1.2, 0.02], [0.075, 0.115, 0.09], elbow, face, 9);
  });
  extra?.(f);

  const pose = ([forward, out, bend], side) => ({
    arm: [-forward, 0, out * side],
    elbow: [bend - forward * 0.2, 0, 0],
  });
  f.clip(
    'Idle',
    4.4,
    (t) => {
      const breath = sin(t * TAU);
      const [l, r] = [pose(left, 1), pose(right, -1)];
      return {
        spine: [breath * 0.018, sin(t * TAU + 0.8) * 0.035, 0],
        head: [sin(t * TAU * 2) * 0.03, sin(t * TAU + 0.4) * 0.22, 0],
        armL: [l.arm[0] + breath * 0.03, 0, l.arm[2]],
        elbowL: l.elbow,
        armR: [r.arm[0] - breath * 0.03, 0, r.arm[2]],
        elbowR: r.elbow,
      };
    },
    24,
  );
  return f;
};

const topknot = (color) => (f) => {
  f.blob([0, 3.06, -0.05], [0.12, 0.13, 0.12], 'head', plain(color), 9);
  f.limb(
    [
      { at: [-0.19, 3.04, -0.05], r: 0.014, on: 'head' },
      { at: [0.19, 3.06, -0.05], r: 0.014, on: 'head' },
    ],
    plain('#c9a04a'),
    { sides: 5, smooth: 1 },
  );
};

/** Соломенная шляпа конусом. */
const strawHat = (f) =>
  f.limb(
    [
      { at: [0, 2.78, 0], r: 0.68, on: 'head' },
      { at: [0, 2.95, 0], r: 0.4, on: 'head' },
      { at: [0, 3.2, 0], r: 0.03, on: 'head' },
    ],
    ([x, , z]) =>
      mixColor(linear('#a88445'), linear('#dcc07c'), 0.5 + 0.5 * sin(Math.hypot(x, z) * 60)),
    { sides: 18, smooth: 2 },
  );

const elder = () =>
  createVillager('elder', {
    robe: '#6a4a86',
    trim: '#d8b866',
    sash: '#c9a04a',
    hair: '#d6d2ca',
    arms: { right: [0.75, 0.16, -0.75] },
    extra: (f) => {
      topknot('#d6d2ca')(f);
      f.limb(
        [
          { at: [0, 2.44, 0.28], r: [0.13, 0.06], on: 'head' },
          { at: [0, 2.2, 0.34], r: [0.11, 0.06], on: 'head' },
          { at: [0, 1.82, 0.36], r: [0.02, 0.02], on: 'head' },
        ],
        plain('#e4e0d8'),
        { sides: 9 },
      );
      f.limb(
        [
          { at: [-0.52, 0.02, 0.62], r: 0.045, on: 'root' },
          { at: [-0.55, 1.4, 0.66], r: 0.04, on: 'root' },
          { at: [-0.52, 2.6, 0.64], r: 0.05, on: 'root' },
        ],
        plain('#5b3d26'),
        { sides: 7 },
      );
      f.blob([-0.52, 2.72, 0.64], [0.12, 0.15, 0.12], 'root', plain('#6d4a2e'), 9);
    },
  });

const apothecary = () =>
  createVillager('apothecary', {
    robe: '#4f8577',
    trim: '#e6dcc0',
    sash: '#a83e3a',
    skin: '#e6bd98',
    hair: '#2a1a14',
    girth: 0.92,
    arms: { left: [0.55, 0.02, -1.1], right: [0.55, 0.02, -1.1] },
    extra: (f) => {
      f.both((side) =>
        f.blob([side * 0.2, 2.98, -0.08], [0.13, 0.13, 0.12], 'head', plain('#2a1a14'), 9),
      );
      f.limb(
        [
          { at: [0, 2.7, -0.28], r: [0.15, 0.08], on: 'head' },
          { at: [0, 2.1, -0.32], r: [0.1, 0.05], on: 'spine' },
          { at: [0, 1.75, -0.3], r: 0.02, on: 'spine' },
        ],
        plain('#2a1a14'),
        { sides: 9 },
      );
      f.blob([0.24, 3.02, 0.06], [0.07, 0.06, 0.05], 'head', plain('#d86a78'), 7);
    },
  });

const grocer = () =>
  createVillager('grocer', {
    robe: '#a8703a',
    trim: '#5c3820',
    sash: '#e6dcc0',
    girth: 1.22,
    arms: { left: [0.2, 0.3, -0.8], right: [0.2, 0.3, -0.8] },
    extra: (f) => {
      f.blob([0, 2.92, 0], [0.3, 0.12, 0.3], 'head', plain('#3a2a20'), 12);
      f.both((side) =>
        f.limb(
          [
            { at: [side * 0.02, 2.5, 0.35], r: 0.02, on: 'head' },
            { at: [side * 0.16, 2.44, 0.32], r: 0.012, on: 'head' },
          ],
          plain('#1d1613'),
          { sides: 5, smooth: 1 },
        ),
      );
    },
  });

const furTrader = () =>
  createVillager('furTrader', {
    robe: '#5b4a3a',
    trim: '#8d7454',
    sash: '#7d3422',
    hair: '#4a3020',
    girth: 1.08,
    extra: (f) => {
      for (let i = 0; i < 11; i++) {
        const angle = (i / 11) * TAU;
        f.blob(
          [sin(angle) * 0.38, 2.12 + Math.cos(angle) * 0.02, Math.cos(angle) * 0.27],
          [0.13, 0.1, 0.12],
          'spine',
          plain(i % 2 ? '#8a7258' : '#a18a6c'),
          8,
        );
      }
      f.blob([0, 2.9, -0.02], [0.35, 0.18, 0.36], 'head', plain('#8a7258'), 12);
      f.limb(
        [
          { at: [0, 2.5, 0.24], r: [0.2, 0.1], on: 'head' },
          { at: [0, 2.32, 0.27], r: [0.1, 0.06], on: 'head' },
        ],
        plain('#4a3020'),
        { sides: 9 },
      );
    },
  });

const blacksmith = () =>
  createVillager('blacksmith', {
    robe: '#4a3a34',
    trim: '#2e2522',
    sash: '#6b3a1e',
    skin: '#c48d62',
    hair: '#2a201b',
    girth: 1.12,
    arms: { right: [0.35, 0.2, -1.1] },
    extra: (f) => {
      const leather = plain('#7a4a28');
      // Кожаный фартук.
      f.blob([0, 1.78, 0.25], [0.27, 0.3, 0.09], 'spine', leather, 12);
      f.blob([0, 1.05, 0.37], [0.36, 0.55, 0.1], 'hips', leather, 14);
      // Борода и повязка на лбу.
      f.limb(
        [
          { at: [0, 2.5, 0.22], r: [0.19, 0.1], on: 'head' },
          { at: [0, 2.3, 0.26], r: [0.13, 0.08], on: 'head' },
          { at: [0, 2.16, 0.26], r: [0.03, 0.03], on: 'head' },
        ],
        plain('#2a201b'),
        { sides: 10 },
      );
      f.blob([0, 2.78, 0.02], [0.31, 0.05, 0.31], 'head', plain('#8a2f26'), 14);
      // Молот в правой руке: на локте, чтобы двигался вместе с ней.
      f.limb(
        [
          { at: [-0.5, 1.16, -0.1], r: 0.035, on: 'elbowR' },
          { at: [-0.5, 1.16, 0.62], r: 0.035, on: 'elbowR' },
        ],
        plain('#6b4a2c'),
        { sides: 7, smooth: 1 },
      );
      f.blob([-0.5, 1.16, 0.62], [0.1, 0.19, 0.1], 'elbowR', plain('#8d9095'), 8);
    },
  });

const spear = (f, head) => {
  f.limb(
    [
      { at: [-0.62, 0.02, 0.5], r: 0.04, on: 'root' },
      { at: [-0.62, 3.7, 0.5], r: 0.035, on: 'root' },
    ],
    plain('#5b3d26'),
    { sides: 7, smooth: 1 },
  );
  f.limb(
    [
      { at: [-0.62, 3.65, 0.5], r: [0.05, 0.05], on: 'root' },
      { at: [-0.62, 3.85, 0.5], r: [0.11, 0.03], on: 'root' },
      { at: [-0.62, 4.35, 0.5], r: [0.01, 0.01], on: 'root' },
    ],
    plain(head),
    { sides: 8 },
  );
  f.blob([-0.62, 3.6, 0.5], [0.1, 0.14, 0.1], 'root', plain('#a83e3a'), 8);
};

const gateGuard = () =>
  createVillager('gateGuard', {
    robe: '#8a2f26',
    trim: '#c9a04a',
    sash: '#2a211b',
    girth: 0.98,
    arms: { right: [0.6, 0.22, -0.75] },
    extra: (f) => {
      const steel = plain('#8d9095');
      f.limb(
        [
          { at: [0, 1.5, 0], r: [0.385, 0.325], on: 'spine' },
          { at: [0, 1.85, 0], r: [0.45, 0.335], on: 'spine' },
          { at: [0, 2.06, 0], r: [0.38, 0.265], on: 'spine' },
        ],
        ([, y]) => mixColor(linear('#5d6066'), linear('#9a9ca0'), 0.5 + 0.5 * sin(y * 42)),
        { sides: 16 },
      );
      f.both((side) => f.blob([side * 0.44, 2.06, 0], [0.19, 0.14, 0.2], 'spine', steel, 10));
      f.blob([0, 2.82, 0], [0.34, 0.28, 0.35], 'head', steel, 13);
      f.limb(
        [
          { at: [0, 3.05, 0], r: 0.05, on: 'head' },
          { at: [0, 3.35, -0.03], r: [0.09, 0.09], on: 'head' },
          { at: [0, 3.5, -0.12], r: 0.02, on: 'head' },
        ],
        plain('#a83e3a'),
        { sides: 7 },
      );
      spear(f, '#b8bcc2');
    },
  });

const hunter = () =>
  createVillager('hunter', {
    robe: '#4d5e36',
    trim: '#8a6a44',
    sash: '#5b3d26',
    hair: '#3a261a',
    arms: { left: [0.1, 0.2, -0.3], right: [0.1, 0.2, -0.3] },
    extra: (f) => {
      topknot('#3a261a')(f);
      const wood = plain('#6d4a2e');
      f.limb(
        Array.from({ length: 7 }, (_, i) => {
          const t = i / 6;
          return {
            at: [-0.5 + t, 1.05 + t * 1.5, -0.42 - sin(t * PI) * 0.28],
            r: 0.035,
            on: 'spine',
          };
        }),
        wood,
        { sides: 6 },
      );
      f.limb(
        [
          { at: [0.3, 1.45, -0.36], r: 0.11, on: 'spine' },
          { at: [0.12, 2.15, -0.36], r: 0.12, on: 'spine' },
        ],
        plain('#4a3020'),
        { sides: 9, smooth: 1 },
      );
      for (const [x, z] of [
        [0.04, -0.3],
        [0.12, -0.42],
        [0.18, -0.32],
      ])
        f.limb(
          [
            { at: [x, 2.1, z], r: 0.012, on: 'spine' },
            { at: [x - 0.08, 2.42, z], r: 0.012, on: 'spine' },
            { at: [x - 0.1, 2.55, z], r: [0.05, 0.015], on: 'spine' },
          ],
          plain('#d8cba8'),
          { sides: 5, smooth: 1 },
        );
    },
  });

const fisherman = () =>
  createVillager('fisherman', {
    robe: '#4a6a86',
    trim: '#d8cba8',
    sash: '#8a6a44',
    skin: '#c4895c',
    hair: '#6b6660',
    arms: { right: [0.95, 0.12, -0.6] },
    extra: (f) => {
      strawHat(f);
      f.limb(
        [
          { at: [0, 2.46, 0.27], r: [0.12, 0.06], on: 'head' },
          { at: [0, 2.28, 0.31], r: [0.03, 0.03], on: 'head' },
        ],
        plain('#8d8880'),
        { sides: 8 },
      );
      // Удочка на плече.
      f.limb(
        [
          { at: [-0.52, 1, 0.62], r: 0.035, on: 'root' },
          { at: [-0.55, 2.3, 0.5], r: 0.028, on: 'root' },
          { at: [-0.62, 4.6, 0.95], r: 0.01, on: 'root' },
        ],
        plain('#a88445'),
        { sides: 6 },
      );
      f.blob([0.52, 0.95, 0.12], [0.16, 0.2, 0.13], 'hips', plain('#7a5c36'), 9);
    },
  });

export const VILLAGERS = [
  elder,
  apothecary,
  grocer,
  furTrader,
  blacksmith,
  gateGuard,
  hunter,
  fisherman,
];
