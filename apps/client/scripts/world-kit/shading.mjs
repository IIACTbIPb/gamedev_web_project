/** Запекает мягкие тени в цвет вершин: под свесами, в углах и у земли темнее. */
import { Vector3 } from 'three';
import { hash } from './noise.mjs';

const RAYS = 28;
const REACH = 5;
const LEAF = 6;

const buildTree = (triangles, order, from, to) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i++)
    for (let v = 0; v < 9; v++) {
      const value = triangles[order[i] * 9 + v];
      min[v % 3] = Math.min(min[v % 3], value);
      max[v % 3] = Math.max(max[v % 3], value);
    }
  if (to - from <= LEAF) return { min, max, from, to };
  const size = max.map((value, i) => value - min[i]);
  const axis = size.indexOf(Math.max(...size));
  const center = (index) =>
    triangles[index * 9 + axis] + triangles[index * 9 + 3 + axis] + triangles[index * 9 + 6 + axis];
  order.subarray(from, to).sort((a, b) => center(a) - center(b));
  const middle = (from + to) >> 1;
  return {
    min,
    max,
    children: [buildTree(triangles, order, from, middle), buildTree(triangles, order, middle, to)],
  };
};

const hitsBox = ({ min, max }, o, inverse) => {
  let near = 0;
  let far = REACH;
  for (let axis = 0; axis < 3; axis++) {
    const a = (min[axis] - o[axis]) * inverse[axis];
    const b = (max[axis] - o[axis]) * inverse[axis];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far;
};

const hitsTriangle = (t, i, o, d) => {
  const [ax, ay, az] = [t[i], t[i + 1], t[i + 2]];
  const [e1x, e1y, e1z] = [t[i + 3] - ax, t[i + 4] - ay, t[i + 5] - az];
  const [e2x, e2y, e2z] = [t[i + 6] - ax, t[i + 7] - ay, t[i + 8] - az];
  const px = d[1] * e2z - d[2] * e2y;
  const py = d[2] * e2x - d[0] * e2z;
  const pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-9) return Infinity;
  const [tx, ty, tz] = [o[0] - ax, o[1] - ay, o[2] - az];
  const u = (tx * px + ty * py + tz * pz) / det;
  if (u < 0 || u > 1) return Infinity;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const distance = (e2x * qx + e2y * qy + e2z * qz) / det;
  return distance > 1e-3 ? distance : Infinity;
};

export const bakeShading = (geometries) => {
  const count = geometries.reduce((sum, { attributes }) => sum + attributes.position.count / 3, 0);
  const triangles = new Float64Array(count * 9);
  let offset = 0;
  for (const { attributes } of geometries) {
    triangles.set(attributes.position.array, offset);
    offset += attributes.position.array.length;
  }
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const root = buildTree(triangles, order, 0, count);

  const nearestHit = (origin, direction) => {
    const inverse = direction.map((value) => 1 / (value || 1e-9));
    let nearest = direction[1] < 0 ? Math.max(0, origin[1] / -direction[1]) : Infinity;
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      if (!hitsBox(node, origin, inverse)) continue;
      if (node.children) stack.push(...node.children);
      else
        for (let i = node.from; i < node.to; i++)
          nearest = Math.min(nearest, hitsTriangle(triangles, order[i] * 9, origin, direction));
    }
    return nearest;
  };

  const cache = new Map();
  const normal = new Vector3();
  const ray = new Vector3();
  for (const { attributes } of geometries) {
    const { position, color } = attributes;
    for (let i = 0; i < position.count; i++) {
      normal.fromBufferAttribute(attributes.normal, i);
      const at = [position.getX(i), position.getY(i), position.getZ(i)];
      const key = [...at, normal.x, normal.y, normal.z].map((value) => value.toFixed(2)).join();
      let light = cache.get(key);
      if (light === undefined) {
        const origin = [at[0] + normal.x * 0.03, at[1] + normal.y * 0.03, at[2] + normal.z * 0.03];
        let blocked = 0;
        for (let r = 0; r < RAYS; r++) {
          const z = 1 - ((r + 0.5) / RAYS) * 2;
          const angle = r * 2.39996 + hash(i, r, 7) * 0.4;
          const ring = Math.sqrt(1 - z * z);
          // Точка на сфере, сдвинутая на нормаль, — косинусное распределение.
          ray
            .set(Math.cos(angle) * ring, z, Math.sin(angle) * ring)
            .add(normal)
            .normalize();
          const distance = nearestHit(origin, ray.toArray());
          if (distance < REACH) blocked += 1 - distance / REACH;
        }
        light = 0.28 + 0.72 * (1 - blocked / RAYS) ** 1.4;
        cache.set(key, light);
      }
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
    }
  }
};
