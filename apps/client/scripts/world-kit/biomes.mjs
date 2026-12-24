/** Растения и ориентиры, по которым местности диких земель отличаются друг от друга. */
import { SphereGeometry, Vector3 } from 'three';
import { Model, addRidge, addRoof, gridGeometry, transform } from './geometry.mjs';
import { clamp, createRandom, fbm, hash, smoothstep } from './noise.mjs';
import { addCanopy, tree, tuft } from './props.mjs';

const turn = (i, count) => (i / count) * Math.PI * 2;

/** Карточке задаём свет «сверху»: она сливается с землёй, а не темнеет с одной стороны. */
const lightFromAbove = (model, material, shadeAt) => {
  const { normal, position, color } = model.parts.get(material).at(-1).attributes;
  for (let i = 0; i < normal.count; i++) {
    normal.setXYZ(i, 0, 1, 0);
    const light = shadeAt(position.getX(i), position.getY(i), position.getZ(i));
    color.setXYZ(i, light, light, light);
  }
};

// === Покров ===

const tallGrass = () =>
  tuft('tallGrass', 'tallGrassTuft', { cards: 3, size: [1.7, 1.75], spread: 0.7, seed: 411 });
const poppies = () =>
  tuft('poppies', 'poppyTuft', { cards: 3, size: [1.5, 1.05], spread: 0.9, seed: 412 });
const lilies = () =>
  tuft('lilies', 'lilyTuft', { cards: 3, size: [1.4, 1.25], spread: 0.8, seed: 413 });

/** Папоротник: вайи расходятся розеткой и свешиваются к земле. */
const fern = () => {
  const model = new Model('fern');
  for (let i = 0; i < 7; i++) {
    const length = 1.25 + hash(i, 1, 414) * 0.5;
    model.add(
      'fernLeaf',
      gridGeometry(1, 4, (s, t) => ({
        position: [
          (s - 0.5) * 0.75,
          0.05 + Math.sin(t * 2.3) * length * 0.62,
          0.05 + t * length * 0.95,
        ],
        uv: [s, 1 - t],
      })),
      transform(0, 0, 0, 0, turn(i, 7) + hash(i, 2, 414) * 0.5),
    );
    lightFromAbove(model, 'fernLeaf', (x, y, z) => 0.55 + Math.min(0.5, Math.hypot(x, z) * 0.45));
  }
  return model;
};

// === Кабаньи поля ===

/** Грядка пшеницы 4 × 4 м: такие ставятся вплотную. */
const wheat = () => {
  const model = new Model('wheat');
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 3; i++)
      for (const cross of [0.35, -0.35]) {
        const [x, z] = [-1.35 + i * 1.35, -1.5 + row];
        const height = 1.5 + hash(i, row, 421) * 0.3;
        model.add(
          'wheatTuft',
          gridGeometry(1, 1, (s, t) => ({
            position: [(s - 0.5) * 1.6, t * height, 0],
            uv: [s, 1 - t],
          })),
          transform(x + hash(i, row, 422) * 0.2, -0.08, z, 0, cross + hash(row, i, 423) * 0.2),
        );
        lightFromAbove(model, 'wheatTuft', (_x, y) => (y > height / 2 ? 1 : 0.5));
      }
  return model;
};

const pumpkins = () => {
  const model = new Model('pumpkins');
  const pumpkin = (x, z, radius, turnBy) => {
    model.add(
      'pumpkin',
      gridGeometry(20, 8, (s, t) => {
        const angle = -s * Math.PI * 2;
        const rib = 0.88 + 0.12 * Math.abs(Math.sin(angle * 5));
        const ring = Math.sin(t * Math.PI) * radius * rib;
        const dip = t > 0.85 ? (t - 0.85) * 1.2 * radius : 0;
        return {
          position: [
            Math.cos(angle) * ring,
            radius * 0.72 * (1 - Math.cos(t * Math.PI)) - dip,
            Math.sin(angle) * ring,
          ],
          uv: [s, t],
        };
      }),
      transform(x, -0.08, z, 0.08, turnBy, 0.06),
    );
    model.tube(
      'stalk',
      [
        [x, radius * 1.15, z, 0.07],
        [x + 0.05, radius * 1.4, z, 0.05],
        [x + 0.16, radius * 1.5, z + 0.05, 0.05],
      ],
      { sides: 5 },
    );
  };
  pumpkin(-0.9, 0.5, 0.62, 0.3);
  pumpkin(0.75, 0.9, 0.48, 1.1);
  pumpkin(0.55, -0.8, 0.72, 2);
  pumpkin(-0.8, -0.95, 0.4, 0.8);
  const random = createRandom(431);
  addCanopy(model, 'bushLeaves', {
    center: [0, 0.1, 0],
    radius: [1.7, 0.22, 1.7],
    count: 12,
    card: 1,
    crown: new Vector3(0, -2, 0),
    random,
    tilt: 1.3,
  });
  return model;
};

const scarecrow = () => {
  const model = new Model('scarecrow');
  model.cylinder('darkWood', [0.1, 0.08, 3.6], [0, -0.4, 0], { sides: 6 });
  model.cylinder('darkWood', [0.06, 0.06, 3], [0, 2.3 - 1.5, 0], { rz: Math.PI / 2, sides: 6 });
  model.lathe(
    'canvas',
    [
      [0.62, 1.1],
      [0.5, 1.5],
      [0.42, 2.2],
      [0.3, 2.55],
      [0.12, 2.65],
    ],
    undefined,
    { sides: 9 },
  );
  for (const side of [-1, 1]) {
    model.cylinder('canvas', [0.2, 0.26, 1], [side * 0.75, 2.3 - 0.5, 0], {
      rz: (-side * Math.PI) / 2,
      sides: 7,
      tint: 0.9,
    });
    model.sphere('straw', 0.24, [side * 1.4, 2.3, 0], { sides: 7 });
  }
  model.cylinder('clothRed', [0.34, 0.3, 0.2], [0, 2.52, 0], { sides: 9 });
  model.sphere('canvas', 0.34, [0, 3.02, 0], { sides: 9, tint: 1.15 });
  for (const x of [-0.13, 0.13]) model.sphere('soot', 0.05, [x, 3.08, 0.31], { sides: 5 });
  model.lathe(
    'straw',
    [
      [0.95, 3.14],
      [0.4, 3.36],
      [0.06, 3.75],
    ],
    undefined,
    { sides: 11 },
  );
  for (let i = 0; i < 7; i++)
    model.cylinder('straw', [0.05, 0.02, 0.6], [Math.cos(i) * 0.4, 0.65, Math.sin(i) * 0.4], {
      sides: 4,
    });
  return model;
};

// === Ветреные луга и застава ===

/** Высокое полотнище на шесте с перекладиной. */
const banner = (name, cloth) => () => {
  const model = new Model(name);
  model.cylinder('stoneBlocks', [0.55, 0.4, 0.6], [0, -0.25, 0], { sides: 8 });
  model.cylinder('darkWood', [0.13, 0.08, 9], [0, 0, 0], { sides: 7 });
  model.cylinder('darkWood', [0.06, 0.05, 1.9], [0.75, 8.35 - 0.95, 0], {
    rz: -Math.PI / 2,
    sides: 6,
  });
  model.sphere('gold', 0.17, [0, 9.05, 0], { sides: 7 });
  model.add(
    cloth,
    gridGeometry(3, 10, (s, t) => ({
      position: [0.14 + s * 1.45, 2.7 + t * 5.6, Math.sin(t * 5 + s * 1.5) * 0.16 * (1.15 - t)],
      uv: [s, 1 - t],
    })),
  );
  return model;
};

/** Козлы с заострёнными кольями. */
const spikes = () => {
  const model = new Model('spikes');
  model.cylinder('darkWood', [0.2, 0.2, 4.8], [0, 1 - 2.4, 0], { rz: Math.PI / 2, sides: 8 });
  for (let i = 0; i < 9; i++) {
    const x = -2.1 + i * 0.52;
    const lean = i % 2 ? 0.85 : -0.85;
    model.cylinder('darkWood', [0.12, 0.1, 2.8], [x, -0.4, 0], {
      rx: lean,
      sides: 6,
      tint: 0.9 + hash(i, 1, 441) * 0.3,
    });
    const reach = 1.4;
    model.cylinder(
      'darkWood',
      [0.1, 0.01, 0.4],
      [x, 0.8 + Math.cos(lean) * reach, Math.sin(lean) * (reach + 0.18)],
      { rx: lean, sides: 6, tint: 1.3 },
    );
  }
  return model;
};

// === Кедровый лес ===

/** Поваленный ствол с обломками веток. */
const log = () => {
  const model = new Model('log');
  model.tube(
    'bark',
    [
      [-3.6, 0.42, 0.1, 0.62],
      [-1.5, 0.45, -0.05, 0.56],
      [0.8, 0.42, 0.05, 0.5],
      [3.4, 0.34, -0.15, 0.42],
    ],
    { sides: 11 },
  );
  for (const [x, radius, ry] of [
    [-3.61, 0.6, -Math.PI / 2],
    [3.41, 0.41, Math.PI / 2],
  ])
    model.cylinder('planks', [radius, radius, 0.05], [x, x < 0 ? 0.4 : 0.31, x < 0 ? 0.1 : -0.15], {
      rx: Math.PI / 2,
      ry,
      sides: 11,
      tint: 1.15,
    });
  for (const [x, lean, length] of [
    [-1.8, 0.7, 1.5],
    [0.6, -0.9, 1.1],
    [2, 0.4, 0.8],
  ])
    model.cylinder('bark', [0.16, 0.08, length], [x, 0.5, lean * 0.4], { rx: lean, sides: 6 });
  const random = createRandom(451);
  addCanopy(model, 'bushLeaves', {
    center: [-0.6, 0.72, 0],
    radius: [2.4, 0.18, 0.45],
    count: 9,
    card: 0.8,
    crown: new Vector3(0, -2, 0),
    random,
    tilt: 1.4,
  });
  return model;
};

const mushroom = (model, [x, z], size, lean) => {
  const cap = (profile, material, tint) =>
    model.lathe(
      material,
      profile.map(([r, h]) => [r * size, h * size]),
      [x + lean * size, 0, z],
      { sides: 13, tint },
    );
  model.tube(
    'canvas',
    [0, 0.5, 1].map((t) => [x + lean * size * t * t, -0.1 + t * size, z, size * (0.17 - t * 0.05)]),
    { sides: 8, tint: 1.1 },
  );
  cap(
    [
      [0.62, 0.86],
      [0.6, 1],
      [0.44, 1.2],
      [0.2, 1.32],
      [0.01, 1.35],
    ],
    'mushroomCap',
  );
  // Светящаяся изнанка шляпки.
  cap(
    [
      [0.1, 0.98],
      [0.6, 0.87],
    ],
    'spore',
  );
  for (let i = 0; i < 6; i++) {
    const angle = turn(i, 6) + size;
    const ring = i % 2 ? 0.28 : 0.47;
    model.sphere(
      'spore',
      0.055 * size,
      [
        x + lean * size + Math.cos(angle) * ring * size,
        (i % 2 ? 1.29 : 1.17) * size,
        z + Math.sin(angle) * ring * size,
      ],
      { sides: 5, squash: 0.7 },
    );
  }
};

const mushrooms = () => {
  const model = new Model('mushrooms');
  mushroom(model, [0, 0], 1.7, 0.1);
  mushroom(model, [1, 0.5], 1.05, 0.2);
  mushroom(model, [-0.8, 0.7], 0.8, -0.2);
  mushroom(model, [0.3, -0.9], 0.6, 0.1);
  return model;
};

// === Озеро ===

const ellipsoid = (model, material, [w, h, d], matrix, sides = 7) =>
  model.add(material, new SphereGeometry(1, sides, 5).scale(w, h, d), matrix);

/** Кувшинки с лотосом: плавают, поэтому y = 0 — поверхность воды. */
const lotus = () => {
  const model = new Model('lotus');
  for (const [x, z, radius, notch] of [
    [0, 0.2, 0.95, 0.4],
    [1.6, 0.7, 0.75, 2],
    [-1.4, 0.9, 0.8, 4],
    [0.7, -1.3, 0.85, 5.2],
    [-1.1, -1, 0.6, 1.2],
  ])
    model.add(
      'lilyPad',
      gridGeometry(16, 2, (s, t) => {
        const angle = -(0.22 + s * (Math.PI * 2 - 0.44)) + notch;
        const ring = radius * (1 - t);
        return {
          position: [Math.cos(angle) * ring, 0.05 + (1 - t) ** 6 * 0.05, Math.sin(angle) * ring],
          uv: [s, t],
        };
      }),
      transform(x, 0, z),
      0.85 + hash(Math.round(x * 10), 1, 461) * 0.4,
    );
  for (const [x, z, size] of [
    [0.55, 0.3, 1],
    [-0.9, -0.35, 0.7],
  ]) {
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 7; i++) {
        const open = ring ? 0.45 : 0.95;
        const angle = turn(i + ring * 0.5, 7);
        const matrix = transform(x, 0.1, z, open, angle).multiply(transform(0, 0.34 * size, 0));
        ellipsoid(model, 'petal', [0.14 * size, 0.36 * size, 0.045 * size], matrix, 6);
      }
    model.sphere('gold', 0.1 * size, [x, 0.3 * size + 0.05, z], { sides: 6 });
  }
  return model;
};

/** Ива: купол и завеса из свисающих прядей. */
const willow = () => {
  const model = tree('willow', 'willowTop', {
    seed: 471,
    trunk: 0.6,
    height: 7,
    card: 2.8,
    density: 8,
    crownY: 6,
    bend: 1.2,
    clusters: [
      { at: [0, 8.2, 0], radius: [2.8, 1.2, 2.7] },
      { at: [2.2, 7.4, 0.8], radius: [2, 0.9, 1.9] },
      { at: [-2.2, 7.5, -0.6], radius: [2, 0.9, 2] },
    ],
  });
  for (let i = 0; i < 34; i++) {
    const isOuter = i % 3 !== 0;
    const angle = i * 2.39996;
    const ring = isOuter ? 3.3 + hash(i, 1, 472) * 1 : 1.8 + hash(i, 1, 472);
    const length = 4 + hash(i, 2, 472) * 2.2;
    const top = 8 - ring * 0.22 + hash(i, 3, 472) * 0.6;
    model.add(
      'willowLeaves',
      gridGeometry(1, 3, (s, t) => ({
        position: [(s - 0.5) * 2.5, top - t * length, Math.sin((1 - t) * 1.5) * -0.35],
        uv: [s, t],
      })),
      transform(Math.sin(angle) * ring, 0, Math.cos(angle) * ring, 0, angle),
    );
    const { normal, position, color } = model.parts.get('willowLeaves').at(-1).attributes;
    for (let j = 0; j < normal.count; j++) {
      normal.setXYZ(j, Math.sin(angle) * 0.75, 0.65, Math.cos(angle) * 0.75);
      const light = (isOuter ? 0.72 : 0.5) + clamp(position.getY(j) / 9) * 0.35;
      color.setXYZ(j, light, light, light);
    }
  }
  return model;
};

// === Террасы ===

/** Каменный столб, как в горах Чжанцзяцзе: вертикальные трещины, уступы и кустарник на них. */
const spire = () => {
  const model = new Model('spire');
  const height = 17;
  const at = (s, t) => {
    const angle = -s * Math.PI * 2;
    const y = t * height;
    // Борозды идут сверху вниз, ярусы — поперёк.
    const groove = fbm(s, t, 7, 2, 311, 3) - 0.5;
    const grain = fbm(s, t, 14, 12, 316, 4) - 0.5;
    const ledge = Math.abs(((t * 4.2 + fbm(s, t, 3, 2, 319, 2) * 0.8) % 1) - 0.5) - 0.25;
    const slender = 3.5 - 1.5 * t ** 0.7 + 0.35 * Math.sin(t * 9);
    const foot = 1 + 0.35 * (1 - smoothstep(0, 0.12, t));
    const dome = Math.sqrt(1 - smoothstep(0.86, 1.001, t) ** 2);
    const radius = slender * foot * (1 + groove * 0.75 + grain * 0.3 + ledge * 0.32) * dome;
    const lean = Math.sin(t * 2.4) * 0.5;
    return [Math.cos(angle) * radius + lean, y - 0.8, Math.sin(angle) * radius * 0.9];
  };
  const around = 40;
  model.add(
    'rock',
    gridGeometry(around, 44, (s, t) => ({
      // Последний столбец совпадает с первым: иначе по боку идёт щель.
      position: at(s === 1 ? 0 : s, t),
      uv: [s * 5, (t * height) / 4],
    })),
  );
  const random = createRandom(314);
  for (const [t, s, radius, count] of [
    [0.99, 0, [1.7, 0.8, 1.6], 14],
    [0.68, 0.1, [1.1, 0.45, 1], 6],
    [0.44, 0.62, [1.2, 0.45, 1.1], 6],
    [0.3, 0.33, [1.1, 0.4, 1], 5],
  ]) {
    const [x, y, z] = at(s, t);
    addCanopy(model, 'cedarLeaves', {
      center: [x, y + 0.5, z],
      radius,
      count,
      card: 1.8,
      crown: new Vector3(x, y - 1, z),
      random,
    });
  }
  return model;
};

// === Кленовая роща ===

/** Красные ворота над тропой: проход шириной шесть метров. */
const torii = () => {
  const model = new Model('torii');
  for (const x of [-3.7, 3.7]) {
    const lean = (x > 0 ? 1 : -1) * 0.04;
    model.cylinder('soot', [0.56, 0.52, 0.9], [x, -0.3, 0], { sides: 12, tint: 2.5 });
    model.cylinder('vermilion', [0.42, 0.36, 7.2], [x, 0.3, 0], { sides: 12, rz: lean, rings: 4 });
  }
  model.box('vermilion', [8.8, 0.5, 0.36], [0, 5.5, 0], { cell: 1.2 });
  model.box('vermilion', [0.7, 1, 0.3], [0, 6, 0]);
  // Верхняя балка с загнутыми концами.
  const lintel = (material, [length, height, depth], base) =>
    model.tube(
      material,
      Array.from({ length: 11 }, (_, i) => {
        const s = (i / 10) * 2 - 1;
        return [(s * length) / 2, base + Math.abs(s) ** 3 * 0.55, 0, (height + depth) / 4];
      }),
      { sides: 4 },
    );
  lintel('vermilion', [10.4, 0.8, 0.7], 7.2);
  lintel('soot', [11.2, 0.7, 0.8], 7.65);
  model.box('soot', [0.55, 0.75, 0.08], [0, 6.1, 0.17], { tint: 2.5 });
  // Рисовая верёвка с бумажными лентами.
  model.tube(
    'straw',
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return [-3.5 + t * 7, 5.35 - Math.sin(t * Math.PI) * 0.75, 0.32, 0.13];
    }),
    { sides: 7 },
  );
  for (const x of [-2.1, -0.7, 0.7, 2.1])
    for (let i = 0; i < 3; i++)
      model.box(
        'canvas',
        [0.24, 0.34, 0.03],
        [x + (i % 2) * 0.12, 4.35 - i * 0.3 - (Math.abs(x) < 1 ? 0.2 : 0), 0.34],
        { tint: 1.5 },
      );
  return model;
};

// === Шепчущая дубрава ===

/** Дуб-патриарх: вчетверо толще обычного, с корнями и священной верёвкой. */
const ancientOak = () => {
  const model = tree('ancientOak', 'oakLeaves', {
    seed: 481,
    trunk: 2.1,
    height: 17,
    card: 5.4,
    density: 7.5,
    crownY: 15,
    bend: 1.6,
    clusters: [
      { at: [0.5, 23, 0], radius: [6.4, 3, 6] },
      { at: [8, 18.5, 2], radius: [5.6, 2.4, 5] },
      { at: [-7.6, 19.5, 3.4], radius: [5.8, 2.5, 5.2] },
      { at: [1.6, 18, -8.2], radius: [5.8, 2.3, 5.4] },
      { at: [-5.4, 15.5, -6.4], radius: [4.6, 1.9, 4.2] },
      { at: [3.6, 16, 8.4], radius: [5.2, 2.1, 4.8] },
      { at: [-10.5, 14.5, -1], radius: [3.6, 1.5, 3.4] },
      { at: [11, 14.5, -3], radius: [3.6, 1.5, 3.4] },
    ],
  });
  for (let i = 0; i < 9; i++) {
    const angle = turn(i, 9) + hash(i, 1, 482) * 0.5;
    const reach = 5.2 + hash(i, 2, 482) * 2.4;
    const bend = (hash(i, 3, 482) - 0.5) * 0.7;
    model.tube(
      'bark',
      [
        [0.25, 2.8, 0.75],
        [0.42, 1.15, 0.85],
        [0.66, 0.35, 0.58],
        [1, -0.45, 0.2],
      ].map(([t, y, radius]) => [
        Math.cos(angle + bend * t) * reach * t,
        y,
        Math.sin(angle + bend * t) * reach * t,
        radius,
      ]),
      { sides: 8 },
    );
  }
  const ropeAt = (angle) => [
    Math.cos(angle) * 2.35,
    4.6 + Math.sin(angle * 2) * 0.12,
    Math.sin(angle) * 2.35,
  ];
  model.tube(
    'straw',
    Array.from({ length: 25 }, (_, i) => [...ropeAt(turn(i, 24)), 0.24]),
    { sides: 7 },
  );
  for (let i = 0; i < 8; i++) {
    const angle = turn(i, 8);
    const [x, y, z] = ropeAt(angle);
    for (let j = 0; j < 3; j++)
      model.box(
        'canvas',
        [0.42, 0.55, 0.04],
        [x * 1.09 + (j % 2) * 0.12, y - 0.85 - j * 0.5, z * 1.09],
        { ry: Math.PI / 2 - angle, tint: 1.5 },
      );
  }
  return model;
};

// === Старый храм ===

const bump = (x, y, [cx, cy], [w, h], power) =>
  power * Math.exp(-(((x - cx) / w) ** 2) - ((y - cy) / h) ** 2);

/** Полупогребённая голова каменного изваяния: спокойное лицо с закрытыми глазами. */
const stoneHead = () => {
  const model = new Model('stoneHead');
  const pose = transform(0, 2.3, 0, -0.2, 0, 0.22);
  // Сетка гуще спереди: черты лица мельче, чем затылок.
  const columns = 96;
  model.add(
    'plaster',
    gridGeometry(columns, 84, (s, t) => {
      const across = s * 2 - 1;
      const around = Math.sign(across) * Math.abs(across) ** 1.7 * Math.PI;
      const tilt = (t - 0.5) * Math.PI;
      const [x, y, z] = [
        Math.sin(around) * Math.cos(tilt),
        Math.sin(tilt),
        Math.cos(around) * Math.cos(tilt),
      ];
      const front = smoothstep(0.1, 0.45, z);
      const both = (shape) => shape(Math.abs(x));
      const relief =
        // Нос: переносица и крылья.
        bump(x, y, [0, 0.02], [0.07, 0.24], 0.17) +
        bump(x, y, [0, -0.16], [0.12, 0.08], 0.17) +
        both(
          (side) =>
            // Дуга брови, глазница, тяжёлое веко и щель под ним.
            bump(side, y - Math.cos(side * 3.4) * 0.05, [0.32, 0.2], [0.25, 0.045], 0.085) -
            bump(side, y, [0.3, 0.12], [0.2, 0.05], 0.05) +
            bump(side, y, [0.33, 0.03], [0.17, 0.075], 0.1) -
            bump(side, y + Math.cos(side * 4) * 0.03, [0.33, -0.035], [0.18, 0.02], 0.075) +
            bump(side, y, [0.45, -0.2], [0.2, 0.17], 0.06),
        ) +
        // Губы с лёгкой улыбкой и подбородок.
        bump(x, y - x * x * 0.7, [0, -0.36], [0.17, 0.035], 0.1) +
        bump(x, y - x * x * 0.7, [0, -0.46], [0.14, 0.04], 0.11) -
        bump(x, y - x * x * 0.7, [0, -0.41], [0.21, 0.016], 0.08) +
        bump(x, y, [0, -0.68], [0.22, 0.11], 0.1);
      const radius = 2.5 * (1 + front * relief);
      const jaw = 1 - smoothstep(-0.2, -1, y) * 0.12;
      return {
        position: [x * radius * 0.94 * jaw, y * radius * 1.1, z * radius * 0.96],
        uv: [s * 3, t * 2],
      };
    }),
    pose,
    0.62,
  );
  const add = (radius, at, squash = 1, sides = 7) =>
    model.add(
      'plaster',
      new SphereGeometry(radius, sides, 5).scale(1, squash, 1),
      pose.clone().multiply(transform(...at)),
      0.52,
    );
  // Уши и причёска из завитков.
  for (const side of [-1, 1]) {
    add(0.42, [side * 2.38, 0.3, -0.1], 1.7, 9);
    add(0.3, [side * 2.3, -0.8, 0], 1.8, 8);
  }
  for (let row = 0; row < 7; row++) {
    const tilt = 0.42 + row * 0.18;
    const count = Math.max(4, Math.round(24 * Math.cos(tilt)));
    for (let i = 0; i < count; i++) {
      const angle = turn(i + (row % 2) * 0.5, count);
      const isFace = row === 0 && Math.cos(angle) > 0.35;
      if (isFace) continue;
      const ring = 2.52 * Math.cos(tilt);
      add(
        0.27,
        [Math.sin(angle) * ring * 0.95, 2.52 * 1.1 * Math.sin(tilt), Math.cos(angle) * ring * 0.96],
        0.8,
        6,
      );
    }
  }
  add(0.95, [0, 3, -0.15], 0.85, 11);
  const random = createRandom(491);
  addCanopy(model, 'bushLeaves', {
    center: [-0.6, 0.2, -0.3],
    radius: [2.9, 0.5, 2.7],
    count: 16,
    card: 1.3,
    crown: new Vector3(0, -2, 0),
    random,
  });
  return model;
};

/** Каменный фонарь-пагода у воды и вдоль троп. */
const stonePagoda = () => {
  const model = new Model('stonePagoda');
  model.box('stoneBlocks', [2.6, 0.9, 2.6], [0, -0.4, 0]);
  for (let i = 0; i < 4; i++) {
    const width = 1.5 - i * 0.24;
    const y = 0.5 + i * 1.35;
    model.box('carvedStone', [width, 1, width], [0, y, 0]);
    addRoof(model, {
      y: y + 0.95,
      eave: [width + 1.15, width + 1.15],
      inner: [width - 0.2, width - 0.2],
      height: 0.42,
      lift: 0.16,
      material: 'roofGrey',
      ridge: 0.05,
      thickness: 0.12,
      hips: false,
    });
  }
  addRidge(model, { y: 6, length: 0.3, material: 'roofGrey', size: 0.12 });
  model.lathe(
    'carvedStone',
    [
      [0.3, 5.9],
      [0.22, 6.2],
      [0.28, 6.45],
      [0.04, 7.1],
    ],
    undefined,
    { sides: 9 },
  );
  return model;
};

export const BIOMES = [
  tallGrass,
  poppies,
  lilies,
  fern,
  wheat,
  pumpkins,
  scarecrow,
  banner('windBanner', 'bannerBlue'),
  banner('warBanner', 'bannerRed'),
  spikes,
  log,
  mushrooms,
  lotus,
  willow,
  spire,
  torii,
  ancientOak,
  stoneHead,
  stonePagoda,
];
