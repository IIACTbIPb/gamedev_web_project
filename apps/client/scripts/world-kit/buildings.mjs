import {
  Model,
  addGabledRoof,
  addRailing,
  addRidge,
  addRoof,
  addStorey,
  gridGeometry,
  transform,
} from './geometry.mjs';

const GREY = 'roofGrey';

const pagoda = () => {
  const model = new Model('pagoda');
  model.box('stoneBlocks', [21, 1.6, 21], [0, -0.2, 0]);
  model.box('carvedStone', [21.6, 0.3, 21.6], [0, 1.2, 0], { cell: 3 });
  for (let step = 0; step < 4; step++)
    model.box('carvedStone', [6, 1.4 - step * 0.35, 0.6], [0, 0, 10.9 + step * 0.55]);
  addRailing(model, { y: 1.5, size: [20.4, 20.4], material: 'carvedStone', h: 1.2 });

  const tiers = [
    { size: 15.5, h: 6.2, eave: 22, roof: 3 },
    { size: 12.4, h: 4.8, eave: 18.4, roof: 2.7 },
    { size: 9.4, h: 4.4, eave: 15, roof: 6.6 },
  ];
  let y = 1.4;
  tiers.forEach(({ size, h, eave, roof }, index) => {
    if (index > 0) {
      model.box('timber', [size + 2, 0.35, size + 2], [0, y - 0.1, 0]);
      addRailing(model, { y: y + 0.2, size: [size + 1.8, size + 1.8] });
    }
    addStorey(model, { y, size: [size, size], h, back: 'doors', bay: 3.1, column: 0.32 });
    y += h;
    const next = tiers[index + 1];
    addRoof(model, {
      y: y - 0.25,
      eave: [eave, eave],
      inner: next ? [next.size, next.size] : [0.5, 0.5],
      height: roof,
      lift: 1.4,
      ridge: 0.3,
    });
    y += roof - (next ? 0.5 : 0.4);
  });
  model.lathe(
    'carvedStone',
    [
      [0.9, 0],
      [1, 0.4],
      [0.5, 0.7],
      [0.75, 1.2],
      [0.75, 1.6],
      [0.3, 2],
      [0.45, 2.5],
      [0.12, 3],
      [0.02, 4.4],
    ],
    [0, y - 0.2, 0],
    { sides: 10 },
  );
  return model;
};

const hall = () => {
  const model = new Model('hall');
  model.box('stoneBlocks', [24, 1.2, 16], [0, -0.2, 0]);
  model.box('carvedStone', [24.4, 0.22, 16.4], [0, 0.85, 0], { cell: 3 });
  for (let step = 0; step < 3; step++)
    model.box('carvedStone', [7, 1 - step * 0.33, 0.6], [0, 0, 8.4 + step * 0.55]);
  addStorey(model, { y: 1, size: [20.5, 12], h: 5.4, bay: 3.4, column: 0.32 });
  addRoof(model, { y: 6.2, eave: [26, 17.5], inner: [17.4, 9], height: 2.5, lift: 1.1 });
  addStorey(model, { y: 8.4, size: [17, 8.6], h: 3.4, front: 'windows', bay: 2.9 });
  addGabledRoof(model, { y: 11.6, eave: [22.4, 14], height: 5.6, lift: 1.2 });
  return model;
};

const inn = () => {
  const model = new Model('inn');
  model.box('stoneBlocks', [13.6, 0.9, 11.1], [-3.5, -0.4, 0]);
  addStorey(model, { y: 0.4, size: [12.6, 10], h: 4.8, at: [-3.5, 0], bay: 3.2 });
  // Второй этаж нависает над первым.
  model.box('timber', [13.6, 0.4, 11], [-3.5, 5.1, 0]);
  const upper = new Model('upper');
  addStorey(upper, { y: 5.5, size: [11.4, 8.8], h: 3.6, front: 'windows', bay: 2.9 });
  addRailing(upper, { y: 5.5, size: [13.2, 10.6] });
  addGabledRoof(upper, { y: 8.9, eave: [16.4, 13.6], height: 5, lift: 1 });
  model.merge(upper, transform(-3.5, 0, 0));
  // Боковая пристройка.
  model.box('stoneBlocks', [8.4, 0.9, 9.2], [7, -0.4, 0.5]);
  addStorey(model, { y: 0.4, size: [7.8, 8.6], h: 4, at: [7, 0.5], front: 'windows', bay: 2.7 });
  const annex = new Model('annex');
  addGabledRoof(annex, { y: 4.2, eave: [12.4, 11.6], height: 4, lift: 0.7 });
  model.merge(annex, transform(7, 0, 0.5, 0, Math.PI / 2));
  return model;
};

const shop = () => {
  const model = new Model('shop');
  model.box('stoneBlocks', [12.8, 0.8, 9.2], [0, -0.4, 0]);
  addStorey(model, { y: 0.3, size: [12, 8.4], h: 4.6, bay: 3, back: 'plain' });
  addGabledRoof(model, { y: 4.7, eave: [16.6, 13], height: 5.2, lift: 1, material: GREY });
  // Навес над прилавком.
  for (const x of [-5.6, 0, 5.6]) model.cylinder('timber', [0.2, 0.18, 4], [x, 0, 7], { sides: 8 });
  model.box('timber', [12, 0.25, 0.25], [0, 3.8, 7]);
  model.box('planks', [12.8, 0.14, 3.6], [0, 4.1, 5.9], { rx: 0.13 });
  model.box('planks', [4.6, 0.16, 1.3], [-2.8, 1.35, 6.4]);
  for (const x of [-4.8, -0.9]) model.box('darkWood', [0.2, 1.35, 1.1], [x, 0, 6.4]);
  // Вывеска на кронштейне.
  model.box('darkWood', [0.14, 0.14, 1.6], [3.8, 4.6, 8]);
  model.box('timber', [0.14, 1.5, 1.1], [3.8, 3, 8.1]);
  model.box('gold', [0.18, 0.5, 0.5], [3.8, 3.5, 8.1], { rx: Math.PI / 4 });
  return model;
};

const smithy = () => {
  const model = new Model('smithy');
  model.box('stoneBlocks', [10, 1.1, 9], [1, -0.4, 0]);
  addStorey(model, { y: 0.5, size: [9.2, 8], h: 4.2, at: [1, 0], back: 'plain' });
  const roof = new Model('roof');
  addGabledRoof(roof, { y: 4.5, eave: [13, 12], height: 5, lift: 0.8 });
  model.merge(roof, transform(1, 0, 0));
  // Большая печная труба из грубого камня.
  model.cylinder('stoneBlocks', [2, 1.35, 9], [-5.4, -0.5, 0.5], { sides: 12, rings: 5 });
  model.cylinder('stoneBlocks', [1.35, 1.15, 6], [-5.4, 8.5, 0.5], { sides: 12, rings: 3 });
  model.cylinder('stoneBlocks', [1.5, 1.5, 0.7], [-5.4, 14.2, 0.5], { sides: 12 });
  model.cylinder('soot', [0.9, 0.9, 0.05], [-5.4, 14.9, 0.5], { sides: 12 });
  // Навес с горном.
  for (const x of [-1.8, 4.6])
    model.cylinder('darkWood', [0.18, 0.16, 3.4], [x, 0, 7], { sides: 7 });
  model.box('planks', [8, 0.14, 3.6], [1.4, 3.5, 5.6], { rx: 0.16 });
  model.box('stoneBlocks', [1.8, 1.2, 1.4], [-0.4, 0, 5.6]);
  model.box('ember', [1.2, 0.08, 0.9], [-0.4, 1.2, 5.6]);
  model.cylinder('darkWood', [0.5, 0.42, 0.9], [2.8, 0, 6], { sides: 9 });
  model.box('iron', [0.5, 0.4, 1.2], [2.8, 0.9, 6]);
  return model;
};

const pavilion = () => {
  const model = new Model('pavilion');
  model.box('stoneBlocks', [13, 1.2, 13], [0, -0.2, 0]);
  model.box('carvedStone', [13.4, 0.22, 13.4], [0, 0.88, 0], { cell: 3 });
  for (let step = 0; step < 3; step++)
    model.box('carvedStone', [4.4, 1 - step * 0.33, 0.6], [0, 0, 6.9 + step * 0.55]);
  addStorey(model, { y: 1, size: [9.4, 9.4], h: 4.4, back: 'doors', sides: 'doors' });
  addRoof(model, { y: 5.2, eave: [15.6, 15.6], inner: [7.2, 7.2], height: 2.4, lift: 1.1 });
  addStorey(model, { y: 7.2, size: [7, 7], h: 2.6, front: 'windows', bay: 2.4 });
  addRoof(model, { y: 9.6, eave: [11.8, 11.8], inner: [0.4, 0.4], height: 4.2, lift: 1.1 });
  model.lathe(
    'gold',
    [
      [0.45, 0],
      [0.55, 0.3],
      [0.2, 0.6],
      [0.42, 1],
      [0.05, 1.8],
    ],
    [0, 13.6, 0],
    { sides: 9 },
  );
  return model;
};

const windmill = () => {
  const model = new Model('windmill');
  model.lathe(
    'stoneBlocks',
    [
      [5.6, -0.6],
      [5.5, 0.8],
      [5, 1],
      [4.9, 1],
    ],
    undefined,
    { sides: 18 },
  );
  model.lathe(
    'plaster',
    [
      [4.9, 0.9],
      [4.75, 3],
      [4.6, 5.6],
      [4.25, 9],
      [3.9, 13],
      [3.55, 17],
    ],
    undefined,
    { sides: 18 },
  );
  model.lathe(
    'timber',
    [
      [4.75, 6],
      [4.85, 6],
      [4.85, 6.5],
      [4.6, 6.5],
    ],
    undefined,
    { sides: 18 },
  );
  // Круговой навес над входом.
  model.lathe(
    'darkWood',
    [
      [4.4, 6.5],
      [7.3, 5.05],
    ].reverse(),
    [0, -0.25, 0],
    { sides: 18, tint: 0.55 },
  );
  model.lathe(
    GREY,
    [
      [7.4, 5],
      [6, 5.7],
      [4.4, 7],
    ],
    undefined,
    { sides: 18 },
  );
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.35;
    model.cylinder('timber', [0.18, 0.16, 5.4], [Math.sin(angle) * 6.7, 0, Math.cos(angle) * 6.7], {
      sides: 7,
    });
  }
  model.panel('door', [2.8, 3.8], [0, 0.9, 5.02]);
  for (const angle of [Math.PI / 2, Math.PI, -Math.PI / 2])
    model.panel(
      'lattice',
      [1.7, 1.7],
      [Math.sin(angle) * 4.42, 9.6, Math.cos(angle) * 4.42],
      angle,
    );
  model.lathe(
    'timber',
    [
      [3.55, 16.6],
      [3.9, 16.8],
      [3.9, 17.3],
      [3.4, 17.4],
    ],
    undefined,
    { sides: 18 },
  );
  model.lathe(
    'darkWood',
    [
      [3.4, 17.2],
      [4.6, 16.9],
    ].reverse(),
    undefined,
    { sides: 18, tint: 0.5 },
  );
  model.lathe(
    GREY,
    [
      [4.7, 17],
      [3.4, 18.2],
      [1.7, 20.4],
      [0.1, 23],
    ],
    undefined,
    { sides: 18 },
  );
  model.cylinder('darkWood', [0.4, 0.4, 5], [0, 12.5, 3.6], { rx: Math.PI / 2, sides: 8 });

  // Крылья — отдельная вращающаяся часть.
  const rotor = new Model('windmillRotor');
  rotor.cylinder('timber', [1.1, 1.1, 0.7], [0, -0.35, 0], { rx: Math.PI / 2, sides: 14 });
  rotor.cylinder('gold', [0.7, 0.5, 0.35], [0, -0.17, 0.5], { rx: Math.PI / 2, sides: 14 });
  for (let i = 0; i < 6; i++) {
    const blade = new Model('blade');
    blade.box('darkWood', [0.24, 11.4, 0.2], [0, 0.6, 0]);
    blade.box('darkWood', [2.9, 0.14, 0.12], [0.6, 11.7, 0]);
    blade.box('darkWood', [1.7, 0.14, 0.12], [0.3, 3.2, 0]);
    blade.add(
      'sail',
      gridGeometry(4, 6, (s, t) => {
        const width = 1.5 + t * 1.4;
        return {
          position: [-0.45 + (s - 0.2) * width, 3.2 + t * 8.5, 0.12 + Math.sin(s * Math.PI) * 0.3],
          uv: [s, t * 2],
        };
      }),
    );
    rotor.merge(blade, transform(0, 0, 0, 0, 0, (i / 6) * Math.PI * 2));
  }
  model.children.push({ model: rotor, at: [0, 15, 6.4] });
  return model;
};

const yurt = () => {
  const model = new Model('yurt');
  model.lathe(
    'felt',
    [
      [4.5, -0.3],
      [4.6, 1.2],
      [4.5, 2.9],
    ],
    undefined,
    { sides: 20, repeat: 6 },
  );
  model.lathe(
    'felt',
    [
      [4.9, 2.7],
      [3.4, 3.9],
      [1.9, 4.7],
      [0.9, 5],
    ],
    undefined,
    { sides: 20, repeat: 6, tint: 0.92 },
  );
  model.lathe(
    'darkWood',
    [
      [0.95, 4.9],
      [1.05, 5.05],
      [0.9, 5.3],
      [0.1, 5.35],
    ],
    undefined,
    { sides: 12 },
  );
  model.lathe(
    'timber',
    [
      [4.62, 0.9],
      [4.72, 0.95],
      [4.72, 1.1],
      [4.6, 1.15],
    ],
    undefined,
    { sides: 20 },
  );
  model.lathe(
    'timber',
    [
      [4.52, 2.45],
      [4.64, 2.5],
      [4.64, 2.65],
      [4.5, 2.7],
    ],
    undefined,
    { sides: 20 },
  );
  model.box('timber', [2.6, 3.2, 0.5], [0, 0, 4.5]);
  model.panel('door', [2, 2.8], [0, 0.1, 4.77]);
  return model;
};

/** Каменный пайфан: четыре резных столба и ступенчатые черепичные крыши. */
const gateStone = () => {
  const model = new Model('gateStone');
  const heights = { 12.5: 10.2, 5: 13 };
  for (const x of [-12.5, -5, 5, 12.5]) {
    const h = heights[Math.abs(x)];
    model.box('carvedStone', [2.6, 1.6, 3], [x, -0.5, 0]);
    model.box('carvedStone', [2.1, 0.9, 2.5], [x, 1.1, 0]);
    model.box('carvedStone', [1.5, h, 1.7], [x, 0, 0]);
    model.box('carvedStone', [1.9, 0.35, 2.1], [x, h * 0.55, 0]);
  }
  const bay = (center, width, bottom, roofY, eave) => {
    model.box('carvedStone', [width, 0.9, 1.1], [center, bottom, 0]);
    model.box('stoneBlocks', [width, roofY - bottom - 1.9, 0.6], [center, bottom + 0.9, 0], {
      tint: 0.9,
    });
    model.box('carvedStone', [width, 0.9, 1.2], [center, roofY - 1, 0]);
    const panels = Math.round(width / 2.2);
    for (let i = 0; i < panels; i++)
      for (const side of [1, -1])
        model.box(
          'carvedStone',
          [width / panels - 0.35, roofY - bottom - 2.3, 0.1],
          [center - width / 2 + ((i + 0.5) * width) / panels, bottom + 1.1, 0.34 * side],
          { tint: 0.75 },
        );
    for (let i = 0; i <= Math.round(width); i++)
      model.box(
        'timber',
        [0.3, 0.45, 2.4],
        [center - width / 2 + i * (width / Math.round(width)), roofY - 0.15, 0],
        { tint: 0.8 },
      );
    const roof = new Model('roof');
    addRoof(roof, {
      y: roofY + 0.3,
      eave: [eave, 4.6],
      inner: [eave * 0.72, 0],
      height: 1.9,
      lift: 0.7,
      ridge: 0.2,
    });
    addRidge(roof, { y: roofY + 2.2, length: eave * 0.74, size: 0.26 });
    model.merge(roof, transform(center, 0, 0));
  };
  bay(-8.75, 6, 6.6, 10, 8.6);
  bay(8.75, 6, 6.6, 10, 8.6);
  bay(0, 8.5, 8.4, 13, 12.6);
  // Крайние скаты за столбами.
  for (const side of [-1, 1]) {
    const roof = new Model('roof');
    addRoof(roof, {
      y: 8.2,
      eave: [3.6, 3.8],
      inner: [1.4, 0],
      height: 1.3,
      lift: 0.5,
      ridge: 0.16,
    });
    model.merge(roof, transform(side * 13.9, 0, 0));
  }
  return model;
};

/** Деревянные ворота с серой черепицей. */
const gateWood = () => {
  const model = new Model('gateWood');
  const heights = { 9.5: 8, 3.6: 10.6 };
  for (const x of [-9.5, -3.6, 3.6, 9.5]) {
    const h = heights[Math.abs(x)];
    model.box('stoneBlocks', [1.8, 2, 2.4], [x, -0.4, 0]);
    model.cylinder('timber', [0.52, 0.48, h], [x, 0.5, 0], { sides: 12, rings: 3 });
    for (const z of [-1.5, 1.5])
      model.box('darkWood', [0.28, 5, 0.28], [x, 0.5, z * 0.9], { rx: z > 0 ? 0.22 : -0.22 });
  }
  const bay = (center, width, bottom, roofY, eave) => {
    model.box('timber', [width, 0.6, 0.7], [center, bottom, 0]);
    model.box('planks', [width, roofY - bottom - 1.1, 0.3], [center, bottom + 0.6, 0], {
      tint: 0.8,
    });
    model.box('timber', [width, 0.6, 0.8], [center, roofY - 0.6, 0]);
    for (let i = 0; i <= Math.round(width / 1.1); i++)
      model.box(
        'darkWood',
        [0.28, 0.4, 3],
        [center - width / 2 + i * (width / Math.round(width / 1.1)), roofY - 0.1, 0],
      );
    const roof = new Model('roof');
    addRoof(roof, {
      y: roofY + 0.25,
      eave: [eave, 5.6],
      inner: [eave * 0.76, 0],
      height: 2.2,
      lift: 0.8,
      material: GREY,
    });
    addRidge(roof, { y: roofY + 2.45, length: eave * 0.78, material: GREY, size: 0.28 });
    model.merge(roof, transform(center, 0, 0));
  };
  bay(-6.5, 5.4, 5.6, 8.2, 9);
  bay(6.5, 5.4, 5.6, 8.2, 9);
  bay(0, 6.8, 7, 11, 11);
  return model;
};

const wallCap = (model, length, y) => {
  const roof = new Model('cap');
  for (const side of [1, -1])
    roof.add(
      GREY,
      gridGeometry(4, 2, (s, t) => ({
        position: [(s - 0.5) * length * side, y + t * 0.75 + t * t * 0.25, (1 - t) * 1.15 * side],
        uv: [(s * length) / 2.6, (-t * 1.6) / 2.6],
      })),
    );
  roof.box('darkWood', [length, 0.15, 2], [0, y - 0.08, 0], { tint: 0.6 });
  roof.box(GREY, [length, 0.35, 0.4], [0, y + 0.85, 0], { cell: 4, tint: 0.85 });
  model.merge(roof);
};

const wall = () => {
  const model = new Model('wall');
  model.box('stoneBlocks', [8.1, 3, 1.4], [0, -1.6, 0]);
  model.box('plaster', [8.1, 3, 1.1], [0, 1.4, 0], { tint: 0.92 });
  model.box('stoneBlocks', [0.9, 6, 1.5], [-4, -1.6, 0]);
  wallCap(model, 8.1, 4.4);
  return model;
};

const wallTower = () => {
  const model = new Model('wallTower');
  model.box('stoneBlocks', [2.6, 7.2, 2.6], [0, -1.6, 0]);
  addRoof(model, {
    y: 5.6,
    eave: [4.2, 4.2],
    inner: [0.2, 0.2],
    height: 2,
    lift: 0.6,
    material: GREY,
    ridge: 0.18,
  });
  return model;
};

const wallGate = () => {
  const model = new Model('wallGate');
  for (const x of [-5.2, 5.2]) {
    model.box('stoneBlocks', [2.6, 7.4, 3], [x, -0.8, 0]);
    model.cylinder('timber', [0.4, 0.38, 6.6], [x - Math.sign(x) * 1.6, 0, 0], { sides: 10 });
    // Распахнутые створки.
    model.box('timber', [0.22, 5.4, 3.2], [x - Math.sign(x) * 1.5, 0.1, -1.9], {
      ry: Math.sign(x) * 0.25,
    });
  }
  model.box('timber', [10, 0.9, 1.3], [0, 5.8, 0]);
  model.box('gold', [3.4, 0.9, 0.12], [0, 5.8, 0.72]);
  addGabledRoof(model, { y: 6.6, eave: [16, 7], height: 3.6, lift: 0.9 });
  return model;
};

/** Плоский каменный мост с арками и резными перилами вдоль z. */
const bridge = () => {
  const model = new Model('bridge');
  const length = 36;
  model.box('cobbleDeck', [8.4, 0.5, length], [0, -0.5, 0], { cell: 3 });
  // Бока с тремя арками.
  for (const side of [1, -1]) {
    const arch = gridGeometry(48, 3, (s, t) => {
      const z = (s - 0.5) * length;
      const local = Math.abs(((((z + 5.5) % 11) + 11) % 11) - 5.5);
      const opening = local < 4.4 ? Math.sqrt(1 - (local / 4.4) ** 2) * 2.9 : 0;
      const isSpan = Math.abs(z) < 16;
      const bottom = isSpan ? -4.6 + opening : -4.6;
      const y = -0.25 + (bottom + 0.25) * (1 - t);
      return { position: [4.35 * side, y, -z * side], uv: [z / 4, y / 4] };
    });
    model.add('stoneBlocks', arch, undefined, 0.9);
    model.box('carvedStone', [0.7, 0.4, length], [side * 4.35, -0.2, 0], { cell: 3 });
    for (let i = 0; i <= 12; i++) {
      const z = -length / 2 + 0.4 + (i * (length - 0.8)) / 12;
      model.box('carvedStone', [0.55, 1.5, 0.55], [side * 4.35, 0, z]);
      model.sphere('carvedStone', 0.33, [side * 4.35, 1.7, z], { sides: 8 });
      if (i < 12)
        model.box('carvedStone', [0.24, 0.85, 2.4], [side * 4.35, 0.25, z + (length - 0.8) / 24], {
          tint: 0.92,
        });
      if (i < 12)
        model.box('carvedStone', [0.36, 0.2, 2.5], [side * 4.35, 1.1, z + (length - 0.8) / 24]);
    }
  }
  // Своды изнутри.
  for (const center of [-11, 0, 11])
    model.add(
      'stoneBlocks',
      gridGeometry(1, 12, (s, t) => {
        const angle = t * Math.PI;
        return {
          position: [(s - 0.5) * 8.7, -4.6 + Math.sin(angle) * 2.9, center + Math.cos(angle) * 4.4],
          uv: [s * 2, t * 3],
        };
      }),
      undefined,
      0.55,
    );
  for (const z of [-5.5, 5.5]) model.box('stoneBlocks', [10.4, 3.2, 1.6], [0, -6, z]);
  return model;
};

export const BUILDINGS = [
  pagoda,
  hall,
  inn,
  shop,
  smithy,
  pavilion,
  windmill,
  yurt,
  gateStone,
  gateWood,
  wall,
  wallTower,
  wallGate,
  bridge,
];
