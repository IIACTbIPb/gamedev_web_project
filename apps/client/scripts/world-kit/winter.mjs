/** Зимний край и медвежьи террасы. Снег на модели ложится в игре, здесь его нет. */
import { Vector3 } from 'three';
import { Model, gridGeometry, transform } from './geometry.mjs';
import { clamp, createRandom, hash } from './noise.mjs';
import { addCanopy, stone, tree } from './props.mjs';

const turn = (i, count) => (i / count) * Math.PI * 2;

/** Ель: ярусы поникших лап, к верхушке короче. */
const fir = () => {
  const model = new Model('fir');
  model.tube(
    'bark',
    [
      [0, -0.5, 0, 0.6],
      [0, 0.6, 0, 0.4],
      [0.05, 6, 0, 0.26],
      [0, 12.2, 0, 0.05],
    ],
    { sides: 7 },
  );
  const tiers = 12;
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const base = 2 + t * 10.2;
    const reach = 3.7 * (1 - t) ** 0.85 + 0.75;
    const count = Math.round(8 - t * 3);
    for (let i = 0; i < count; i++) {
      const angle = turn(i + tier * 0.47, count) + hash(i, tier, 511) * 0.35;
      const length = reach * (0.88 + hash(tier, i, 512) * 0.24);
      const width = 1.1 + reach * 0.5;
      model.add(
        'firBranch',
        gridGeometry(2, 3, (s, v) => {
          const side = Math.abs(s * 2 - 1);
          return {
            position: [
              // Лицом вверх: снег ложится только на верхнюю сторону.
              (0.5 - s) * width,
              base + 0.7 * (1 - t * 0.4) - v * length * 0.36 - v * v * 0.35 - side * 0.28,
              v * length,
            ],
            uv: [s, 1 - v],
          };
        }),
        transform(0, 0, 0, 0, angle),
      );
      const { normal, position, color } = model.parts.get('firBranch').at(-1).attributes;
      const out = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      const across = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
      const vertex = new Vector3();
      for (let j = 0; j < normal.count; j++) {
        vertex.fromBufferAttribute(position, j);
        const away = Math.hypot(vertex.x, vertex.z) / length;
        // Середина лапы смотрит вверх и собирает снег, концы и края — в сторону.
        const edge = Math.abs(vertex.dot(across)) / width;
        const up = clamp(1.05 - away * 0.42 - edge * 0.95, 0.2, 1);
        const flat = Math.sqrt(1 - up * up);
        normal.setXYZ(j, out.x * flat, up, out.z * flat);
        const light = 0.42 + clamp(away) * 0.5 + t * 0.12;
        color.setXYZ(j, light, light, light);
      }
    }
  }
  return model;
};

/** Друза льда: гранёные столбы с острыми верхушками, расходящиеся из одной точки. */
const iceCrystal = () => {
  const model = new Model('iceCrystal');
  for (const [x, z, radius, height, rx, rz] of [
    [0, 0, 0.62, 5, 0.05, -0.04],
    [0.75, 0.3, 0.42, 3.4, 0.2, -0.42],
    [-0.75, 0.25, 0.46, 3.7, 0.18, 0.38],
    [0.1, -0.75, 0.38, 2.9, -0.46, 0.05],
    [-0.35, 0.85, 0.32, 2.2, 0.62, 0.16],
    [1.05, -0.5, 0.27, 1.9, -0.35, -0.62],
    [-1.05, -0.45, 0.28, 2, -0.3, 0.6],
  ]) {
    const matrix = transform(x, -0.3, z, rx, height, rz);
    const shaft = new Model('part')
      .cylinder('ice', [radius * 0.86, radius, height * 0.72], [0, 0, 0], {
        sides: 6,
        smooth: false,
      })
      .cylinder('ice', [radius, 0.01, height * 0.28], [0, height * 0.72, 0], {
        sides: 6,
        smooth: false,
        tint: 1.25,
      });
    model.merge(shaft, matrix);
  }
  return model;
};

/** Остов мамонта: позвоночник дугой, рёбра аркой и череп с бивнями. */
const mammothBones = () => {
  const model = new Model('mammothBones');
  const spine = (t) => [Math.sin(t * 5) * 0.15, 3.1 + Math.sin(t * Math.PI) * 2.1, -5.6 + t * 9.6];
  model.tube(
    'bone',
    Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      return [...spine(t), 0.2 + Math.sin(t * Math.PI) * 0.1];
    }),
    { sides: 7 },
  );
  for (let i = 0; i < 15; i++) {
    const [x, y, z] = spine(i / 14);
    model.box('bone', [0.16, 0.62, 0.3], [x, y + 0.1, z], { rx: -0.3, tint: 0.92 });
  }
  for (let i = 0; i < 9; i++) {
    const t = 0.16 + i * 0.085;
    const [x, y, z] = spine(t);
    const wide = 1.7 + Math.sin(t * Math.PI) * 1.15;
    for (const side of [-1, 1]) {
      // Пара рёбер обломана.
      const whole = !(i === 6 && side > 0) && !(i === 2 && side < 0);
      const reach = whole ? 1 : 0.5;
      model.tube(
        'bone',
        Array.from({ length: 8 }, (_, j) => {
          const v = (j / 7) * reach;
          return [
            x + side * Math.sin(v * 2.35) * wide,
            y - v ** 1.5 * (y + 0.5),
            z + v * 0.5,
            0.15 * (1 - v * 0.55),
          ];
        }),
        { sides: 6, tint: 0.88 + hash(i, side + 2, 521) * 0.2 },
      );
    }
  }
  // Череп лежит на земле перед шеей.
  model.sphere('bone', 1.15, [0, 1.35, 6.1], { sides: 12, squash: 1.05 });
  model.sphere('bone', 0.75, [0, 2.15, 5.75], { sides: 10 });
  model.box('bone', [1.05, 1.3, 1], [0, 0.1, 6.95], { rx: 0.25, tint: 0.95 });
  for (const side of [-1, 1]) {
    model.sphere('soot', 0.3, [side * 0.78, 1.55, 6.85], { sides: 8, tint: 2 });
    model.tube(
      'bone',
      Array.from({ length: 11 }, (_, i) => {
        const t = i / 10;
        return [
          side * (0.5 + Math.sin(t * 2.6) * 1.55),
          0.75 - Math.sin(t * 2.2) * 0.35 + t ** 2 * 2.5,
          7.1 + Math.sin(t * 1.9) * 2.8,
          0.27 * (1 - t * 0.86),
        ];
      }),
      { sides: 8, tint: 1.2 },
    );
  }
  for (const [x, z, ry] of [
    [2.9, -4.4, 0.4],
    [-3.1, 3.7, 1.8],
    [-2.6, -4.9, 2.6],
  ]) {
    model.cylinder('bone', [0.2, 0.17, 2.4], [x, -1, z], { rx: Math.PI / 2, ry, sides: 7 });
    for (const end of [-1.2, 1.2])
      model.sphere('bone', 0.32, [x + Math.sin(ry) * end, 0.2, z + Math.cos(ry) * end], {
        sides: 7,
      });
  }
  return model;
};

const snowman = () => {
  const model = new Model('snowman');
  model.sphere('snowBall', 1.05, [0, 0.75, 0], { sides: 14, squash: 0.92 });
  model.sphere('snowBall', 0.75, [0, 2.05, 0], { sides: 13 });
  model.sphere('snowBall', 0.5, [0, 3.05, 0], { sides: 12 });
  model.cylinder('pumpkin', [0.09, 0.01, 0.55], [0, 2.78, 0.68], { rx: Math.PI / 2, sides: 6 });
  for (const x of [-0.17, 0.17]) model.sphere('soot', 0.065, [x, 3.17, 0.45], { sides: 6 });
  for (const y of [1.75, 2.05, 2.35])
    model.sphere('soot', 0.07, [0, y, 0.68 + (y === 2.05 ? 0.07 : 0)], { sides: 6 });
  for (const side of [-1, 1])
    model.tube(
      'bark',
      [
        [side * 0.65, 2.2, 0, 0.05],
        [side * 1.2, 2.55, 0.1, 0.04],
        [side * 1.6, 2.95, 0.05, 0.02],
      ],
      { sides: 5 },
    );
  model.cylinder('clothRed', [0.52, 0.46, 0.22], [0, 2.58, 0], { sides: 12 });
  model.box('clothRed', [0.24, 0.85, 0.08], [0.3, 1.9, 0.72], { rx: -0.12, rz: 0.1 });
  model.lathe(
    'straw',
    [
      [0.95, 3.32],
      [0.42, 3.55],
      [0.05, 3.95],
    ],
    undefined,
    { sides: 12 },
  );
  return model;
};

/** Сугроб: пологий вал с заострённым подветренным гребнем. */
const snowdrift = () => {
  const model = new Model('snowdrift');
  model.add(
    'snowBall',
    gridGeometry(18, 8, (s, t) => {
      const [x, z] = [s * 2 - 1, t * 2 - 1];
      const mound = Math.max(0, 1 - x * x) ** 1.4 * Math.max(0, 1 - Math.abs(z) ** 1.6);
      return {
        position: [
          x * 2.9 + z * 0.3,
          mound * (1.05 + x * 0.35) - 0.14,
          -z * 1.75 + mound * 0.55 + x * x * 0.6,
        ],
        uv: [s, t],
      };
    }),
  );
  return model;
};

// === Медвежьи террасы ===

/** Берлога: навес из глыб над тёмным лазом. Вход с юга (+z). */
const bearCave = () => {
  const model = new Model('bearCave');
  const rock = (size, at, seed, ry = 0) =>
    model.merge(stone('part', { size, cuts: 16, seed, sink: 0 }), transform(...at, 0, ry));
  rock([2.6, 3.9, 4.2], [-4.2, 1.6, -0.6], 531);
  rock([2.7, 4.3, 4.4], [4.3, 1.7, -0.9], 532, 1);
  rock([5.6, 2.2, 4.3], [0.2, 5.3, -1.1], 533, 0.2);
  rock([5, 4.6, 2.7], [0, 2.2, -3.9], 534, 0.4);
  rock([1.1, 0.8, 0.9], [-2.5, 0.2, 3.6], 535);
  rock([0.8, 0.6, 0.7], [2.9, 0.1, 3.9], 536, 2);
  model.box('soot', [5.4, 4.6, 0.4], [0, -0.3, -1.7], { cell: 4 });
  // Подстилка и обглоданные кости у входа.
  model.sphere('straw', 1.9, [0, -0.1, 0.4], { squash: 0.18, sides: 11, tint: 0.7 });
  for (const [x, z, ry] of [
    [1.4, 3.1, 0.6],
    [-0.8, 3.7, 2.1],
    [0.4, 2.5, 1.3],
  ])
    model.cylinder('bone', [0.08, 0.07, 0.95], [x, -0.36, z], { rx: Math.PI / 2, ry, sides: 6 });
  const random = createRandom(537);
  for (const [center, radius, count] of [
    [[0.2, 7.3, -1], [3.6, 0.45, 2.6], 14],
    [[-4.4, 5.2, -0.4], [1.5, 0.35, 1.8], 6],
  ])
    addCanopy(model, 'bushLeaves', {
      center,
      radius,
      count,
      card: 1.5,
      crown: new Vector3(center[0], center[1] - 2, center[2]),
      random,
    });
  return model;
};

const berryBush = () => {
  const model = new Model('berryBush');
  const random = createRandom(541);
  const crown = new Vector3(0, 0.2, 0);
  addCanopy(model, 'bushLeaves', {
    center: [0, 0.85, 0],
    radius: [1.35, 0.95, 1.25],
    count: 17,
    card: 1.6,
    crown,
    random,
  });
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.39996;
    const up = 0.95 - (i / 26) * 1.1;
    const ring = Math.sqrt(1 - Math.min(1, Math.abs(up)) ** 2) * 1.5;
    model.sphere(
      'fruit',
      0.1 + random() * 0.04,
      [Math.cos(angle) * ring, 0.95 + up * 1.02, Math.sin(angle) * ring],
      { sides: 5, tint: 1.3 },
    );
  }
  return model;
};

/** Старое дерево с пчелиными гнёздами: за мёдом медведи и пришли. */
const beeTree = () => {
  const model = tree('beeTree', 'oakLeaves', {
    seed: 551,
    trunk: 0.85,
    height: 9,
    card: 2.7,
    density: 7,
    crownY: 8,
    bend: 1.5,
    clusters: [
      { at: [0.3, 10.4, 0], radius: [2.4, 1.1, 2.3] },
      { at: [3.4, 8.6, 0.6], radius: [2, 0.9, 1.8] },
      { at: [-3, 9, -0.8], radius: [2.1, 0.9, 1.9] },
    ],
  });
  for (const [x, z, y, size] of [
    [2.7, 0.7, 5.7, 1],
    [-2.3, -0.5, 6.1, 0.8],
    [0.95, 0.9, 3.5, 0.75],
  ]) {
    model.lathe(
      'straw',
      [
        [0.02, -0.75],
        [0.38, -0.6],
        [0.6, -0.15],
        [0.52, 0.35],
        [0.26, 0.68],
        [0.05, 0.8],
      ].map(([r, h]) => [r * size, y + h * size]),
      [x, 0, z],
      { sides: 11, tint: 0.9 },
    );
    model.sphere('soot', 0.13 * size, [x, y - 0.2 * size, z + 0.56 * size], { sides: 6 });
    model.cylinder('gold', [0.03, 0.08, 0.5 * size], [x + 0.05, y - 1.15 * size, z + 0.1], {
      sides: 5,
      tint: 1.4,
    });
    model.cylinder('bark', [0.05, 0.05, 1.7], [x, y + 0.7 * size, z], { sides: 5 });
  }
  return model;
};

export const WINTER = [
  fir,
  iceCrystal,
  mammothBones,
  snowman,
  snowdrift,
  bearCave,
  berryBush,
  beeTree,
];
