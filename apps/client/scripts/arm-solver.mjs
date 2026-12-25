import { Quaternion, Vector3 } from 'three';

/**
 * Рука с настоящими суставами. Плечо поворачивается куда угодно, но мало крутится вокруг
 * своей оси; локоть — шарнир; предплечье и кисть скручиваются и гнутся в человеческих пределах.
 *
 * Поза ищется сразу на всё движение: рука тянется к заданным точкам и направлению клинка, пока
 * это позволяют суставы, а соседние моменты удерживают друг друга от рывков. Обычный расчёт
 * «поставь кисть в точку» о пределах не знает и выкручивает руку, чтобы попасть в цель.
 *
 * Все углы — в радианах от исходной позы модели, оси — исходника.
 */
const DEGREES = Math.PI / 180;

/** Углы сустава: естественные пределы в градусах. За ними сопротивление быстро растёт. */
const SHOULDER = [
  { from: -170, to: 170 }, // куда смотрит плечо, две оси
  { from: -170, to: 170 },
  { from: -60, to: 60 }, // вращение вокруг своей оси
];
const ELBOW = [
  { from: -18, to: 95 }, // шарнир; в исходной позе локоть уже согнут градусов на 25
  { from: -5, to: 5 }, // вбок локоть не гнётся
  { from: -35, to: 35 }, // скрутка предплечья
];
const WRIST = [
  { from: -40, to: 45 }, // скрутка кисти
  { from: -42, to: 25 }, // к мизинцу и к большому пальцу; рукоять лежит в ладони наискось
  { from: -35, to: 35 }, // к ладони и обратно
];

/** Отклонение, которое «стоит» единицу: чем меньше, тем важнее. */
const COST = {
  place: 0.05, // метры до цели
  blade: 9 * DEGREES,
  limit: 5 * DEGREES,
  rest: 110 * DEGREES,
  neighbour: 7 * DEGREES,
  speed: 3 * DEGREES,
  elbow: 0.3,
  head: 0.08,
  body: 0.05,
  shoulder: 4 * DEGREES,
};
/** Быстрее этого сустав не вращается, градусы за замер: иначе рука дёргается. */
const MAX_TURN = 11;
/** Сколько раз напоследок пригладить углы во времени. */
const SOFTEN = 2;
/** Локоть поднятой руки смотрит в сторону хотя бы настолько, доля длины плеча. */
const ELBOW_OUT = 0.25;
/** Дальше назад и внутрь, поперёк груди, плечо относительно корпуса не отвести, градусы. */
const SHOULDER_BACK = 30;
const SHOULDER_ACROSS = 50;
/** Рука для столкновений с телом: где на предплечье стоит шар и какой он, метры. */
const ARM_BALLS = [
  { share: 0, radius: 0.05 },
  { share: 0.35, radius: 0.055 },
  { share: 0.7, radius: 0.05 },
  { share: 1, radius: 0.05 },
  { share: 1.3, radius: 0.07 },
];
/** Ближе к середине головы рука не подходит, метры. */
const HEAD_RADIUS = 0.27;

const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);
const perpendicular = (axis) => {
  const side = Math.abs(axis.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  return side.cross(axis).normalize();
};

/** Решает небольшую систему уравнений методом Гаусса; `matrix` портится. */
const solveLinear = (matrix, right) => {
  const n = right.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let k = i + 1; k < n; k++)
      if (Math.abs(matrix[k][i]) > Math.abs(matrix[pivot][i])) pivot = k;
    [matrix[i], matrix[pivot]] = [matrix[pivot], matrix[i]];
    [right[i], right[pivot]] = [right[pivot], right[i]];
    for (let k = i + 1; k < n; k++) {
      const factor = matrix[k][i] / matrix[i][i];
      for (let j = i; j < n; j++) matrix[k][j] -= factor * matrix[i][j];
      right[k] -= factor * right[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) right[i] -= matrix[i][j] * right[j];
    right[i] /= matrix[i][i];
  }
  return right;
};

/** Наименьшие квадраты: подбирает `start` так, чтобы отклонения `residuals` стали меньше. */
const minimize = (residuals, start, iterations) => {
  let x = [...start];
  let r = residuals(x);
  let error = r.reduce((sum, v) => sum + v * v, 0);
  let damping = 1e-2;
  for (let round = 0; round < iterations; round++) {
    const step = 1e-4;
    const slopes = x.map((_, j) => {
      const moved = [...x];
      moved[j] += step;
      return residuals(moved).map((v, i) => (v - r[i]) / step);
    });
    const matrix = x.map((_, a) =>
      x.map((__, b) => {
        let sum = 0;
        for (let i = 0; i < r.length; i++) sum += slopes[a][i] * slopes[b][i];
        return a === b ? sum * (1 + damping) + 1e-6 : sum;
      }),
    );
    const right = x.map((_, a) => -slopes[a].reduce((sum, v, i) => sum + v * r[i], 0));
    const change = solveLinear(matrix, right);
    const next = x.map((v, i) => v + change[i]);
    const nextResiduals = residuals(next);
    const nextError = nextResiduals.reduce((sum, v) => sum + v * v, 0);
    if (nextError < error) {
      const gain = error - nextError;
      [x, r, error] = [next, nextResiduals, nextError];
      damping = Math.max(1e-5, damping / 4);
      if (gain < 1e-6 * error) break;
    } else damping *= 6;
  }
  return x;
};

/** Вектор поворота, который ведёт из `from` в `to`. */
const difference = (from, to) => {
  const { x, y, z, w } = to.clone().multiply(from.clone().invert());
  const sign = w < 0 ? -1 : 1;
  const length = Math.hypot(x, y, z);
  const scale = length < 1e-9 ? 2 : (2 * Math.atan2(length, Math.abs(w))) / length;
  return [x, y, z].map((v) => v * sign * scale);
};

/**
 * Рука в исходной позе. Создавать, пока скелет в ней стоит.
 *
 * @param bones ключица, плечо, предплечье и кисть: `position` и `rotation` каждой в мире
 * @param blade куда смотрит клинок в руке; без него рука свободна
 */
export const createArm = ({ clavicle, upper, lower, hand }, grip) => {
  const upperVector = lower.position.clone().sub(upper.position);
  const lowerVector = hand.position.clone().sub(lower.position);
  const upperAxis = upperVector.clone().normalize();
  const lowerAxis = lowerVector.clone().normalize();
  const swing = perpendicular(upperAxis);
  const swingAcross = upperAxis.clone().cross(swing);
  const hinge = upperAxis.clone().cross(lowerAxis).normalize();
  const across = lowerAxis.clone().cross(hinge).normalize();
  const outward = new Vector3(0, 0, Math.sign(upper.position.z));
  const shoulderOffset = upper.position.clone().sub(clavicle.position);
  const limits = [...SHOULDER, ...ELBOW, ...(grip ? WRIST : [])];

  /** Повороты частей руки от исходной позы, в мире. `body` — поворот ключицы от неё же. */
  const pose = (x, body) => {
    const angle = Math.hypot(x[0], x[1]);
    const direction = swing.clone().multiplyScalar(x[0]).addScaledVector(swingAcross, x[1]);
    const shoulder = body.clone();
    if (angle > 1e-9) shoulder.multiply(turn(direction.divideScalar(angle), angle));
    shoulder.multiply(turn(upperAxis, x[2]));
    const elbow = shoulder
      .clone()
      .multiply(turn(hinge, x[3]))
      .multiply(turn(across, x[4]))
      .multiply(turn(lowerAxis, x[5]));
    if (!grip) return [shoulder, elbow];
    const wrist = elbow
      .clone()
      .multiply(turn(grip.arm, x[6]))
      .multiply(turn(grip.palm, -x[7]))
      .multiply(turn(grip.blade, x[8]));
    return [shoulder, elbow, wrist];
  };

  const locateElbow = ([shoulder], { body, clavicle: base }) =>
    base
      .clone()
      .add(shoulderOffset.clone().applyQuaternion(body))
      .add(upperVector.clone().applyQuaternion(shoulder));
  const locate = (rotations, frame) =>
    locateElbow(rotations, frame).add(lowerVector.clone().applyQuaternion(rotations[1]));

  /** Насколько локоть и предплечье залезли в голову, доли её радиуса. */
  const headTouch = (elbow, wrist, center, radius) =>
    [0, 0.35, 0.7].map((share) =>
      Math.max(0, 1 - elbow.clone().lerp(wrist, share).distanceTo(center) / radius),
    );

  /** Насколько поднятый локоть завален внутрь, к лицу. */
  const elbowInside = ([shoulder], body) => {
    const direction = upperAxis.clone().applyQuaternion(shoulder);
    const out = direction.dot(outward.clone().applyQuaternion(body));
    const raised = Math.min(1, Math.max(0, (direction.y + 0.2) / 0.4));
    return raised * Math.max(0, ELBOW_OUT - out);
  };

  /** Насколько плечо отведено дальше, чем пускает сустав: назад и поперёк груди, радианы. */
  const overreach = ([shoulder], chest) => {
    const direction = upperAxis.clone().applyQuaternion(shoulder);
    direction.applyQuaternion(chest.clone().invert());
    return [
      Math.asin(-direction.x) - SHOULDER_BACK * DEGREES,
      Math.asin(-direction.dot(outward)) - SHOULDER_ACROSS * DEGREES,
    ].map((over) => Math.max(0, over));
  };

  const boneRotations = [upper, lower, hand].map(({ rotation }) => rotation);

  return {
    /** Углы, при которых кости стоят так, как заданы их мировые повороты. */
    fit(rotations, body) {
      const goal = rotations.map((rotation, i) =>
        rotation.clone().multiply(boneRotations[i].clone().invert()),
      );
      return minimize(
        (x) => pose(x, body).flatMap((rotation, i) => difference(rotation, goal[i])),
        limits.map(() => 0),
        60,
      );
    },

    /** Где запястье при этих углах; `frame` — место и поворот ключицы. */
    locate: (x, frame) => locate(pose(x, frame.body), frame),

    /** Мировые повороты костей при этих углах. */
    toBones: (x, body) => pose(x, body).map((rotation, i) => rotation.multiply(boneRotations[i])),

    /**
     * Углы на всё движение. Начало и конец закреплены.
     *
     * @param frames моменты: `body` и `clavicle` — поворот и место ключицы, `target` — куда
     *   тянется запястье, `blade` — куда смотрит клинок, `avoid` — середина головы,
     *   `chest` — поворот груди от «ровно вперёд», `volume` — объём тела, см. body-volume.mjs
     * @param scale метров в единице исходника
     */
    solve(frames, start, end, scale) {
      const last = frames.length - 1;
      const path = frames.map((_, i) =>
        start.map((value, j) => value + ((end[j] - value) * i) / last),
      );
      const solveAt = (i, neighbours, iterations) => {
        const { body, target, blade, chest, volume } = frames[i];
        path[i] = minimize(
          (x) => {
            const rotations = pose(x, body);
            const wrist = locate(rotations, frames[i]);
            const elbow = locateElbow(rotations, frames[i]);
            const touch = headTouch(elbow, wrist, frames[i].avoid, HEAD_RADIUS / scale);
            const inBody = ARM_BALLS.map(({ share, radius }) =>
              volume(elbow.clone().lerp(wrist, share), radius / scale),
            );
            const gap = wrist.sub(target).multiplyScalar(scale / COST.place);
            const inside = elbowInside(rotations, body) / COST.elbow;
            const residuals = [gap.x, gap.y, gap.z, inside];
            residuals.push(...touch.map((depth) => depth / COST.head));
            residuals.push(...inBody.map((depth) => depth / COST.body));
            residuals.push(...overreach(rotations, chest).map((over) => over / COST.shoulder));
            if (blade) {
              const actual = grip.blade.clone().applyQuaternion(rotations[2]);
              const off = actual.clone().cross(blade);
              const angle = Math.atan2(off.length(), actual.dot(blade));
              const size = Math.max(1e-6, off.length());
              residuals.push(...off.multiplyScalar(angle / size / COST.blade).toArray());
            }
            x.forEach((value, j) => {
              const { from, to } = limits[j];
              const over = Math.max(0, value - to * DEGREES, from * DEGREES - value);
              residuals.push(over / COST.limit, value / COST.rest);
              for (const k of neighbours) {
                const change = value - path[k][j];
                const excess = Math.max(0, Math.abs(change) - MAX_TURN * DEGREES);
                residuals.push(change / COST.neighbour, excess / COST.speed);
              }
            });
            return residuals;
          },
          path[i],
          iterations,
        );
      };
      // Сначала проход вперёд от стойки, потом соседи с обеих сторон сглаживают друг друга.
      for (let i = 1; i < last; i++) {
        path[i] = [...path[i - 1]];
        solveAt(i, [i - 1], 12);
      }
      for (let sweep = 0; sweep < 24; sweep++) {
        const order = Array.from({ length: last - 1 }, (_, i) => i + 1);
        for (const i of sweep % 2 ? order : order.reverse()) solveAt(i, [i - 1, i + 1], 3);
      }
      return Array.from({ length: SOFTEN }).reduce(
        (angles) =>
          angles.map((x, i) =>
            i === 0 || i === last
              ? x
              : x.map((value, j) => (angles[i - 1][j] + 2 * value + angles[i + 1][j]) / 4),
          ),
        path,
      );
    },
  };
};
