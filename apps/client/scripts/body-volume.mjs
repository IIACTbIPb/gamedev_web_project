import { Line3, Vector3 } from 'three';
import { yawTurn } from './body-rig.mjs';
import { worldMatrix, worldPosition } from './skeleton.mjs';

/**
 * Объём тела, который руки обходят: стопка овальных «бочонков» от таза до плеч и по капсуле на
 * каждое бедро. Размеры сняты с сетки героя. Каждая часть едет за своей костью, поэтому объём
 * гнётся вместе с корпусом.
 */
const TORSO = /^(Hip|Pelvis|Waist|Spine)/;
const LAYERS = 6;
/** Насколько бочонки заходят друг на друга, доля высоты слоя. */
const OVERLAP = 0.75;
/** Какая доля вершин слоя лежит внутри овала: одиночные складки одежды не в счёт. */
const COVER = 0.93;

const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
};

/** Бедро: кости и толщина по сетке. */
const measureThigh = ({ vertices, weightOf }, nodes, side) => {
  const [hip, knee] = ['Thigh', 'Calf'].map((name) =>
    nodes.find((node) => node.getName() === side + name),
  );
  const line = new Line3(worldPosition(hip), worldPosition(knee));
  const distances = vertices
    .filter((vertex) => weightOf(vertex, new RegExp(`^${side}Thigh`)) > 0.7)
    .map(({ position }) =>
      line.closestPointToPoint(position, true, new Vector3()).distanceTo(position),
    );
  return { hip, knee, thickness: quantile(distances, 0.8) };
};

/** Создавать, пока скелет стоит в исходной позе. */
export const createBodyVolume = (body, nodes, stance) => {
  const { vertices, names, weightOf } = body;
  const torso = vertices.filter((vertex) => weightOf(vertex, TORSO) > 0.6);
  const heights = torso.map(({ position }) => position.y);
  const bottom = Math.min(...heights);
  const layer = (Math.max(...heights) - bottom) / LAYERS;
  const forward = new Vector3(1, 0, 0).applyQuaternion(yawTurn(-stance.chest));
  const left = new Vector3(0, 0, -1).applyQuaternion(yawTurn(-stance.chest));

  const barrels = Array.from({ length: LAYERS }, (_, i) => {
    const y = bottom + layer * (i + 0.5);
    const inside = torso.filter(({ position }) => Math.abs(position.y - y) < layer / 2);
    const measure = (axis) => {
      const values = inside.map(({ position }) => position.dot(axis));
      const [from, to] = [quantile(values, 1 - COVER), quantile(values, COVER)];
      return { middle: (from + to) / 2, half: (to - from) / 2 };
    };
    const [depth, width] = [measure(forward), measure(left)];
    const owners = new Map();
    for (const { bones, weights } of inside)
      bones.forEach((bone, k) => {
        if (TORSO.test(names[bone]))
          owners.set(names[bone], (owners.get(names[bone]) ?? 0) + weights[k]);
      });
    const [owner] = [...owners].reduce((best, entry) => (entry[1] > best[1] ? entry : best));
    const bone = nodes.find((node) => node.getName() === owner);
    return { y, depth, width, bone };
  });
  const thighs = ['L_', 'R_'].map((side) => measureThigh(body, nodes, side));
  const rests = barrels.map(({ bone }) => worldMatrix(bone));

  /** Снимает объём в текущей позе: `depth` — насколько шар залез в тело, доля его толщины. */
  return () => {
    const layers = barrels.map(({ bone, ...barrel }, i) => ({
      ...barrel,
      toRest: rests[i].clone().multiply(worldMatrix(bone).invert()),
    }));
    const legs = thighs.map(({ hip, knee, thickness }) => ({
      line: new Line3(worldPosition(hip), worldPosition(knee)),
      thickness,
    }));
    return (point, radius) => {
      let deepest = 0;
      for (const { line, thickness } of legs) {
        const nearest = line.closestPointToPoint(point, true, new Vector3());
        deepest = Math.max(deepest, 1 - nearest.distanceTo(point) / (thickness + radius));
      }
      for (const { y, depth, width, toRest } of layers) {
        const place = point.clone().applyMatrix4(toRest);
        const along = (place.dot(forward) - depth.middle) / (depth.half + radius);
        const aside = (place.dot(left) - width.middle) / (width.half + radius);
        const up = (place.y - y) / (layer * OVERLAP + radius);
        const distance = ((along ** 2 + aside ** 2) ** 2 + up ** 4) ** 0.25;
        deepest = Math.max(deepest, 1 - distance);
      }
      return deepest;
    };
  };
};
