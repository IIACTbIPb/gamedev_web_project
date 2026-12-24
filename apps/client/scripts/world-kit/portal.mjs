/** Врата портала: восьмигранная арка с рунами на круглом помосте. Сияние рисует сама игра. */
import { Model, gridGeometry, transform } from './geometry.mjs';

const turn = (i, count) => (i / count) * Math.PI * 2;
const TOP = 0.44;

/** Круглая ступень: рисунок камня по метрам, а не звездой от середины. */
const addStep = (model, radius, top, height) => {
  const sides = 16;
  model.add(
    'darkStone',
    gridGeometry(sides, 5, (s, t) => {
      const angle = -s * Math.PI * 2;
      const [x, z] = [Math.cos(angle) * radius * (1 - t), Math.sin(angle) * radius * (1 - t)];
      return { position: [x, top, z], uv: [x / 4, z / 4], normal: [0, 1, 0] };
    }),
    undefined,
    1.25,
  );
  model.add(
    'darkStone',
    gridGeometry(sides, 1, (s, t) => {
      const angle = -s * Math.PI * 2;
      return {
        position: [Math.cos(angle) * radius, top - height * (1 - t), Math.sin(angle) * radius],
        uv: [s * 12, t * height * 0.25],
      };
    }),
  );
};

const portalBase = () => {
  const model = new Model('portalBase');
  addStep(model, 8.2, 0.22, 1.1);
  addStep(model, 7.1, TOP, 0.24);
  // Кольцо в полу под сиянием.
  for (const [radius, width] of [
    [2.5, 0.16],
    [2, 0.08],
  ])
    model.add(
      'blueStone',
      gridGeometry(32, 1, (s, t) => {
        const angle = -s * Math.PI * 2;
        const ring = radius + (0.5 - t) * width * 2;
        return {
          position: [Math.cos(angle) * ring, TOP + 0.012, Math.sin(angle) * ring],
          uv: [s, t],
          normal: [0, 1, 0],
        };
      }),
    );
  return model;
};

const OUTER = 5.75;
const INNER = 4.25;
const CENTER = 4.35;
const DEPTH = 1.5;

/** Вершина восьмиугольника с плоским верхом. */
const corner = (radius, i) => {
  const angle = Math.PI / 8 + (i * Math.PI) / 4;
  return [Math.cos(angle) * radius, CENTER + Math.sin(angle) * radius];
};
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

/** Грань арки: рунный пояс спереди и сзади, гладкие торцы и выступающие рёбра. */
const addSide = (model, i) => {
  const [outA, outB, inA, inB] = [
    corner(OUTER, i),
    corner(OUTER, i + 1),
    corner(INNER, i),
    corner(INNER, i + 1),
  ];
  const plate = (material, from, to, z, tint = 1, uv = (s, t) => [s, t]) => {
    // from и to — доли от внутреннего края к внешнему.
    for (const side of [1, -1])
      model.add(
        material,
        gridGeometry(8, 2, (s, t) => {
          const along = side > 0 ? 1 - s : s;
          const share = from + (to - from) * t;
          const [x, y] = mix(mix(inA, outA, share), mix(inB, outB, share), along);
          return { position: [x, y, z * side], uv: uv(s, t) };
        }),
        undefined,
        tint,
      );
  };
  plate('runeStone', 0.2, 0.8, DEPTH / 2 - 0.1);
  plate('darkStone', 0, 0.2, DEPTH / 2, 1.15);
  plate('darkStone', 0.8, 1, DEPTH / 2, 1.15);
  const edge = (a, b, isOuter) =>
    model.add(
      'darkStone',
      gridGeometry(6, 2, (s, t) => {
        const [x, y] = mix(a, b, isOuter ? 1 - s : s);
        return { position: [x, y, (t - 0.5) * DEPTH * -1], uv: [s * 1.1, t * 0.4] };
      }),
    );
  edge(outA, outB, true);
  edge(inA, inB, false);
};

/** Каменная розетка на стыке граней, видна с обеих сторон. */
const addMedallion = (model, x, y, size) => {
  for (const side of [1, -1]) {
    const z = side * (DEPTH / 2 + 0.08);
    const disc = (material, radius, depth, sides, tint) =>
      model.cylinder(material, [radius, radius * 0.94, depth], [x, y - depth / 2, z], {
        rx: (side * Math.PI) / 2,
        sides,
        tint,
        smooth: false,
      });
    disc('darkStone', size, 0.34, 16, 1.2);
    disc('blueStone', size * 0.84, 0.44, 16, 1);
    disc('darkStone', size * 0.3, 0.62, 8, 1.4);
    for (let i = 0; i < 8; i++) {
      const angle = turn(i, 8);
      model.sphere(
        'blueStone',
        size * 0.17,
        [x + Math.cos(angle) * size * 0.56, y + Math.sin(angle) * size * 0.56, z + side * 0.2],
        { sides: 7, tint: 2.1 },
      );
    }
  }
};

const portalArch = () => {
  const model = new Model('portalArch');
  // Нижняя грань скрыта помостом: проход открыт.
  for (let i = 0; i < 8; i++) if (i !== 5) addSide(model, i);

  // Замковый камень и перекладины с розетками.
  const top = CENTER + OUTER * Math.cos(Math.PI / 8);
  model.box('darkStone', [2, 1.1, DEPTH + 0.35], [0, top - 0.75, 0], { tint: 1.1 });
  model.box('darkStone', [2.5, 0.35, DEPTH + 0.55], [0, top + 0.3, 0], { tint: 1.25 });
  addMedallion(model, 0, top - 0.85, 1.15);
  const middle = ((INNER + OUTER) / 2) * Math.cos(Math.PI / 8);
  for (const side of [-1, 1]) {
    model.box('darkStone', [2.5, 0.62, DEPTH + 0.4], [side * middle, CENTER - 0.31, 0], {
      tint: 1.15,
    });
    addMedallion(model, side * middle, CENTER, 0.86);
  }

  // Тумбы с кристаллами по сторонам прохода.
  for (const x of [-3.35, 3.35])
    for (const z of [-1.75, 1.75]) {
      model.box('darkStone', [1.25, 0.4, 1.25], [x, TOP, z], { tint: 1.2 });
      model.box('runeStone', [0.85, 1.7, 0.85], [x, TOP + 0.4, z]);
      model.box('darkStone', [1.2, 0.28, 1.2], [x, TOP + 2.1, z], { tint: 1.2 });
      const crystal = new Model('part')
        .cylinder('ruby', [0.1, 0.3, 0.35], [0, 0, 0], { sides: 6, smooth: false })
        .cylinder('ruby', [0.3, 0.02, 0.6], [0, 0.35, 0], { sides: 6, smooth: false });
      model.merge(crystal, transform(x, TOP + 2.38, z, 0, x + z));
    }
  return model;
};

export const PORTAL = [portalBase, portalArch];
