import { IcosahedronGeometry, Vector3 } from 'three';
import { Model, addRoof, gridGeometry, transform } from './geometry.mjs';
import { createRandom, fbm, hash } from './noise.mjs';

const fence = () => {
  const model = new Model('fence');
  for (const x of [-2.5, 0])
    model.cylinder('darkWood', [0.16, 0.12, 2.1], [x, -0.3, 0], { sides: 6, rz: 0.04 });
  model.box('darkWood', [5.2, 0.16, 0.14], [0, 1.35, 0.05], { rz: 0.015 });
  model.box('darkWood', [5.2, 0.16, 0.14], [0, 0.72, -0.04], { rz: -0.02 });
  return model;
};

/** Столб с гроздью жёлтых фонарей. */
const lamp = () => {
  const model = new Model('lamp');
  model.cylinder('stoneBlocks', [0.6, 0.5, 0.4], [0, -0.1, 0], { sides: 8 });
  for (let i = 0; i < 10; i++)
    model.cylinder(i % 2 ? 'canvas' : 'timber', [0.15, 0.15, 0.46], [0, 0.3 + i * 0.46, 0], {
      sides: 7,
    });
  model.box('darkWood', [1.9, 0.12, 0.12], [0, 4.7, 0]);
  model.box('darkWood', [0.12, 0.12, 1.9], [0, 4.7, 0]);
  for (const [x, y, z] of [
    [0.95, 4.35, 0],
    [-0.95, 4.35, 0],
    [0, 4.35, 0.95],
    [0, 4.35, -0.95],
    [0.45, 5.15, 0.45],
    [-0.45, 5.15, -0.45],
    [0, 5.55, 0],
  ]) {
    model.sphere('glow', 0.36, [x, y, z], { squash: 0.85, sides: 9 });
    model.cylinder('gold', [0.14, 0.14, 0.1], [x, y + 0.27, z], { sides: 6 });
  }
  return model;
};

const lantern = () => {
  const model = new Model('lantern');
  model.box('carvedStone', [1.3, 0.5, 1.3], [0, -0.2, 0]);
  model.cylinder('carvedStone', [0.32, 0.26, 1.4], [0, 0.3, 0], { sides: 8 });
  model.box('carvedStone', [1, 0.22, 1], [0, 1.7, 0]);
  model.box('glow', [0.6, 0.6, 0.6], [0, 1.92, 0]);
  for (const x of [-0.36, 0.36])
    for (const z of [-0.36, 0.36]) model.box('carvedStone', [0.16, 0.65, 0.16], [x, 1.9, z]);
  addRoof(model, {
    y: 2.5,
    eave: [1.6, 1.6],
    inner: [0.15, 0.15],
    height: 0.65,
    lift: 0.2,
    material: 'roofGrey',
    ridge: 0.06,
    thickness: 0.12,
  });
  model.sphere('carvedStone', 0.16, [0, 3.22, 0], { sides: 7 });
  return model;
};

/** Резной деревянный столб-страж. */
const totem = () => {
  const model = new Model('totem');
  model.cylinder('stoneBlocks', [0.9, 0.8, 0.5], [0, -0.2, 0], { sides: 9 });
  model.lathe(
    'darkWood',
    [
      [0.55, 0.2],
      [0.5, 2.2],
      [0.62, 2.4],
      [0.62, 2.7],
      [0.48, 2.9],
      [0.46, 4.4],
      [0.62, 4.7],
      [0.7, 5.6],
      [0.6, 6.4],
      [0.35, 6.9],
      [0.1, 7.2],
    ],
    undefined,
    { sides: 10 },
  );
  model.box('darkWood', [0.3, 0.5, 0.5], [0, 5.1, 0.7], { rx: 0.3 });
  for (const x of [-0.28, 0.28]) model.sphere('gold', 0.14, [x, 5.75, 0.58], { sides: 6 });
  model.box('timber', [1.1, 0.2, 0.2], [0, 4.85, 0.62]);
  for (const y of [1, 3.6]) model.cylinder('timber', [0.6, 0.6, 0.25], [0, y, 0], { sides: 10 });
  for (const x of [-1, 1])
    model.box('darkWood', [1.2, 0.35, 0.22], [x * 0.95, 6, 0], { rz: x * 0.5 });
  return model;
};

const signpost = () => {
  const model = new Model('signpost');
  model.cylinder('darkWood', [0.15, 0.12, 3.6], [0, -0.3, 0], { sides: 7 });
  model.box('planks', [1.9, 0.5, 0.12], [0.35, 2.5, 0.14], { rz: 0.04 });
  model.box('planks', [1.5, 0.45, 0.12], [-0.3, 1.9, 0.14], { rz: -0.06, ry: 0.3 });
  return model;
};

const well = () => {
  const model = new Model('well');
  model.lathe(
    'stoneBlocks',
    [
      [1.6, -0.3],
      [1.5, 1.2],
      [1.6, 1.3],
      [1.15, 1.35],
      [1.1, 0.3],
    ],
    undefined,
    { sides: 14 },
  );
  model.cylinder('soot', [1.12, 1.12, 0.05], [0, 0.4, 0], { sides: 14 });
  for (const x of [-1.45, 1.45])
    model.cylinder('timber', [0.16, 0.14, 3.6], [x, 0, 0], { sides: 7 });
  model.cylinder('darkWood', [0.14, 0.14, 2.9], [0, 1.4, 0], { rz: Math.PI / 2, sides: 8 });
  model.cylinder('straw', [0.24, 0.24, 1], [0, 2.35, 0], { rz: Math.PI / 2, sides: 8 });
  model.cylinder('planks', [0.28, 0.34, 0.5], [0.2, 1.35, 0.2], { sides: 9 });
  addRoof(model, {
    y: 3.5,
    eave: [4.4, 3.4],
    inner: [2.6, 0],
    height: 1.2,
    lift: 0.4,
    ridge: 0.12,
    material: 'roofGrey',
    thickness: 0.18,
  });
  return model;
};

const stall = () => {
  const model = new Model('stall');
  for (const x of [-2.7, 2.7]) {
    model.cylinder('darkWood', [0.13, 0.12, 4], [x, 0, 1.6], { sides: 6 });
    model.cylinder('darkWood', [0.13, 0.12, 3.4], [x, 0, -1], { sides: 6 });
  }
  model.box('planks', [5, 0.16, 1.9], [0, 1.4, 0.6]);
  model.box('planks', [4.8, 1.4, 0.12], [0, 0, 1.4]);
  model.box('planks', [0.12, 1.4, 1.5], [-2.35, 0, 0.6]);
  model.box('planks', [0.12, 1.4, 1.5], [2.35, 0, 0.6]);
  // Полосатый тент.
  for (let i = 0; i < 8; i++)
    model.add(
      i % 2 ? 'canvas' : 'clothRed',
      gridGeometry(1, 5, (s, t) => ({
        position: [
          -3.1 + (i + s) * 0.775,
          3.95 - t * 0.62 - Math.sin(t * Math.PI) * 0.16,
          2.2 - t * 3.6,
        ],
        uv: [s, t],
      })),
    );
  const random = createRandom(77);
  for (let i = 0; i < 16; i++)
    model.sphere(
      i % 3 ? 'fruit' : 'gold',
      0.17 + random() * 0.06,
      [-1.9 + (i % 8) * 0.28, 1.72, 0.3 + Math.floor(i / 8) * 0.34],
      { sides: 6 },
    );
  for (const x of [0.9, 1.7])
    model.lathe(
      'clay',
      [
        [0.2, 0],
        [0.34, 0.3],
        [0.3, 0.6],
        [0.16, 0.75],
        [0.2, 0.85],
      ],
      [x, 1.56, 0.6],
      { sides: 9 },
    );
  return model;
};

const wheel = (model, [x, y, z], radius) => {
  model.cylinder('darkWood', [radius, radius, 0.16], [x, y - 0.08, z], {
    rz: Math.PI / 2,
    sides: 14,
    tint: 0.8,
  });
  model.cylinder('planks', [radius * 0.82, radius * 0.82, 0.18], [x, y - 0.09, z], {
    rz: Math.PI / 2,
    sides: 14,
  });
  model.cylinder('iron', [0.14, 0.14, 0.34], [x, y - 0.17, z], { rz: Math.PI / 2, sides: 8 });
};

const cart = () => {
  const model = new Model('cart');
  model.box('planks', [1.9, 0.16, 3], [0, 0.95, 0]);
  for (const x of [-0.95, 0.95]) model.box('planks', [0.1, 0.6, 3], [x, 1.05, 0]);
  model.box('planks', [1.9, 0.6, 0.1], [0, 1.05, -1.5]);
  for (const x of [-0.7, 0.7])
    model.box('darkWood', [0.13, 0.13, 2.6], [x, 0.85, 2.5], { rx: 0.18 });
  for (const x of [-1.12, 1.12]) wheel(model, [x, 0.8, -0.2], 0.8);
  model.sphere('straw', 1.05, [0, 1.25, -0.3], { squash: 0.55, sides: 10 });
  return model;
};

const crate = (model, size, [x, y, z], ry) => {
  model.box('planks', [size, size, size], [x, y, z], { ry });
  for (const level of [0, size - 0.12])
    model.box('darkWood', [size + 0.08, 0.12, size + 0.08], [x, y + level, z], { ry });
};

const crates = () => {
  const model = new Model('crates');
  crate(model, 1.2, [-0.65, 0, 0], 0.1);
  crate(model, 1, [0.65, 0, 0.2], -0.2);
  crate(model, 0.8, [-0.4, 1.2, 0.05], 0.5);
  model.sphere('straw', 0.5, [0.75, 0.05, -0.8], { squash: 0.8, sides: 8 });
  return model;
};

const barrels = () => {
  const model = new Model('barrels');
  for (const [x, z] of [
    [-0.6, 0],
    [0.6, 0.15],
    [0.05, -0.85],
  ]) {
    model.lathe(
      'planks',
      [
        [0.42, 0],
        [0.54, 0.45],
        [0.55, 0.8],
        [0.43, 1.3],
        [0.36, 1.3],
        [0.34, 1.22],
        [0, 1.22],
      ],
      [x, 0, z],
      { sides: 12 },
    );
    for (const y of [0.22, 0.98])
      model.lathe(
        'iron',
        [
          [0.51, y],
          [0.55, y + 0.02],
          [0.55, y + 0.12],
          [0.5, y + 0.14],
        ],
        [x, 0, z],
        { sides: 12 },
      );
  }
  return model;
};

const haystack = () => {
  const model = new Model('haystack');
  model.lathe(
    'straw',
    [
      [1.9, -0.2],
      [2.05, 0.6],
      [1.7, 1.7],
      [0.95, 2.7],
      [0.15, 3.2],
    ],
    undefined,
    { sides: 13 },
  );
  model.cylinder('darkWood', [0.08, 0.06, 0.9], [0, 2.9, 0], { sides: 5 });
  return model;
};

const pedestal = () => {
  const model = new Model('pedestal');
  model.box('stoneBlocks', [5.4, 0.8, 5.4], [0, -0.3, 0]);
  model.box('carvedStone', [4.4, 0.7, 4.4], [0, 0.5, 0]);
  model.box('carvedStone', [4.8, 0.25, 4.8], [0, 1.2, 0]);
  return model;
};

/** Глыба: сфера, срезанная случайными плоскостями и смятая шумом. */
export const stone = (name, { size, cuts, seed, sink }) => {
  const geometry = new IcosahedronGeometry(1, 5);
  const position = geometry.attributes.position;
  const random = createRandom(seed);
  const planes = Array.from({ length: cuts }, () => ({
    normal: new Vector3(random() * 2 - 1, random() * 1.5 - 0.5, random() * 2 - 1).normalize(),
    offset: 0.55 + random() * 0.3,
  }));
  const vertex = new Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    for (const { normal, offset } of planes) {
      const excess = vertex.dot(normal) - offset;
      if (excess > 0) vertex.addScaledVector(normal, -excess * 0.92);
    }
    const bump = fbm((vertex.x + 2) / 4, (vertex.y + vertex.z + 4) / 8, 6, 6, seed, 4) - 0.5;
    vertex.multiplyScalar(1 + bump * 0.22);
    position.setXYZ(i, vertex.x * size[0], vertex.y * size[1], vertex.z * size[2]);
  }
  geometry.computeVertexNormals();
  const uv = geometry.attributes.uv;
  const normal = geometry.attributes.normal;
  for (let i = 0; i < uv.count; i += 3) {
    // Развёртка по общей для треугольника стороне, чтобы не рвать рисунок внутри него.
    const axis = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    for (let j = i; j < i + 3; j++) {
      const [x, y, z] = [position.getX(j), position.getY(j), position.getZ(j)];
      if (axis[0] > axis[1] && axis[0] > axis[2]) uv.setXY(j, z / 4, y / 4);
      else if (axis[1] > axis[2]) uv.setXY(j, x / 4, z / 4);
      else uv.setXY(j, x / 4, y / 4);
    }
  }
  return new Model(name).add('rock', geometry, transform(0, sink, 0));
};

/** Крона: облака из карточек с ветками. Нормали смотрят от центра, поэтому свет ложится объёмно. */
export const addCanopy = (
  model,
  material,
  { center, radius: [rx, ry, rz], count, card, crown, random, tilt = 0.9 },
) => {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + random() * 0.5;
    const up = 1 - ((i + 0.5) / count) * 1.75;
    const ring = Math.sqrt(Math.max(0, 1 - up * up));
    const depth = 0.72 + random() * 0.3;
    const at = new Vector3(
      center[0] + Math.cos(angle) * ring * rx * depth,
      center[1] + up * ry * depth,
      center[2] + Math.sin(angle) * ring * rz * depth,
    );
    const size = card * (0.8 + random() * 0.45);
    const geometry = gridGeometry(1, 1, (s, t) => ({
      position: [(s - 0.5) * size, (t - 0.5) * size, 0],
      uv: [s, 1 - t],
    }));
    const matrix = transform(
      at.x,
      at.y,
      at.z,
      -tilt * (0.6 + random() * 0.7),
      Math.PI / 2 - angle + (random() - 0.5),
      random() * 6.28,
    );
    model.add(material, geometry, matrix);
    const added = model.parts.get(material).at(-1);
    const { position, normal, color } = added.attributes;
    const vertex = new Vector3();
    for (let j = 0; j < position.count; j++) {
      vertex.fromBufferAttribute(position, j).sub(crown);
      const height = (position.getY(j) - (center[1] - ry)) / (ry * 2);
      vertex.y *= 1.3;
      vertex.normalize();
      normal.setXYZ(j, vertex.x, vertex.y, vertex.z);
      const light = 0.62 + Math.min(1, Math.max(0, height)) * 0.43;
      color.setXYZ(j, light, light, light);
    }
  }
};

export const tree = (
  name,
  material,
  { seed, trunk, height, clusters, card, density, crownY, bend = 0.6 },
) => {
  const model = new Model(name);
  const random = createRandom(seed);
  const wobble = () => (random() - 0.5) * bend;
  const spine = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const flare = i === 0 ? 1.7 : 1;
    return [
      t * wobble() * 2,
      -0.5 + t * (height + 0.5),
      t * wobble() * 2,
      trunk * flare * (1 - t * 0.72),
    ];
  });
  model.tube('bark', spine, { sides: 8 });
  const crown = new Vector3(0, crownY, 0);
  for (const { at, radius } of clusters) {
    // Ветка от ствола к облаку листвы.
    const startIndex = Math.max(1, Math.min(5, Math.floor((at[1] / height) * 4.4)));
    const [sx, sy, sz] = spine[startIndex];
    if (Math.hypot(at[0], at[2]) > 0.8)
      model.tube(
        'bark',
        [0, 0.35, 0.7, 1].map((t) => [
          sx + (at[0] - sx) * t,
          sy + (at[1] - sy) * (t * 0.6 + t * t * 0.4),
          sz + (at[2] - sz) * t,
          trunk * 0.42 * (1 - t * 0.75),
        ]),
        { sides: 5 },
      );
    addCanopy(model, material, {
      center: at,
      radius,
      count: Math.round(density * radius[0]),
      card,
      crown,
      random,
    });
  }
  return model;
};

const oak = () =>
  tree('oak', 'oakLeaves', {
    seed: 201,
    trunk: 0.55,
    height: 8.5,
    card: 3.1,
    density: 9,
    crownY: 7,
    clusters: [
      { at: [0.3, 10.2, 0.2], radius: [2.9, 1.5, 2.7] },
      { at: [3.3, 8.2, 0.9], radius: [2.6, 1.25, 2.3] },
      { at: [-3, 8.7, 1.5], radius: [2.7, 1.3, 2.4] },
      { at: [0.6, 8, -3.4], radius: [2.6, 1.2, 2.5] },
      { at: [-1.6, 6.9, -2.9], radius: [1.9, 0.9, 1.7] },
      { at: [1.4, 7, 3.6], radius: [2.3, 1.05, 2] },
    ],
  });

const cedar = () =>
  tree('cedar', 'cedarLeaves', {
    seed: 202,
    trunk: 0.5,
    height: 13,
    card: 3,
    density: 8.5,
    crownY: 9,
    bend: 0.9,
    clusters: [
      { at: [0, 14, 0], radius: [2, 1, 1.9] },
      { at: [1.8, 12, 0.6], radius: [2.3, 0.8, 2] },
      { at: [-2, 11, -0.7], radius: [2.5, 0.8, 2.2] },
      { at: [0.8, 9.6, 2.6], radius: [2.7, 0.8, 2.3] },
      { at: [2.9, 8.4, -1.5], radius: [2.7, 0.8, 2.5] },
      { at: [-3.3, 7.6, 1.2], radius: [2.8, 0.8, 2.4] },
      { at: [-0.6, 6.6, -3.4], radius: [2.5, 0.7, 2.2] },
    ],
  });

const maple = () =>
  tree('maple', 'mapleLeaves', {
    seed: 203,
    trunk: 0.36,
    height: 6,
    card: 2.6,
    density: 10,
    crownY: 5,
    clusters: [
      { at: [0, 7.4, 0], radius: [2.2, 1.3, 2.1] },
      { at: [2, 6, 0.8], radius: [1.9, 1, 1.7] },
      { at: [-1.9, 6.2, 0.7], radius: [1.9, 1, 1.8] },
      { at: [0.2, 5.8, -2.1], radius: [1.9, 1, 1.7] },
    ],
  });

const bush = () => {
  const model = new Model('bush');
  const random = createRandom(204);
  const crown = new Vector3(0, 0.2, 0);
  addCanopy(model, 'bushLeaves', {
    center: [0, 0.7, 0],
    radius: [1.2, 0.8, 1.1],
    count: 14,
    card: 1.7,
    crown,
    random,
  });
  addCanopy(model, 'bushLeaves', {
    center: [0.9, 0.5, 0.5],
    radius: [0.7, 0.5, 0.7],
    count: 7,
    card: 1.3,
    crown,
    random,
  });
  return model;
};

/** Пучок травы: перекрещённые карточки со светом «сверху», чтобы сливались с лугом. */
export const tuft = (name, material, { cards, size: [w, h], spread, seed }) => {
  const model = new Model(name);
  for (let i = 0; i < cards; i++) {
    const angle = (i / cards) * Math.PI + hash(i, 1, seed) * 0.5;
    const geometry = gridGeometry(1, 1, (s, t) => ({
      position: [(s - 0.5) * w, t * h, t * t * 0.25],
      normal: [0, 1, 0],
      uv: [s, 1 - t],
    }));
    const [x, z] = [(hash(i, 2, seed) - 0.5) * spread, (hash(i, 3, seed) - 0.5) * spread];
    model.add(material, geometry, transform(x, -0.05, z, 0, angle));
    const added = model.parts.get(material).at(-1);
    const { normal, position, color } = added.attributes;
    for (let j = 0; j < normal.count; j++) {
      normal.setXYZ(j, 0, 1, 0);
      const light = position.getY(j) > h / 2 ? 1 : 0.6;
      color.setXYZ(j, light, light, light);
    }
  }
  return model;
};

const reeds = () => tuft('reeds', 'reedTuft', { cards: 4, size: [2, 2.6], spread: 1.2, seed: 403 });
const boulder = () => stone('boulder', { size: [1.6, 1.35, 1.4], cuts: 9, seed: 301, sink: 0.35 });
const crag = () => stone('crag', { size: [3.1, 3.3, 2.7], cuts: 20, seed: 302, sink: 0.9 });
const flowers = () =>
  tuft('flowers', 'flowerTuft', { cards: 5, size: [1.6, 1.3], spread: 1.4, seed: 401 });
const grass = () =>
  tuft('grass', 'grassTuft', { cards: 3, size: [1.5, 0.85], spread: 0.5, seed: 402 });

export const PROPS = [
  fence,
  lamp,
  lantern,
  totem,
  signpost,
  well,
  stall,
  cart,
  crates,
  barrels,
  haystack,
  pedestal,
  boulder,
  crag,
  oak,
  cedar,
  maple,
  reeds,
  bush,
  flowers,
  grass,
];

/** Растения и мелочь не затеняем: у листвы свет уже задан, а у остального теней почти нет. */
export const WITHOUT_SHADING = new Set([
  'oak',
  'cedar',
  'maple',
  'bush',
  'flowers',
  'grass',
  'reeds',
  'bamboo',
  'deadTree',
  'stump',
  'tallGrass',
  'poppies',
  'lilies',
  'fern',
  'wheat',
  'lotus',
  'willow',
  'ancientOak',
  'fir',
  'snowdrift',
  'berryBush',
  'beeTree',
]);
