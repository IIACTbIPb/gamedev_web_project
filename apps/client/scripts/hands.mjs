import { Vector3 } from 'three';

/**
 * Кисти, как и голова, у героя одни на все наряды: генератор каждый раз лепит их заново —
 * другой формы, другого цвета. Герой носит свои, а у доспеха они срезаются по край наруча.
 *
 * Место вдоль руки меряется от запястья долями длины предплечья: ноль — сустав, больше нуля —
 * к костяшкам. Поэтому числа годятся герою любого роста.
 */
const SIDES = ['L_', 'R_'];
/** Откуда начинается запястье, которое герой прячет в наруч. */
const START = -0.2;
/** Внутри наруча запястье не толще этого, иначе бинты проткнут его. */
const SLIM = { radius: 0.155, until: -0.02, from: 0.1 };

const fade = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Оси обеих рук. `joints` — суставы, которые генератор поставил мимо. */
const createArms = ({ jointAt, weightOf }, joints = {}) =>
  SIDES.map((prefix) => {
    const at = (name) => (joints[name] ? new Vector3(...joints[name]) : jointAt(name));
    const wrist = at(`${prefix}Hand`);
    const axis = wrist.clone().sub(at(`${prefix}Forearm`));
    const length = axis.length();
    axis.normalize();
    const pattern = new RegExp(`^${prefix}(Forearm|ElbowShare|Hand|Thumb|Index|Mid|Ring|Pinky)`);
    return {
      wrist,
      axis,
      length,
      has: (vertex) => weightOf(vertex, pattern) > 0.5,
      along: ({ position }) => position.clone().sub(wrist).dot(axis) / length,
    };
  });

/** Кисти героя с запястьями: вершины, где запястье сужено под наруч, и отбор треугольников. */
export const createHands = (body, joints) => {
  const arms = createArms(body, joints);
  const find = (vertex) => arms.find((arm) => arm.has(vertex) && arm.along(vertex) > START);
  const vertices = body.vertices.map((vertex) => {
    const arm = find(vertex);
    if (!arm) return vertex;
    const along = arm.along(vertex);
    const amount = 1 - fade(SLIM.until, SLIM.from, along);
    if (amount === 0) return vertex;
    const center = arm.wrist.clone().addScaledVector(arm.axis, along * arm.length);
    const offset = vertex.position.clone().sub(center);
    const narrow = Math.min(1, (SLIM.radius * arm.length) / offset.length());
    return {
      ...vertex,
      position: center.addScaledVector(offset, 1 + (narrow - 1) * amount),
    };
  });
  return { vertices, isHand: (triangle) => triangle.every((i) => find(body.vertices[i])) };
};

/**
 * Отбирает у доспеха то, что показывают кисти героя: кожу и перчатку за краем наруча. Сам
 * наруч узнаётся по цвету — он стальной.
 *
 * @param isSkin, isSteel проверки цвета по координатам текстуры
 */
export const createHandCut = (hero, vertices, { isSkin, isSteel }) => {
  const arms = createArms(hero);
  return (triangle) => {
    const corners = triangle.map((i) => vertices[i]);
    const arm = arms.find((candidate) => corners.every(candidate.has));
    if (!arm) return false;
    const along = Math.max(...corners.map(arm.along));
    if (along < -0.1) return false;
    const middle = [0, 1].map((k) => corners.reduce((sum, { uv }) => sum + uv[k], 0) / 3);
    const samples = [middle, ...corners.map(({ uv }) => uv)];
    if (samples.some(isSkin)) return true;
    return along > -0.05 && samples.filter(isSteel).length < 2;
  };
};
