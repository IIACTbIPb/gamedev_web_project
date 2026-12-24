/** Сборка моделей из простых частей. Одна модель — набор сеток, по одной на материал. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { clamp, lerp } from './noise.mjs';

/** Сколько метров занимает одно повторение текстуры. */
const TILE = {
  roofGreen: 2.6,
  roofGrey: 2.6,
  plaster: 5,
  timber: 2.5,
  darkWood: 2.5,
  planks: 3.2,
  stoneBlocks: 4,
  carvedStone: 3,
  darkStone: 4,
  runeStone: 1.7,
  rock: 4,
  bark: 2,
  felt: 4,
  straw: 2,
  stalk: 1,
};

export const transform = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')),
    new Vector3(1, 1, 1),
  );

/** UV по мировым метрам: текстура не тянется, каким бы длинным ни был брус. */
const projectBox = (geometry, tile, alongGrain) => {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    let [u, v] = nx > ny && nx > nz ? [z, y] : ny > nz ? [x, z] : [x, y];
    // Волокна дерева идут вдоль бруса.
    if (alongGrain === 'x' && nx <= Math.max(ny, nz)) [u, v] = [ny > nz ? z : y, x];
    if (alongGrain === 'z' && nz <= Math.max(nx, ny)) [u, v] = [nx > ny ? y : x, z];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
};

export class Model {
  /** Материал → список геометрий с готовыми координатами. */
  parts = new Map();
  /** Подвижные части: имя → модель и точка крепления. */
  children = [];

  constructor(name) {
    this.name = name;
  }

  add(material, geometry, matrix = new Matrix4(), tint = 1) {
    const ready = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    ready.applyMatrix4(matrix);
    const color = new Float32Array(ready.attributes.position.count * 3).fill(tint);
    if (!ready.attributes.color) ready.setAttribute('color', new BufferAttribute(color, 3));
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(ready);
    return this;
  }

  /** Брус: x, z — центр, y — низ. Крупные грани дробятся, чтобы на них легли тени. */
  box(
    material,
    [w, h, d],
    [x, y, z] = [0, 0, 0],
    { ry = 0, rx = 0, rz = 0, cell = 1.6, tint } = {},
  ) {
    const segments = (length) => clamp(Math.round(length / cell), 1, 14);
    const geometry = new BoxGeometry(w, h, d, segments(w), segments(h), segments(d));
    const longest = Math.max(w, h, d);
    const isWood = ['timber', 'darkWood', 'planks'].includes(material);
    const grain = isWood ? (longest === w ? 'x' : longest === d ? 'z' : undefined) : undefined;
    projectBox(geometry, TILE[material] ?? 1, grain);
    return this.add(material, geometry, transform(x, y + h / 2, z, rx, ry, rz), tint);
  }

  /** Цилиндр или усечённый конус; y — низ. */
  cylinder(
    material,
    [bottom, top, h],
    [x, y, z] = [0, 0, 0],
    { sides = 10, rx = 0, rz = 0, ry = 0, rings = 1, smooth = true, tint } = {},
  ) {
    let geometry = new CylinderGeometry(top, bottom, h, sides, rings);
    if (!smooth) {
      geometry = geometry.toNonIndexed();
      geometry.computeVertexNormals();
    }
    const tile = TILE[material];
    if (tile) {
      const uv = geometry.attributes.uv;
      const around = Math.max(1, Math.round((Math.PI * 2 * Math.max(bottom, top)) / tile));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * h) / tile);
    }
    return this.add(material, geometry, transform(x, y + h / 2, z, rx, ry, rz), tint);
  }

  sphere(material, radius, [x, y, z], { squash = 1, sides = 10, tint } = {}) {
    const geometry = new SphereGeometry(radius, sides, Math.ceil(sides * 0.7));
    geometry.scale(1, squash, 1);
    return this.add(material, geometry, transform(x, y, z), tint);
  }

  /** Тело вращения по точкам [радиус, высота] снизу вверх. */
  lathe(material, profile, [x, y, z] = [0, 0, 0], { sides = 16, tint, repeat } = {}) {
    const geometry = new LatheGeometry(
      profile.map(([r, h]) => new Vector2(r, h)),
      sides,
    );
    const tile = TILE[material] ?? 2;
    const uv = geometry.attributes.uv;
    const position = geometry.attributes.position;
    const widest = Math.max(...profile.map(([r]) => r));
    const around = repeat ?? Math.max(1, Math.round((Math.PI * 2 * widest) / tile));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, position.getY(i) / tile);
    return this.add(material, geometry, transform(x, y, z), tint);
  }

  /** Прямоугольная картинка лицом на юг: окно, дверь. Центр снизу. */
  panel(material, [w, h], [x, y, z], ry = 0) {
    const geometry = gridGeometry(1, 1, (s, t) => ({
      position: [(s - 0.5) * w, t * h, 0],
      uv: [s, 1 - t],
    }));
    return this.add(material, geometry, transform(x, y, z, 0, ry));
  }

  /** Труба вдоль точек [x, y, z, радиус]: стволы, ветки, гребни крыш. */
  tube(material, points, { sides = 7, tint } = {}) {
    const nodes = points.map(([x, y, z]) => new Vector3(x, y, z));
    const tile = TILE[material] ?? 1;
    let length = 0;
    const frames = nodes.map((node, i) => {
      const direction = nodes[Math.min(i + 1, nodes.length - 1)]
        .clone()
        .sub(nodes[Math.max(i - 1, 0)])
        .normalize();
      const helper = Math.abs(direction.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      const side = new Vector3().crossVectors(helper, direction).normalize();
      const up = new Vector3().crossVectors(direction, side);
      if (i > 0) length += node.distanceTo(nodes[i - 1]);
      return { node, side, up, length, radius: points[i][3] };
    });
    const around = Math.max(1, Math.round((Math.PI * 2 * points[0][3]) / tile));
    const geometry = gridGeometry(sides, points.length - 1, (s, t) => {
      const { node, side, up, length: along, radius } = frames[Math.round(t * (points.length - 1))];
      const angle = -s * Math.PI * 2;
      const normal = side
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(up, Math.sin(angle));
      return {
        position: node.clone().addScaledVector(normal, radius).toArray(),
        normal: normal.toArray(),
        uv: [s * around, along / tile],
      };
    });
    return this.add(material, geometry, undefined, tint);
  }

  /** Вставляет другую модель целиком. */
  merge(other, matrix) {
    for (const [material, geometries] of other.parts)
      for (const geometry of geometries) this.add(material, geometry, matrix);
    return this;
  }
}

/** Сетка columns × rows; `vertex(s, t)` возвращает точку, uv и, если надо, нормаль. */
export const gridGeometry = (columns, rows, vertex) => {
  const positions = [];
  const normals = [];
  const uvs = [];
  const index = [];
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const { position, uv, normal } = vertex(column / columns, row / rows);
      positions.push(...position);
      uvs.push(...uv);
      if (normal) normals.push(...normal);
    }
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  if (normals.length)
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  else geometry.computeVertexNormals();
  return geometry;
};

const flip = (geometry) => {
  const index = geometry.index.array;
  for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  geometry.computeVertexNormals();
  return geometry;
};

/**
 * Изогнутая крыша с приподнятыми углами. `eave` — размер по свесу, `inner` — размер
 * верхнего среза: [длина конька, 0] у обычной крыши, размеры следующего этажа у яруса.
 */
export const addRoof = (
  model,
  {
    y,
    eave: [width, depth],
    inner: [innerWidth, innerDepth],
    height,
    lift = 0.8,
    material = 'roofGreen',
    ridge = 0.22,
    hips = true,
    thickness = 0.32,
  },
) => {
  const at = (side, s, t, drop = 0) => {
    const isLong = side % 2 === 0;
    const w = lerp(width, innerWidth, t) / 2;
    const d = lerp(depth, innerDepth, t) / 2;
    const corner = Math.abs(s) ** 4 * (1 - t) ** 2;
    const flare = 1 + 0.05 * corner;
    const rise = height * (0.42 * t + 0.58 * t ** 1.9) + lift * corner - drop;
    const [along, out] = isLong ? [s * w * flare, d * flare] : [s * d * flare, w * flare];
    const position = [
      [along, rise, out],
      [out, rise, -along],
      [-along, rise, -out],
      [-out, rise, along],
    ][side];
    return { position, along };
  };
  const tile = TILE[material];
  const matrix = transform(0, y, 0);
  const slope = (side) =>
    Math.hypot(height, (side % 2 === 0 ? depth - innerDepth : width - innerWidth) / 2);

  for (let side = 0; side < 4; side++) {
    const surface = (drop) =>
      gridGeometry(14, 7, (s, t) => {
        const { position, along } = at(side, s * 2 - 1, t, drop);
        return { position, uv: [along / tile, (-t * slope(side)) / tile] };
      });
    model.add(material, surface(0), matrix);
    // Изнанка свеса: стропила в тени.
    model.add(
      'darkWood',
      flip(
        gridGeometry(10, 2, (s, t) => {
          const { position, along } = at(side, s * 2 - 1, t * 0.55, thickness);
          return { position, uv: [along / 2.5, t] };
        }),
      ),
      matrix,
      0.55,
    );
    model.add(
      'timber',
      gridGeometry(14, 1, (s, t) => {
        const { position, along } = at(side, s * 2 - 1, 0, thickness * (1 - t));
        return { position, uv: [t * 0.12, along / 2.5] };
      }),
      matrix,
      0.8,
    );

    if (hips) {
      const steps = 8;
      const points = Array.from({ length: steps + 1 }, (_, i) => {
        const { position } = at(side, 1, i / steps);
        return [
          position[0],
          position[1] + y + ridge * 0.6,
          position[2],
          ridge * (i === 0 ? 0.7 : 1),
        ];
      });
      // Кончик загибается вверх.
      const [tip, next] = points;
      const [dx, dz] = [tip[0] - next[0], tip[2] - next[2]];
      const reach = 0.55 / (Math.hypot(dx, dz) || 1);
      points.unshift([tip[0] + dx * reach, tip[1] + 0.42, tip[2] + dz * reach, ridge * 0.35]);
      model.tube(material === 'roofGreen' ? 'roofGreen' : 'roofGrey', points, {
        sides: 6,
        tint: 0.9,
      });
    }
  }
};

/** Конёк с загнутыми концами вдоль x. */
export const addRidge = (model, { y, length, z = 0, material = 'roofGreen', size = 0.32 }) => {
  const half = length / 2;
  model.box(material, [length, size * 1.8, size * 1.5], [0, y - size * 0.3, z], {
    cell: 4,
    tint: 0.85,
  });
  for (const side of [-1, 1])
    model.tube(
      material,
      [
        [side * (half - 0.7), y + size, z, size * 0.7],
        [side * (half + 0.05), y + size * 1.6, z, size * 0.8],
        [side * (half + 0.3), y + size * 3.4, z, size * 0.6],
        [side * (half - 0.1), y + size * 4.8, z, size * 0.22],
      ],
      { sides: 6, tint: 0.85 },
    );
};

/** Крыша «сешань»: снизу скаты на четыре стороны, сверху двускатная с фронтонами. */
export const addGabledRoof = (
  model,
  { y, eave: [width, depth], height, lift = 0.9, material = 'roofGreen' },
) => {
  const upper = [width * 0.68, depth * 0.52];
  const lowerHeight = height * 0.42;
  addRoof(model, { y, eave: [width, depth], inner: upper, height: lowerHeight, lift, material });
  const [length, span] = upper;
  const base = y + lowerHeight;
  const rise = height - lowerHeight;
  const tile = TILE[material];
  const reach = length / 2 + 0.35;
  for (const side of [1, -1]) {
    const surface = gridGeometry(8, 6, (s, t) => {
      const across = (1 - t) * (span / 2);
      const x = (s * 2 - 1) * reach * side;
      return {
        position: [x, base + rise * (0.62 * t + 0.38 * t ** 2), across * side],
        uv: [x / tile, (-t * Math.hypot(rise, span / 2)) / tile],
      };
    });
    model.add(material, surface);
    // Изнанка: свес над фронтоном виден снизу.
    const underside = gridGeometry(2, 6, (s, t) => {
      const across = (1 - t) * (span / 2);
      const x = (s * 2 - 1) * reach * side;
      return {
        position: [x, base + rise * (0.62 * t + 0.38 * t ** 2) - 0.12, across * side],
        uv: [x / 2.5, t * 2],
      };
    });
    model.add('darkWood', flip(underside), undefined, 0.55);
    // Фронтон и доски по его краям.
    const gable = gridGeometry(6, 1, (s, t) => {
      const across = (s * 2 - 1) * (span / 2);
      const v = 1 - Math.abs(s * 2 - 1);
      return {
        position: [
          (length / 2 - 0.25) * side,
          base + t * rise * (0.62 * v + 0.38 * v ** 2),
          -across * side,
        ],
        uv: [across / 5, (t * v * rise) / 5],
      };
    });
    model.add('timber', gable, undefined, 0.75);
    for (const slope of [1, -1])
      model.tube(
        material,
        Array.from({ length: 7 }, (_, i) => {
          const t = i / 6;
          return [
            reach * side,
            base + rise * (0.62 * t + 0.38 * t ** 2) + 0.1,
            (1 - t) * (span / 2) * slope,
            0.2,
          ];
        }),
        { sides: 6, tint: 0.9 },
      );
  }
  addRidge(model, { y: base + rise, length: length + 0.6, material });
};

/**
 * Этаж: оштукатуренные стены, деревянный каркас, окна и двери по пролётам.
 * `front`, `back`, `sides` — что стоит в пролётах: 'windows' | 'doors' | 'plain'.
 */
export const addStorey = (
  model,
  {
    y,
    size: [w, d],
    h,
    at: [cx, cz] = [0, 0],
    bay = 3.3,
    front = 'doors',
    back = 'windows',
    sides = 'windows',
    wall = 'plaster',
    column = 0.26,
  },
) => {
  model.box(wall, [w - 0.3, h, d - 0.3], [cx, y, cz], { cell: 1.3 });
  const faces = [
    { length: w, offset: d / 2, ry: 0, kind: front },
    { length: d, offset: w / 2, ry: Math.PI / 2, kind: sides },
    { length: w, offset: d / 2, ry: Math.PI, kind: back },
    { length: d, offset: w / 2, ry: -Math.PI / 2, kind: sides },
  ];
  for (const { length, offset, ry, kind } of faces) {
    const place = (along, out) => [
      cx + Math.cos(ry) * along + Math.sin(ry) * out,
      cz - Math.sin(ry) * along + Math.cos(ry) * out,
    ];
    const beam = (bottom, size, out = 0, material = 'timber') => {
      const [x, z] = place(0, offset - 0.1 + out);
      model.box(material, [length + 0.3, size, 0.34], [x, bottom, z], { ry, cell: 3 });
    };
    beam(y, 0.42);
    beam(y + h - 0.55, 0.55, 0.05);
    const bays = Math.max(1, Math.round(length / bay));
    const step = length / bays;
    for (let i = 0; i <= bays; i++) {
      const [x, z] = place(-length / 2 + i * step, offset - 0.1);
      model.cylinder('timber', [column, column * 0.92, h], [x, y, z], { sides: 8 });
      // Кронштейн под свесом.
      const [bx, bz] = place(-length / 2 + i * step, offset + 0.3);
      model.box('timber', [0.3, 0.32, 1.1], [bx, y + h - 0.32, bz], { ry, tint: 0.85 });
    }
    for (let i = 0; i < bays; i++) {
      const [x, z] = place(-length / 2 + (i + 0.5) * step, offset - 0.08);
      const isDoor = kind === 'doors' && (bays < 3 || Math.abs(i - (bays - 1) / 2) < 0.6);
      if (isDoor) {
        model.panel('door', [step - 0.6, h - 1.1], [x, y + 0.42, z], ry);
      } else if (kind !== 'plain') {
        const windowHeight = h * 0.46;
        const bottom = y + h * 0.33;
        model.panel('lattice', [step - 1, windowHeight], [x, bottom, z], ry);
        const [sx, sz] = place(-length / 2 + (i + 0.5) * step, offset);
        model.box('timber', [step - 0.7, 0.18, 0.36], [sx, bottom - 0.18, sz], { ry });
        model.box('timber', [step - 0.7, 0.16, 0.3], [sx, bottom + windowHeight, sz], { ry });
      }
    }
  }
};

/** Перила вокруг прямоугольника. */
export const addRailing = (
  model,
  { y, size: [w, d], h = 1.1, material = 'timber', at: [cx, cz] = [0, 0] },
) => {
  for (const [length, offset, ry] of [
    [w, d / 2, 0],
    [d, w / 2, Math.PI / 2],
    [w, d / 2, Math.PI],
    [d, w / 2, -Math.PI / 2],
  ]) {
    const place = (along) => [
      cx + Math.cos(ry) * along + Math.sin(ry) * offset,
      cz - Math.sin(ry) * along + Math.cos(ry) * offset,
    ];
    const [x, z] = place(0);
    for (const level of [h - 0.12, h * 0.45])
      model.box(material, [length, 0.12, 0.14], [x, y + level, z], { ry, cell: 4 });
    const count = Math.max(1, Math.round(length / 1.7));
    for (let i = 0; i <= count; i++) {
      const [px, pz] = place(-length / 2 + (i / count) * length);
      model.box(material, [0.18, h + 0.12, 0.18], [px, y, pz]);
    }
  }
};
