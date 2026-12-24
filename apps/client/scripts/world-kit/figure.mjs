/** Фигуры со скелетом: гладкие трубки на костях, один материал и клипы из функций позы. */
import { Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { lerp } from './noise.mjs';

const catmull = (a, b, c, d, t) =>
  0.5 *
  (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const mixWeights = (a, b, t) => {
  const weights = new Map();
  for (const [bone, weight] of a) weights.set(bone, weight * (1 - t));
  for (const [bone, weight] of b) weights.set(bone, (weights.get(bone) ?? 0) + weight * t);
  return [...weights].filter(([, weight]) => weight > 0.001);
};

export class Figure {
  bones = [];
  clips = [];
  positions = [];
  normals = [];
  uvs = [];
  colors = [];
  joints = [];
  weights = [];
  indices = [];

  constructor(name, texture) {
    this.name = name;
    this.texture = texture;
  }

  bone(name, parent, at) {
    this.bones.push({ name, parent, at });
    return this;
  }

  /** `paint(position, normal)` возвращает линейный цвет. */
  vertex(position, normal, uv, weights, paint) {
    this.positions.push(...position);
    this.normals.push(...normal);
    this.uvs.push(...uv);
    this.colors.push(...paint(position, normal));
    const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((sum, [, weight]) => sum + weight, 0);
    for (let i = 0; i < 4; i++) {
      const [bone, weight] = top[i] ?? [this.bones[0].name, 0];
      this.joints.push(this.bones.findIndex(({ name }) => name === bone));
      this.weights.push(weight / total);
    }
    return this.positions.length / 3 - 1;
  }

  /**
   * Трубка с овальным сечением. Кольцо: `at`, полуоси `r: [вбок, вверх]`, кости `on`.
   * Между кольцами форма сглаживается.
   */
  limb(rings, paint, { sides = 12, smooth = 3, tile = 0.8 } = {}) {
    const ready = rings.map(({ at, r, on }) => ({
      at,
      r: Array.isArray(r) ? r : [r, r],
      on: typeof on === 'string' ? [[on, 1]] : on,
    }));
    const path = [];
    for (let i = 0; i < ready.length - 1; i++) {
      const [a, b, c, d] = [
        ready[Math.max(0, i - 1)],
        ready[i],
        ready[i + 1],
        ready[Math.min(ready.length - 1, i + 2)],
      ];
      for (let step = 0; step < smooth; step++) {
        const t = step / smooth;
        path.push({
          at: b.at.map((_, k) => catmull(a.at[k], b.at[k], c.at[k], d.at[k], t)),
          r: b.r.map((_, k) => Math.max(0.005, catmull(a.r[k], b.r[k], c.r[k], d.r[k], t))),
          on: mixWeights(b.on, c.on, t),
        });
      }
    }
    path.push(ready.at(-1));

    const points = path.map(({ at }) => new Vector3(...at));
    const overall = points.at(-1).clone().sub(points[0]).normalize();
    const reference = Math.abs(overall.y) > 0.75 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    const grid = path.map(({ r }, i) => {
      const direction = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(i - 1, 0)])
        .normalize();
      const side = new Vector3().crossVectors(reference, direction).normalize();
      const up = new Vector3().crossVectors(direction, side);
      return Array.from({ length: sides + 1 }, (_, s) => {
        const angle = (s / sides) * Math.PI * 2;
        return points[i]
          .clone()
          .addScaledVector(side, Math.cos(angle) * r[0])
          .addScaledVector(up, Math.sin(angle) * r[1]);
      });
    });

    let along = 0;
    const rows = grid.map((ring, i) => {
      if (i > 0) along += points[i].distanceTo(points[i - 1]);
      return ring.map((point, s) => {
        const around = s % sides;
        const tangentAround = ring[(around + 1) % sides]
          .clone()
          .sub(ring[(around + sides - 1) % sides]);
        const tangentAlong = grid[Math.min(i + 1, grid.length - 1)][s]
          .clone()
          .sub(grid[Math.max(i - 1, 0)][s]);
        const normal = new Vector3().crossVectors(tangentAround, tangentAlong).normalize();
        if (normal.lengthSq() < 0.5) normal.copy(point).sub(points[i]).normalize();
        return this.vertex(
          point.toArray(),
          normal.toArray(),
          [(s / sides) * 2, along / tile],
          path[i].on,
          paint,
        );
      });
    });
    for (let i = 0; i < rows.length - 1; i++)
      for (let s = 0; s < sides; s++) {
        const [a, b, c, d] = [rows[i][s], rows[i][s + 1], rows[i + 1][s], rows[i + 1][s + 1]];
        this.indices.push(a, b, c, b, d, c);
      }
    for (const [row, center, sign] of [
      [rows[0], 0, -1],
      [rows.at(-1), points.length - 1, 1],
    ]) {
      const direction = points[Math.min(center + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(center - 1, 0)])
        .normalize()
        .multiplyScalar(sign);
      const tip = this.vertex(
        points[center].toArray(),
        direction.toArray(),
        [0.5, 0],
        path[center].on,
        paint,
      );
      for (let s = 0; s < sides; s++)
        this.indices.push(...(sign > 0 ? [row[s], row[s + 1], tip] : [row[s + 1], row[s], tip]));
    }
    return this;
  }

  blob(at, [rx, ry, rz], bone, paint, sides = 10) {
    const rows = Math.ceil(sides * 0.6);
    const ids = [];
    for (let row = 0; row <= rows; row++)
      for (let s = 0; s <= sides; s++) {
        const theta = (row / rows) * Math.PI;
        const phi = (s / sides) * Math.PI * 2;
        const n = [
          Math.sin(theta) * Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta) * Math.sin(phi),
        ];
        const normal = new Vector3(n[0] / rx, n[1] / ry, n[2] / rz).normalize();
        ids.push(
          this.vertex(
            [at[0] + n[0] * rx, at[1] + n[1] * ry, at[2] + n[2] * rz],
            normal.toArray(),
            [s / sides, row / rows],
            [[bone, 1]],
            paint,
          ),
        );
      }
    for (let row = 0; row < rows; row++)
      for (let s = 0; s < sides; s++) {
        const a = row * (sides + 1) + s;
        const b = a + sides + 1;
        this.indices.push(ids[a], ids[a + 1], ids[b], ids[a + 1], ids[b + 1], ids[b]);
      }
    return this;
  }

  /** То же слева и справа: `build(side)` получает 1 и −1. */
  both(build) {
    build(1, 'L');
    build(-1, 'R');
    return this;
  }

  /** `pose(t)` для t 0..1 возвращает { кость: [rx, ry, rz], move: [x, y, z] }. */
  clip(name, seconds, pose, steps = 16) {
    this.clips.push({ name, seconds, steps, pose });
    return this;
  }

  write(document, material) {
    const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
    const accessor = (type, array) =>
      document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const nodes = new Map();
    const world = new Map(this.bones.map(({ name, at }) => [name, at]));
    for (const { name, parent, at } of this.bones) {
      const origin = parent ? world.get(parent) : [0, 0, 0];
      const node = document
        .createNode(name)
        .setTranslation(at.map((value, i) => value - origin[i]));
      nodes.set(name, node);
      if (parent) nodes.get(parent).addChild(node);
    }
    const binds = this.bones.flatMap(({ at }) =>
      new Matrix4().makeTranslation(-at[0], -at[1], -at[2]).toArray(),
    );
    const skin = document
      .createSkin(this.name)
      .setInverseBindMatrices(accessor('MAT4', new Float32Array(binds)));
    for (const node of nodes.values()) skin.addJoint(node);

    const primitive = document
      .createPrimitive()
      .setMaterial(material)
      .setIndices(accessor('SCALAR', new Uint32Array(this.indices)))
      .setAttribute('POSITION', accessor('VEC3', new Float32Array(this.positions)))
      .setAttribute('NORMAL', accessor('VEC3', new Float32Array(this.normals)))
      .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(this.uvs)))
      .setAttribute('COLOR_0', accessor('VEC3', new Float32Array(this.colors)))
      .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(this.joints)))
      .setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(this.weights)));
    const mesh = document
      .createNode(`${this.name}Mesh`)
      .setMesh(document.createMesh(this.name).addPrimitive(primitive))
      .setSkin(skin);
    const root = document
      .createNode(this.name)
      .addChild(nodes.get(this.bones[0].name))
      .addChild(mesh);
    document.createScene(this.name).addChild(root);

    for (const { name, seconds, steps, pose } of this.clips) {
      const animation = document.createAnimation(name);
      const frames = Array.from({ length: steps + 1 }, (_, i) => pose(i / steps));
      const times = accessor(
        'SCALAR',
        new Float32Array(frames.map((_, i) => (i / steps) * seconds)),
      );
      const track = (node, path, type, values) => {
        const sampler = document
          .createAnimationSampler()
          .setInput(times)
          .setOutput(accessor(type, new Float32Array(values)));
        animation
          .addSampler(sampler)
          .addChannel(
            document
              .createAnimationChannel()
              .setTargetNode(node)
              .setTargetPath(path)
              .setSampler(sampler),
          );
      };
      // Каждый клип задаёт все кости: иначе после смены анимации остались бы чужие повороты.
      for (const { name: bone } of this.bones)
        track(
          nodes.get(bone),
          'rotation',
          'VEC4',
          frames.flatMap((frame) =>
            new Quaternion()
              .setFromEuler(new Euler(...(frame[bone] ?? [0, 0, 0]), 'YXZ'))
              .toArray(),
          ),
        );
      track(
        nodes.get(this.bones[0].name),
        'translation',
        'VEC3',
        frames.flatMap(({ move = [0, 0, 0] }) => move),
      );
    }
    return this;
  }
}

/** sRGB #rrggbb → линейный цвет: вершинные цвета в glTF линейные. */
export const linear = (hex) =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
export const mixColor = (a, b, t) =>
  a.map((value, i) => lerp(value, b[i], Math.min(1, Math.max(0, t))));
