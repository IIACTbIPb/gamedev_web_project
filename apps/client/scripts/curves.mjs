/** Гладкие кривые через ключи [момент, значение] для движений, построенных кодом. */

/** Кривая на отрезке между двумя ключами по их значениям и наклонам. */
const hermite = ([p0, v0], [p1, v1], slope0, slope1, phase) => {
  const span = p1 - p0;
  const t = (phase - p0) / span;
  return (
    v0 * (1 + 2 * t) * (1 - t) ** 2 +
    slope0 * span * t * (1 - t) ** 2 +
    v1 * t * t * (3 - 2 * t) +
    slope1 * span * t * t * (t - 1)
  );
};

/** Наклон в среднем из трёх ключей. */
const slopeAt = ([p0, v0], [p1, v1], [p2, v2]) => {
  const [before, after] = [(v1 - v0) / (p1 - p0), (v2 - v1) / (p2 - p1)];
  return (before * (p2 - p1) + after * (p1 - p0)) / (p2 - p0);
};

/** Замкнутая: после последнего ключа снова первый, полный круг — единица. */
export const loopCurve = (keys) => {
  const count = keys.length;
  const key = (i) => {
    const turn = Math.floor(i / count);
    const [phase, value] = keys[i - turn * count];
    return [phase + turn, value];
  };
  const slope = (i) => slopeAt(key(i - 1), key(i), key(i + 1));
  return (at) => {
    const phase = at - Math.floor(at);
    let i = count - 1;
    while (i > 0 && keys[i][0] > phase) i--;
    return hermite(key(i), key(i + 1), slope(i), slope(i + 1), phase);
  };
};

/** Разомкнутая: на концах замирает, а в крайних точках не проскакивает за ключ. */
export const openCurve = (keys) => {
  const slope = (i) => {
    const [before, here, after] = [keys[i - 1], keys[i], keys[i + 1]];
    if (!before || !after || (here[1] - before[1]) * (after[1] - here[1]) <= 0) return 0;
    return slopeAt(before, here, after);
  };
  return (at) => {
    let i = keys.length - 2;
    while (i > 0 && keys[i][0] > at) i--;
    return hermite(keys[i], keys[i + 1], slope(i), slope(i + 1), at);
  };
};
