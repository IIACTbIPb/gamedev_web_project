/** Рыбацкий двор, руины, застава бандитов и растения диких земель. */
import { Vector3 } from 'three';
import {
  Model,
  addGabledRoof,
  addRailing,
  addRidge,
  addRoof,
  gridGeometry,
  transform,
} from './geometry.mjs';
import { createRandom, hash } from './noise.mjs';

/** Соломенная крыша на два ската с толстым свесом. */
const addThatch = (model, { y, length, span, height }) => {
  for (const side of [1, -1]) {
    const slope = (drop, dark) =>
      model.add(
        'straw',
        gridGeometry(8, 5, (s, t) => {
          const across = (1 - t) * (span / 2);
          const sag = Math.sin(s * Math.PI) * -0.18;
          return {
            position: [
              (s - 0.5) * length * side,
              y + height * t ** 0.9 + sag * t - drop,
              across * side,
            ],
            uv: [t * 2.4, (s * length) / 2],
          };
        }),
        undefined,
        dark,
      );
    slope(0, 1);
    model.add(
      'straw',
      gridGeometry(8, 1, (s, t) => ({
        position: [(s - 0.5) * length * side, y - 0.35 * (1 - t), (span / 2) * side],
        uv: [t * 0.3, (s * length) / 2],
      })),
      undefined,
      0.6,
    );
    // Торец: сноп соломы.
    for (const end of [1, -1])
      model.tube(
        'straw',
        Array.from({ length: 6 }, (_, i) => {
          const t = i / 5;
          return [
            (length / 2) * end,
            y + height * t ** 0.9 - 0.12,
            (1 - t) * (span / 2) * side,
            0.24,
          ];
        }),
        { sides: 6, tint: 0.8 },
      );
  }
  model.cylinder(
    'straw',
    [0.32, 0.32, length + 0.5],
    [0, y + height - 0.05 - (length + 0.5) / 2, 0],
    { rz: Math.PI / 2, sides: 8, tint: 0.85 },
  );
  for (let i = 0; i < 5; i++)
    model.box('darkWood', [0.14, 0.9, 1.5], [(i / 4 - 0.5) * (length - 1), y + height - 0.55, 0], {
      rx: i % 2 ? 0.7 : -0.7,
    });
};

const net = (model, matrix, [w, h]) =>
  model.add(
    'net',
    gridGeometry(6, 4, (s, t) => ({
      position: [
        (s - 0.5) * w,
        t * h - Math.sin(s * Math.PI) * 0.35 * (1 - t),
        Math.sin(s * 7) * 0.08,
      ],
      uv: [s * (w / 1.2), (1 - t) * (h / 1.2)],
    })),
    matrix,
  );

const fisherHouse = () => {
  const model = new Model('fisherHouse');
  // Сваи и помост с крыльцом.
  for (const x of [-4.8, -1.6, 1.6, 4.8])
    for (const z of [-3.6, 0, 3.6, 7.2])
      model.cylinder('darkWood', [0.26, 0.22, 2.2], [x, -1.4, z], { sides: 7 });
  model.box('planks', [11, 0.25, 8.4], [0, 0.65, 0]);
  model.box('planks', [9.4, 0.22, 3.8], [0, 0.65, 6]);
  for (let step = 0; step < 2; step++)
    model.box('planks', [2.6, 0.16, 0.6], [0, 0.42 - step * 0.28, 8.1 + step * 0.5]);
  // Бревенчатые стены.
  for (let i = 0; i < 11; i++) {
    const y = 0.9 + i * 0.36;
    for (const z of [-3.7, 3.7])
      model.cylinder('darkWood', [0.2, 0.2, 10], [0, y + 0.18 - 5, z], {
        rz: Math.PI / 2,
        sides: 7,
        tint: 0.9 + (i % 2) * 0.2,
      });
    for (const x of [-4.8, 4.8])
      model.cylinder('darkWood', [0.2, 0.2, 8], [x, y + 0.18 - 4, 0], {
        rx: Math.PI / 2,
        sides: 7,
        tint: 0.9 + ((i + 1) % 2) * 0.2,
      });
  }
  model.box('planks', [9.4, 3.9, 7.2], [0, 0.9, 0], { tint: 0.5 });
  model.panel('door', [2, 3.1], [-1.4, 0.95, 3.94]);
  model.panel('lattice', [1.7, 1.5], [2.4, 2.1, 3.94]);
  model.panel('lattice', [1.7, 1.5], [5.03, 2.1, 0], Math.PI / 2);
  // Фронтоны.
  for (const side of [1, -1])
    model.add(
      'planks',
      gridGeometry(6, 1, (s, t) => {
        const z = (s * 2 - 1) * 4;
        return {
          position: [4.7 * side, 4.8 + t * 3.4 * (1 - Math.abs(s * 2 - 1)), -z * side],
          uv: [z / 3, t],
        };
      }),
      undefined,
      0.85,
    );
  addThatch(model, { y: 4.7, length: 12.4, span: 11.2, height: 4 });
  // Навес крыльца.
  for (const x of [-4.4, 4.4])
    model.cylinder('darkWood', [0.16, 0.14, 3.2], [x, 0.8, 7.6], { sides: 7 });
  model.box('straw', [9.8, 0.24, 3.4], [0, 4.1, 6.4], { rx: 0.2 });
  // Снасти на стене и бочка на крыльце.
  net(model, transform(-3.6, 1.4, 8.02, 0, 0.1), [3.2, 2.6]);
  model.lathe(
    'planks',
    [
      [0.42, 0],
      [0.52, 0.5],
      [0.42, 1.1],
      [0, 1.1],
    ],
    [3.8, 0.87, 5.2],
    { sides: 11 },
  );
  for (const [x, lean] of [
    [3.1, 0.2],
    [3.4, 0.28],
  ])
    model.cylinder('darkWood', [0.05, 0.02, 4.6], [x, 0.9, 4.5], { sides: 5, rx: -lean });
  model.sphere('glow', 0.28, [-3, 3.6, 7.4], { sides: 8 });
  return model;
};

const pier = () => {
  const model = new Model('pier');
  const deck = (width, from, to) => {
    const count = Math.round((to - from) / 0.62);
    for (let i = 0; i < count; i++) {
      const z = from + ((i + 0.5) * (to - from)) / count;
      const wobble = hash(i, width, 5) - 0.5;
      model.box('planks', [width + wobble * 0.3, 0.14, 0.56], [wobble * 0.12, 0.01, z], {
        ry: wobble * 0.03,
        tint: 0.85 + hash(i, 3, 6) * 0.3,
      });
    }
    for (const x of [-width / 2 + 0.4, width / 2 - 0.4])
      model.box('darkWood', [0.24, 0.26, to - from], [x, -0.25, (from + to) / 2]);
  };
  deck(4.4, -9.2, 10);
  deck(9, -14, -9.2);
  for (const [x, z, top] of [
    [-2, 8, 1],
    [2, 8, 1],
    [-2, 2, 0.2],
    [2, 2, 1.2],
    [-2, -4, 1.2],
    [2, -4, 0.2],
    [-4.3, -9.6, 1.3],
    [4.3, -9.6, 1.3],
    [-4.3, -13.7, 1.3],
    [4.3, -13.7, 1.3],
    [0, -13.7, 0.2],
  ])
    model.cylinder('darkWood', [0.24, 0.2, 6 + top], [x, -6, z], { sides: 7 });
  // Канат между сваями.
  const rope = (a, b) =>
    model.tube(
      'straw',
      Array.from({ length: 6 }, (_, i) => {
        const t = i / 5;
        return [
          a[0] + (b[0] - a[0]) * t,
          1 - Math.sin(t * Math.PI) * 0.35,
          a[1] + (b[1] - a[1]) * t,
          0.05,
        ];
      }),
      { sides: 5 },
    );
  rope([-4.3, -9.6], [-4.3, -13.7]);
  rope([4.3, -9.6], [4.3, -13.7]);
  model.box('planks', [1.8, 0.5, 0.6], [-3, 0.14, -10.4]);
  model.lathe(
    'planks',
    [
      [0.32, 0],
      [0.4, 0.3],
      [0.34, 0.6],
      [0, 0.5],
    ],
    [3.4, 0.14, -10.4],
    { sides: 10 },
  );
  return model;
};

const boat = () => {
  const model = new Model('boat');
  const hull = (inset) =>
    gridGeometry(14, 8, (s, t) => {
      const z = (s - 0.5) * 6.4;
      const taper = Math.sqrt(Math.max(0, 1 - Math.abs(s * 2 - 1) ** 2.4));
      const angle = (t - 0.5) * Math.PI;
      const lift = Math.abs(s * 2 - 1) ** 3 * 0.55;
      const half = (1.05 - inset) * taper + 0.02;
      return {
        position: [Math.sin(angle) * half, 0.95 - Math.cos(angle) * (0.95 - inset) + lift, z],
        uv: [t * 2, z / 3],
      };
    });
  model.add('planks', hull(0), undefined, 0.8);
  const inner = hull(0.1);
  const index = inner.index.array;
  for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  inner.computeVertexNormals();
  model.add('planks', inner, undefined, 0.6);
  for (const z of [-1.3, 1]) model.box('planks', [1.8, 0.1, 0.45], [0, 0.62, z]);
  for (const side of [1, -1])
    model.tube(
      'darkWood',
      Array.from({ length: 9 }, (_, i) => {
        const s = i / 8;
        return [
          Math.sqrt(Math.max(0, 1 - Math.abs(s * 2 - 1) ** 2.4)) * 1.05 * side,
          0.97 + Math.abs(s * 2 - 1) ** 3 * 0.55,
          (s - 0.5) * 6.4,
          0.07,
        ];
      }),
      { sides: 5 },
    );
  model.cylinder('darkWood', [0.05, 0.05, 3.6], [0.3, -0.9, 0.2], { rx: 1.4, sides: 5 });
  return model;
};

const fishRack = () => {
  const model = new Model('fishRack');
  for (const x of [-2.2, 2.2])
    for (const lean of [-0.22, 0.22])
      model.cylinder('darkWood', [0.09, 0.07, 2.9], [x, -0.1, 0], { sides: 6, rx: lean });
  for (const y of [1.5, 2.5])
    model.cylinder('darkWood', [0.06, 0.06, 4.8], [0, y - 2.4, 0], { rz: Math.PI / 2, sides: 6 });
  for (let i = 0; i < 16; i++) {
    const y = i % 2 ? 1.5 : 2.5;
    const x = -2 + Math.floor(i / 2) * 0.55 + 0.1;
    const size = 0.8 + hash(i, 1, 9) * 0.4;
    model.lathe(
      'fish',
      [
        [0.02, 0],
        [0.1, 0.12],
        [0.13, 0.32],
        [0.05, 0.58],
        [0.13, 0.7],
        [0, 0.66],
      ].map(([r, h]) => [r * size, h * size]),
      [x, y - 0.72 * size, 0],
      { sides: 6 },
    );
  }
  return model;
};

const flutedColumn = (model, height) => {
  model.box('carvedStone', [2, 0.5, 2], [0, -0.3, 0]);
  model.cylinder('carvedStone', [0.82, 0.78, 0.4], [0, 0.2, 0], { sides: 12 });
  model.cylinder('carvedStone', [0.68, 0.58, height], [0, 0.5, 0], {
    sides: 12,
    rings: 5,
    smooth: false,
  });
};

const templeColumn = () => {
  const model = new Model('templeColumn');
  flutedColumn(model, 6.6);
  model.box('carvedStone', [1.7, 0.45, 1.7], [0, 7.1, 0], { ry: 0.05 });
  model.box('stoneBlocks', [3.4, 0.7, 1.1], [0.7, 7.5, 0], { ry: 0.08, rz: -0.03 });
  return model;
};

const brokenColumn = () => {
  const model = new Model('brokenColumn');
  flutedColumn(model, 2.2);
  model.cylinder('carvedStone', [0.6, 0.35, 0.5], [0.1, 2.6, 0], {
    sides: 9,
    rz: 0.4,
    smooth: false,
  });
  model.cylinder('carvedStone', [0.6, 0.58, 2.8], [2.3, -0.85, 0.8], {
    sides: 12,
    rx: Math.PI / 2,
    ry: 0.7,
    smooth: false,
  });
  return model;
};

const ruinWall = () => {
  const model = new Model('ruinWall');
  const heights = [3.9, 4.2, 3.4, 2.2, 2.7, 1.5, 0.9];
  heights.forEach((height, i) =>
    model.box('stoneBlocks', [1.08, height + 1, 1.3], [-3.2 + i * 1.06, -1, 0], { tint: 0.9 }),
  );
  for (const [x, z, size] of [
    [2.6, 1.3, 0.8],
    [1.2, 1.5, 0.55],
    [3.5, -1.2, 0.65],
  ])
    model.box('stoneBlocks', [size * 1.4, size, size], [x, -0.15, z], { ry: x, rz: 0.2 });
  return model;
};

const templeGate = () => {
  const model = new Model('templeGate');
  for (const x of [-4.6, 4.6]) {
    model.box('stoneBlocks', [2.2, 1.4, 2.4], [x, -0.4, 0]);
    model.cylinder('carvedStone', [0.85, 0.72, 7.4], [x, 1, 0], { sides: 12, rings: 5 });
  }
  model.box('carvedStone', [12.6, 1, 1.4], [0, 8.2, 0]);
  model.box('carvedStone', [10, 0.7, 1], [0, 6.5, 0]);
  model.box('stoneBlocks', [2.2, 1.1, 0.8], [0, 7.2, 0]);
  addRoof(model, {
    y: 9.2,
    eave: [15.4, 4.6],
    inner: [11, 0],
    height: 1.7,
    lift: 1,
    material: 'roofGrey',
    ridge: 0.2,
  });
  addRidge(model, { y: 10.9, length: 11.2, material: 'roofGrey', size: 0.28 });
  return model;
};

const stele = () => {
  const model = new Model('stele');
  model.box('stoneBlocks', [2.6, 0.7, 1.7], [0, -0.3, 0]);
  model.box('carvedStone', [1.7, 3.4, 0.6], [0, 0.4, 0], { rz: 0.03 });
  model.cylinder('carvedStone', [0.86, 0.86, 0.62], [-0.05, 3.5, 0], {
    rx: Math.PI / 2,
    sides: 16,
  });
  for (let i = 0; i < 5; i++)
    model.box('soot', [0.95 - (i % 2) * 0.2, 0.09, 0.05], [0, 1.1 + i * 0.5, 0.3], { tint: 6 });
  return model;
};

/** Каменный лев-страж. */
const guardian = () => {
  const model = new Model('guardian');
  const stone = 'carvedStone';
  model.box('stoneBlocks', [2.4, 1.3, 3], [0, -0.3, 0]);
  model.sphere(stone, 0.85, [0, 1.6, -0.55], { squash: 0.95, sides: 12 });
  model.lathe(
    stone,
    [
      [0.85, 0],
      [0.8, 0.8],
      [0.62, 1.7],
      [0.4, 2],
    ],
    [0, 1.1, 0.1],
    { sides: 12 },
  );
  model.sphere(stone, 0.72, [0, 3.35, 0.45], { sides: 12 });
  model.box(stone, [0.62, 0.45, 0.5], [0, 2.95, 1]);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    model.sphere(stone, 0.27, [Math.cos(angle) * 0.66, 3.35 + Math.sin(angle) * 0.62, 0.2], {
      sides: 7,
    });
  }
  for (const x of [-0.5, 0.5]) {
    model.cylinder(stone, [0.26, 0.22, 1.5], [x, 1, 0.85], { sides: 8 });
    model.sphere(stone, 0.3, [x, 1.12, 1.1], { squash: 0.7, sides: 8 });
    model.sphere(stone, 0.45, [x * 1.4, 1.3, -0.5], { sides: 8 });
    model.sphere(stone, 0.17, [x * 0.9, 4, 0.4], { sides: 6 });
  }
  return model;
};

const shrine = () => {
  const model = new Model('shrine');
  model.box('stoneBlocks', [3.4, 0.9, 3], [0, -0.4, 0]);
  model.box('timber', [2.2, 2, 1.8], [0, 0.5, -0.2]);
  model.box('soot', [1.3, 1.2, 0.1], [0, 0.95, 0.72]);
  model.sphere('gold', 0.3, [0, 1.35, 0.74], { sides: 8 });
  model.box('gold', [0.8, 0.14, 0.4], [0, 0.95, 0.85]);
  for (const x of [-0.95, 0.95])
    model.cylinder('timber', [0.12, 0.12, 2.2], [x, 0.4, 1], { sides: 7 });
  addGabledRoof(model, { y: 2.5, eave: [4.2, 3.8], height: 1.9, lift: 0.5, material: 'roofGrey' });
  for (const x of [-0.55, 0.55])
    model.cylinder('glow', [0.06, 0.05, 0.3], [x, 0.5, 1.15], { sides: 5 });
  model.box('clothRed', [0.5, 0.05, 1.2], [0, 0.48, 1.3]);
  return model;
};

const watchtower = () => {
  const model = new Model('watchtower');
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      model.cylinder('darkWood', [0.3, 0.22, 9.6], [x * 2, -0.6, z * 2], {
        sides: 7,
        rx: -z * 0.03,
        rz: x * 0.03,
      });
  for (const y of [1.6, 5]) {
    for (const side of [-1, 1]) {
      model.box('darkWood', [5, 0.18, 0.18], [0, y + 1.6, side * 2], { rz: 0.62 * side });
      model.box('darkWood', [0.18, 0.18, 5], [side * 2, y + 1.6, 0], { rx: 0.62 * side });
    }
  }
  model.box('planks', [5.2, 0.2, 5.2], [0, 7.6, 0]);
  addRailing(model, { y: 7.8, size: [5, 5], h: 1.2, material: 'darkWood' });
  for (const x of [-2.1, 2.1])
    for (const z of [-2.1, 2.1])
      model.cylinder('darkWood', [0.13, 0.12, 2.8], [x, 7.7, z], { sides: 6 });
  addRoof(model, {
    y: 10.3,
    eave: [6.6, 6.6],
    inner: [0.3, 0.3],
    height: 2.4,
    lift: 0.3,
    material: 'straw',
    hips: false,
  });
  for (let i = 0; i < 14; i++) model.box('darkWood', [1, 0.1, 0.12], [0, 0.4 + i * 0.54, 2.45]);
  for (const x of [-0.5, 0.5]) model.box('darkWood', [0.12, 8, 0.12], [x, 0, 2.45]);
  model.add(
    'clothRed',
    gridGeometry(6, 4, (s, t) => ({
      position: [s * 1.9, 11.4 + t * 1.2, Math.sin(s * 5) * 0.2],
      uv: [s, t],
    })),
  );
  model.cylinder('darkWood', [0.07, 0.05, 2.6], [0, 10.4, 0], { sides: 5 });
  return model;
};

const palisade = () => {
  const model = new Model('palisade');
  for (let i = 0; i < 11; i++) {
    const x = -2.4 + i * 0.48;
    const height = 3.9 + (hash(i, 1, 31) - 0.5) * 0.8;
    const lean = (hash(i, 2, 31) - 0.5) * 0.06;
    model.cylinder('darkWood', [0.26, 0.23, height], [x, -0.6, 0], {
      sides: 7,
      rz: lean,
      tint: 0.85 + hash(i, 3, 31) * 0.35,
    });
    model.cylinder('darkWood', [0.23, 0.02, 0.6], [x - lean * height * 0.5, height - 0.6, 0], {
      sides: 7,
      tint: 1.25,
    });
  }
  for (const y of [0.9, 2.5]) model.box('darkWood', [5.1, 0.2, 0.18], [0, y, -0.28]);
  return model;
};

const tent = () => {
  const model = new Model('tent');
  for (const side of [1, -1])
    model.add(
      'felt',
      gridGeometry(5, 5, (s, t) => ({
        position: [
          (1 - t) * 2.5 * side,
          t * 3.2 - Math.sin(t * Math.PI) * 0.25,
          (s - 0.5) * 5.4 * -side,
        ],
        uv: [s * 1.4, 0.1 + t * 0.5],
      })),
      undefined,
      0.8,
    );
  model.add(
    'felt',
    gridGeometry(6, 1, (s, t) => ({
      position: [(0.5 - s) * 5, t * 3.2 * (1 - Math.abs(s * 2 - 1)), -2.6],
      uv: [s, t * 0.5],
    })),
    undefined,
    0.6,
  );
  for (const side of [1, -1])
    model.add(
      'felt',
      gridGeometry(3, 1, (s, t) => {
        const x = (0.5 + s * 2) * side;
        return {
          position:
            side > 0
              ? [x, t * 3.2 * (1 - Math.abs(x) / 2.5), 2.55]
              : [-2.5 + s * 2, t * 3.2 * (s * 0.8), 2.55],
          uv: [s, t * 0.5],
        };
      }),
      undefined,
      0.75,
    );
  model.cylinder('darkWood', [0.1, 0.1, 6.4], [0, 0, 0], { rx: Math.PI / 2, sides: 6, tint: 0.9 });
  for (const z of [-2.9, 2.9])
    for (const side of [1, -1])
      model.cylinder('darkWood', [0.1, 0.07, 4.4], [side * 0.9, -0.3, z], {
        sides: 6,
        rz: side * 0.42,
      });
  return model;
};

const campfire = () => {
  const model = new Model('campfire');
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    model.sphere('rock', 0.27, [Math.cos(angle) * 0.95, 0.06, Math.sin(angle) * 0.95], {
      squash: 0.75,
      sides: 6,
    });
  }
  for (let i = 0; i < 5; i++)
    model.cylinder('darkWood', [0.11, 0.08, 1.5], [0, 0, 0], {
      sides: 6,
      rx: 0.75,
      ry: (i / 5) * Math.PI * 2,
      tint: 0.6,
    });
  for (const [x, z, h] of [
    [0, 0, 1.3],
    [0.22, 0.12, 0.9],
    [-0.18, 0.16, 0.8],
  ])
    model.lathe(
      'ember',
      [
        [0.2, 0],
        [0.24, 0.2],
        [0.12, 0.6],
        [0.01, 1],
      ].map(([r, y]) => [r, y * h]),
      [x, 0.12, z],
      { sides: 7 },
    );
  return model;
};

const leafCards = (model, material, points, { size, random, light = 1 }) => {
  for (const [x, y, z] of points) {
    const scale = size * (0.8 + random() * 0.5);
    model.add(
      material,
      gridGeometry(1, 1, (s, t) => ({
        position: [(s - 0.5) * scale, (t - 0.5) * scale, 0],
        uv: [s, 1 - t],
      })),
      transform(x, y, z, (random() - 0.5) * 0.9, random() * 6.28, (random() - 0.5) * 0.9),
    );
    const { position, normal, color } = model.parts.get(material).at(-1).attributes;
    const vertex = new Vector3();
    for (let i = 0; i < position.count; i++) {
      vertex
        .fromBufferAttribute(position, i)
        .sub(new Vector3(0, y - 2.5, 0))
        .normalize();
      normal.setXYZ(i, vertex.x, vertex.y, vertex.z);
      const shade = light * (0.75 + random() * 0.1);
      color.setXYZ(i, shade, shade, shade);
    }
  }
};

/** Куст бамбука: коленчатые стебли и лёгкая листва наверху. */
const bamboo = () => {
  const model = new Model('bamboo');
  const random = createRandom(501);
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    const [x, z] = [Math.cos(angle) * (0.2 + i * 0.11), Math.sin(angle) * (0.2 + i * 0.11)];
    const height = 9 + random() * 5;
    const lean = 0.5 + random() * 1.3;
    const at = (t) => [
      x + Math.cos(angle) * lean * t * t,
      -0.2 + height * t,
      z + Math.sin(angle) * lean * t * t,
    ];
    const joints = 8;
    for (let j = 0; j < joints; j++) {
      const [a, b] = [at(j / joints), at((j + 1) / joints)];
      const radius = 0.15 * (1 - (j / joints) * 0.6);
      model.tube(
        'stalk',
        [
          [...a, radius * 1.15],
          [...a.map((v, k) => v + (b[k] - v) * 0.12), radius],
          [...b, radius * 0.95],
        ],
        { sides: 6, tint: 0.85 + random() * 0.3 },
      );
    }
    for (const t of [0.55, 0.68, 0.8, 0.9, 1]) {
      const [lx, ly, lz] = at(t);
      leaves.push([lx + (random() - 0.5) * 1.2, ly, lz + (random() - 0.5) * 1.2]);
    }
  }
  leafCards(model, 'bambooLeaves', leaves, { size: 2.3, random });
  return model;
};

const deadTree = () => {
  const model = new Model('deadTree');
  const random = createRandom(502);
  const branch = (start, direction, length, radius, depth) => {
    const points = [];
    const at = new Vector3(...start);
    const heading = new Vector3(...direction).normalize();
    for (let i = 0; i <= 4; i++) {
      points.push([at.x, at.y, at.z, radius * (1 - (i / 4) * 0.7)]);
      heading
        .add(new Vector3((random() - 0.5) * 0.55, random() * 0.18, (random() - 0.5) * 0.55))
        .normalize();
      at.addScaledVector(heading, length / 4);
    }
    model.tube('bark', points, { sides: depth > 0 ? 7 : 4, tint: 0.95 });
    if (depth === 0) return;
    for (let i = 0; i < 3 + depth; i++) {
      const [x, y, z, r] = points[2 + (i % 3)];
      const angle = random() * Math.PI * 2;
      branch(
        [x, y, z],
        [Math.cos(angle), 0.55 + random() * 0.5, Math.sin(angle)],
        length * 0.52,
        r * 0.6,
        depth - 1,
      );
    }
  };
  branch([0, -0.4, 0], [0.05, 1, 0.02], 7.5, 0.45, 2);
  return model;
};

const stump = () => {
  const model = new Model('stump');
  model.cylinder('bark', [0.8, 0.62, 1.1], [0, -0.25, 0], { sides: 11 });
  model.cylinder('planks', [0.6, 0.6, 0.04], [0, 0.84, 0], { sides: 11, tint: 1.2 });
  for (let i = 0; i < 5; i++) {
    const angle = i * 1.3;
    model.tube(
      'bark',
      [
        [Math.cos(angle) * 0.5, 0.25, Math.sin(angle) * 0.5, 0.22],
        [Math.cos(angle) * 1.05, 0.02, Math.sin(angle) * 1.05, 0.14],
        [Math.cos(angle) * 1.5, -0.2, Math.sin(angle) * 1.5, 0.06],
      ],
      { sides: 5 },
    );
  }
  return model;
};

export const WILDS = [
  fisherHouse,
  pier,
  boat,
  fishRack,
  templeColumn,
  brokenColumn,
  ruinWall,
  templeGate,
  stele,
  guardian,
  shrine,
  watchtower,
  palisade,
  tent,
  campfire,
  bamboo,
  deadTree,
  stump,
];
