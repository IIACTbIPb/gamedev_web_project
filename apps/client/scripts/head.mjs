import { Matrix4, Triangle, Vector3 } from 'three';
import sharp from 'sharp';
import { createHeadTurn, getHeadShare } from './posture.mjs';
import { createNeckLevel, worldMatrix, worldPosition } from './skeleton.mjs';

/**
 * Голова героя. На модели в полный рост генератор отводит ей пару сотен граней и клочок
 * текстуры, поэтому лицо выходит кривым. Здесь прежняя голова срезается, а на шею садится
 * другая, сгенерированная отдельно по портрету.
 *
 * Работа идёт в осях исходника с уже выпрямленной головой (см. posture.mjs): лицо смотрит
 * на +x, левая сторона — −z. Текстура новой головы ложится под текстурой тела.
 */
const HEAD_BONES = /Head|Eye|Facial/;
/** На какой высоте от среза новая шея целиком переходит от костей тела к голове. */
const FLEX = 0.024;
/** Насколько шире новой шеи срезается старая: по этому зазору шеи сшиваются. */
const GAP = 0.006;
const SKIN_ROUGHNESS = 0.62;

const fade = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const readAccessor = (accessor) =>
  Array.from({ length: accessor.getCount() }, (_, i) => accessor.getElement(i, []));

const toTriangles = (indices) =>
  Array.from({ length: indices.length / 3 }, (_, i) => [...indices.slice(i * 3, i * 3 + 3)]);

export const readImage = async (texture, width, height) => {
  const { data, info } = await sharp(texture.getImage(), { failOn: 'none' })
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { channels } = info;
  const locate = (u, v) => {
    const x = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height)));
    return (y * info.width + x) * channels;
  };
  const sample = (u, v) => [...data.subarray(locate(u, v), locate(u, v) + 3)];
  return { data, width: info.width, height: info.height, channels, sample };
};

/** Матрица, которую выпрямление головы даст вершине с такими костями. */
const blendTurns = (turns, bones, weights) => {
  const elements = new Array(16).fill(0);
  bones.forEach((bone, k) =>
    turns[bone].elements.forEach((value, i) => (elements[i] += value * weights[k])),
  );
  return new Matrix4().fromArray(elements);
};

/** Тело героя: вершины там, где они окажутся с выпрямленной головой. */
const readBody = (document, head) => {
  const root = document.getRoot();
  const [skin] = root.listSkins();
  const [primitive] = root.listMeshes()[0].listPrimitives();
  const joints = skin.listJoints();
  const names = joints.map((joint) => joint.getName());
  const getTurn = createHeadTurn(worldPosition(joints[names.indexOf('NeckTwist01')]), head);
  const turns = names.map((name) => getTurn(getHeadShare(name)));
  const toWorld = worldMatrix(joints[0]).multiply(
    new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, [])),
  );
  const [places, directions, uvs, bones, weights] = [
    'POSITION',
    'NORMAL',
    'TEXCOORD_0',
    'JOINTS_0',
    'WEIGHTS_0',
  ].map((name) => readAccessor(primitive.getAttribute(name)));
  const vertices = places.map((place, i) => {
    const matrix = blendTurns(turns, bones[i], weights[i]).multiply(toWorld);
    return {
      position: new Vector3(...place).applyMatrix4(matrix),
      normal: new Vector3(...directions[i]).transformDirection(matrix),
      uv: uvs[i],
      bones: bones[i],
      weights: weights[i],
    };
  });
  const triangles = toTriangles(primitive.getIndices().getArray());
  const neck = worldPosition(joints[names.indexOf('NeckTwist01')]);
  return { primitive, names, neck, turns, toWorld, vertices, triangles };
};

/** Новая голова, приставленная к телу: `eyes` — высота глаз у неё и у героя. */
const readHead = (document, { scale, eyes, forward, middle }) => {
  const node = document
    .getRoot()
    .listNodes()
    .find((candidate) => candidate.getMesh());
  const [primitive] = node.getMesh().listPrimitives();
  const matrix = new Matrix4()
    .makeTranslation(forward, eyes[1] - eyes[0] * scale, middle)
    .multiply(new Matrix4().makeScale(scale, scale, scale))
    .multiply(worldMatrix(node));
  const [places, directions, uvs] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((name) =>
    readAccessor(primitive.getAttribute(name)),
  );
  const vertices = places.map((place, i) => ({
    position: new Vector3(...place).applyMatrix4(matrix),
    normal: new Vector3(...directions[i]).transformDirection(matrix),
    uv: uvs[i],
  }));
  const triangles = toTriangles(primitive.getIndices().getArray());
  return { material: primitive.getMaterial(), vertices, triangles };
};

const getPlace = ({ position }) =>
  position
    .toArray()
    .map((value) => value.toFixed(5))
    .join();

/** Убирает клочки, которые после среза повисли рядом с шеей отдельно от тела. */
const dropLoosePieces = (vertices, triangles, isNear) => {
  const places = vertices.map(getPlace);
  const neighbours = new Map();
  for (const corners of triangles)
    for (const i of corners)
      neighbours.set(places[i], [...(neighbours.get(places[i]) ?? []), corners]);
  const loose = new Set();
  const seen = new Set();
  for (const start of triangles) {
    if (seen.has(start)) continue;
    const piece = new Set([start]);
    for (const corners of piece)
      for (const i of corners) for (const next of neighbours.get(places[i])) piece.add(next);
    for (const corners of piece) seen.add(corners);
    if ([...piece].every((corners) => corners.every((i) => isNear(vertices[i].position))))
      for (const corners of piece) loose.add(corners);
  }
  return triangles.filter((corners) => !loose.has(corners));
};

/**
 * Открытый край сетки у шеи: цепочка вершин по порядку. Из нескольких краёв берётся самый
 * низкий — остальные принадлежат прядям волос.
 */
const findEdge = ({ vertices, triangles }, isNear = () => true) => {
  const places = vertices.map(getPlace);
  const edges = new Map();
  for (const corners of triangles)
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 3];
      if (places[from] !== places[to]) edges.set(`${places[from]}|${places[to]}`, [from, to]);
    });
  const next = new Map();
  for (const [key, ends] of edges) {
    const isInner = edges.has(key.split('|').reverse().join('|'));
    if (!isInner && ends.every((i) => isNear(vertices[i].position)))
      next.set(places[ends[0]], ends);
  }
  const chains = [];
  while (next.size > 0) {
    const chain = [];
    let [place] = next.keys();
    while (next.has(place)) {
      const [from, to] = next.get(place);
      next.delete(place);
      chain.push(from);
      place = places[to];
    }
    chains.push(chain);
  }
  const getLowest = (chain) => Math.min(...chain.map((i) => vertices[i].position.y));
  return chains
    .filter((chain) => chain.length > 12)
    .reduce((a, b) => (getLowest(a) < getLowest(b) ? a : b));
};

/** Ближайшее место на поверхности: точка, её треугольник и доли вершин. */
export const createSurface = (vertices, triangles) => {
  const shapes = triangles.map((corners) => ({
    corners,
    shape: new Triangle(...corners.map((i) => vertices[i].position)),
  }));
  const candidate = new Vector3();
  return (point) => {
    let best = { distance: Infinity };
    for (const { corners, shape } of shapes) {
      shape.closestPointToPoint(point, candidate);
      const distance = candidate.distanceToSquared(point);
      if (distance < best.distance) best = { distance, corners, shape, point: candidate.clone() };
    }
    const shares = best.shape.getBarycoord(best.point, new Vector3()) ?? new Vector3(1, 0, 0);
    return { point: best.point, corners: best.corners.map((i) => vertices[i]), shares };
  };
};

/** Четыре самые весомые кости: доля `amount` отдаётся голове, остальное — как у шеи рядом. */
export const mixBones = ({ corners, shares }, headBone, amount) => {
  const total = new Map([[headBone, amount]]);
  corners.forEach(({ bones, weights }, k) =>
    bones.forEach((bone, slot) => {
      const weight = weights[slot] * shares.getComponent(k) * (1 - amount);
      if (weight > 0) total.set(bone, (total.get(bone) ?? 0) + weight);
    }),
  );
  const list = [...total].sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (list.length < 4) list.push([0, 0]);
  const sum = list.reduce((acc, [, weight]) => acc + weight, 0);
  return { bones: list.map(([bone]) => bone), weights: list.map(([, weight]) => weight / sum) };
};

const isSkin = ([red, green, blue]) => red > 70 && red > green * 1.25 && green > blue * 1.1;

/** Средний цвет кожи у шеи — по нему тон новой головы подгоняется под тело. */
export const averageSkin = (vertices, image, isNear) => {
  const colors = vertices
    .filter(({ position }) => isNear(position))
    .map(({ uv }) => image.sample(...uv))
    .filter(isSkin);
  return [0, 1, 2].map((k) => colors.reduce((sum, color) => sum + color[k], 0) / colors.length);
};

/** Насколько цвет похож на кожу, от 0 до 1: не волосы, не глаза и не красная ткань. */
const getSkinShare = ([red, green, blue]) =>
  fade(50, 110, red) *
  fade(1.15, 1.4, red / Math.max(1, green)) *
  fade(1.05, 1.25, green / Math.max(1, blue));

/** Подгоняет тон кожи головы под тело. */
export const matchTone = ({ data, channels }, ours, theirs) => {
  const tone = ours.map((value, k) => value / theirs[k]);
  for (let i = 0; i < data.length; i += channels) {
    const color = [data[i], data[i + 1], data[i + 2]];
    const amount = getSkinShare(color);
    color.forEach((value, k) => {
      data[i + k] = Math.min(255, Math.round(value * (1 + (tone[k] - 1) * amount)));
    });
  }
};

/** Делает кожу одинаково матовой: у тела она блестела как мокрая, и на шее была граница. */
export const matchGloss = (roughness, colors, level = SKIN_ROUGHNESS * 255) => {
  const { data, channels } = roughness;
  for (let i = 0; i < data.length; i += channels) {
    const pixel = (i / channels) * colors.channels;
    const amount = getSkinShare(colors.data.subarray(pixel, pixel + 3));
    data[i + 1] = Math.round(data[i + 1] + (level - data[i + 1]) * amount);
  }
};

/** Полоса шва на текстуре тела: доли её ширины и высоты. */
const SEAM_SIZE = { width: 0.085, height: 0.075, margin: 0.006 };
/**
 * Ищет на текстуре тела место для полосы шва: после среза головы её волосы и лицо
 * свободны. Из подходящих мест берётся самое удалённое от занятых.
 */
const findSeamPlace = (vertices, triangles) => {
  const size = 256;
  const busy = new Uint8Array(size * size);
  for (const corners of triangles) {
    const [a, b, c] = corners.map((i) => vertices[i].uv.map((value) => value * size));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const range = (axis) => [
      Math.max(0, Math.floor(Math.min(a[axis], b[axis], c[axis]))),
      Math.min(size - 1, Math.floor(Math.max(a[axis], b[axis], c[axis]))),
    ];
    const [[left, right], [top, bottom]] = [range(0), range(1)];
    // Клетка занята, если треугольник хотя бы близко: пара точек запаса не помешает.
    const margin = Math.abs(area) < 1e-9 ? -Infinity : -1.5 / Math.sqrt(Math.abs(area));
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const [u, v] = [x + 0.5, y + 0.5];
        const second = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / area;
        const third = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / area;
        if (margin === -Infinity || Math.min(1 - second - third, second, third) >= margin)
          busy[y * size + x] = 1;
      }
  }
  // Сумма занятых клеток в прямоугольнике — за четыре обращения к таблице.
  const sums = new Uint32Array((size + 1) ** 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      sums[(y + 1) * (size + 1) + x + 1] =
        busy[y * size + x] +
        sums[y * (size + 1) + x + 1] +
        sums[(y + 1) * (size + 1) + x] -
        sums[y * (size + 1) + x];
  const count = (left, top, right, bottom) =>
    sums[bottom * (size + 1) + right] -
    sums[top * (size + 1) + right] -
    sums[bottom * (size + 1) + left] +
    sums[top * (size + 1) + left];
  const [width, height] = [SEAM_SIZE.width, SEAM_SIZE.height].map((value) =>
    Math.ceil(value * size),
  );
  let best = { spare: Math.ceil(SEAM_SIZE.margin * size) - 1 };
  for (let y = 0; y + height <= size; y++)
    for (let x = 0; x + width <= size; x++)
      while (true) {
        const spare = best.spare + 1;
        const [left, top, right, bottom] = [
          x - spare,
          y - spare,
          x + width + spare,
          y + height + spare,
        ];
        if (left < 0 || top < 0 || right > size || bottom > size) break;
        if (count(left, top, right, bottom) > 0) break;
        best = { spare, x, y };
      }
  if (best.x === undefined) throw new Error('На текстуре тела нет места для шва шеи');
  return {
    left: best.x / size,
    right: (best.x + width) / size,
    top: best.y / size,
    bottom: (best.y + height) / size,
  };
};

/** На полосе шва рельефа нет. */
const paintFlat = ({ data, width, height, channels }, place) => {
  for (let y = Math.floor(place.top * height) - 8; y < place.bottom * height + 8; y++)
    for (let x = Math.floor(place.left * width) - 8; x < place.right * width + 8; x++)
      [128, 128, 255].forEach((value, k) => (data[(y * width + x) * channels + k] = value));
};

/**
 * Заделывает зазубрины среза: он идёт по рёбрам сетки ступеньками, и на них полоса ломалась бы.
 * Возвращает выровненный край и закрывающие треугольники.
 */
const fillNotches = (chain) => {
  const list = [...chain];
  const patches = [];
  const isNotch = (a, b, c) => {
    const [from, pit, to] = [a, b, c].map(({ vertex }) => vertex.position);
    const width = from.distanceTo(to);
    if (width > 0.026) return false;
    const share = pit.clone().sub(from).dot(to.clone().sub(from)) / width ** 2;
    const level = from.y + (to.y - from.y) * Math.min(1, Math.max(0, share));
    return pit.y < level - 0.0015;
  };
  let i = 1;
  while (i < list.length - 1) {
    const points = [list[i - 1], list[i], list[i + 1]];
    if (!isNotch(...points)) {
      i++;
      continue;
    }
    patches.push(points.map((point) => ({ ...point, level: 1 })));
    list.splice(i, 1);
    i = Math.max(1, i - 1);
  }
  return { list, patches };
};

/**
 * Сшивает два края полосой треугольников: каждый раз выбирается более короткая перемычка.
 * Точка полосы — вершина края и её место вдоль шва от 0 до 1.
 */
const stitch = (upper, lower, center) => {
  const getAngle = ({ position }) => Math.atan2(position.z - center.z, position.x - center.x);
  // Оба края идут в одну сторону и начинаются у затылка, где угол перескакивает через π.
  const arrange = (chain) => {
    const turn = chain.reduce((sum, vertex, i) => {
      const step = getAngle(chain[(i + 1) % chain.length]) - getAngle(vertex);
      return sum + Math.atan2(Math.sin(step), Math.cos(step));
    }, 0);
    const list = turn > 0 ? chain : [...chain].reverse();
    const start = list.reduce(
      (best, vertex, i) => (getAngle(vertex) < getAngle(list[best]) ? i : best),
      0,
    );
    const ordered = [...list.slice(start), ...list.slice(0, start)];
    return [...ordered, ordered[0]].map((vertex, i) => ({ vertex, along: i / list.length }));
  };
  const [top, ragged] = [arrange(upper), arrange(lower)];
  const { list: bottom, patches } = fillNotches(ragged);
  const getDistance = (a, b) => a.vertex.position.distanceTo(b.vertex.position);
  const faces = [...patches];
  let [i, j] = [0, 0];
  while (i < top.length - 1 || j < bottom.length - 1) {
    const isTopNext =
      j === bottom.length - 1 ||
      (i < top.length - 1 &&
        getDistance(top[i + 1], bottom[j]) < getDistance(top[i], bottom[j + 1]));
    const ends = [
      { ...top[i], level: 0 },
      { ...bottom[j], level: 1 },
    ];
    faces.push([...ends, isTopNext ? { ...top[++i], level: 0 } : { ...bottom[++j], level: 1 }]);
  }
  return { top, bottom: ragged, faces };
};

const getFaceNormal = (points) => {
  const [a, b, c] = points.map(({ vertex }) => vertex.position);
  return b.clone().sub(a).cross(c.clone().sub(a));
};

/** Выравнивает нормали вдоль шва, чтобы на нём не было излома света. */
const smoothSeam = ({ faces }, groups) => {
  const sums = new Map();
  for (const face of faces) {
    const normal = getFaceNormal(face);
    for (const { vertex } of face) {
      const place = getPlace(vertex);
      sums.set(place, (sums.get(place) ?? new Vector3()).add(normal));
    }
  }
  for (const vertices of groups) {
    const own = new Map();
    for (const vertex of vertices) {
      const place = getPlace(vertex);
      if (sums.has(place)) own.set(place, (own.get(place) ?? new Vector3()).add(vertex.normal));
    }
    for (const vertex of vertices) {
      const place = getPlace(vertex);
      if (!own.has(place)) continue;
      const seam = sums.get(place).clone().normalize();
      vertex.normal = own.get(place).clone().normalize().add(seam).normalize();
    }
  }
};

/** Красит полосу шва: сверху цвет новой шеи, снизу — старой. */
const paintSeam = ({ top, bottom, place }, upper, lower) => {
  const { width, height, channels } = upper;
  const pick = (chain, image, along) => {
    const index = Math.min(chain.length - 2, Math.floor(along * (chain.length - 1)));
    const share = along * (chain.length - 1) - index;
    const [from, to] = [chain[index], chain[index + 1]].map(({ vertex }) =>
      image.sample(...vertex.uv),
    );
    return from.map((value, k) => value + (to[k] - value) * share);
  };
  const [left, right] = [place.left, place.right].map((u) => Math.round(u * width));
  const [first, last] = [place.top, place.bottom].map((v) => Math.round(v * height));
  const margin = 8;
  // Соседние вершины среза попали на разные пятна: вдоль шеи цвет растушёван.
  const soften = (chain, image, along) => {
    const steps = Array.from({ length: 13 }, (_, i) => (i - 6) / 60);
    const colors = steps.map((step) => pick(chain, image, (along + step + 1) % 1));
    return [0, 1, 2].map((k) => colors.reduce((sum, color) => sum + color[k], 0) / colors.length);
  };
  for (let x = left - margin; x < right + margin; x++) {
    const along = Math.min(1, Math.max(0, (x - left) / (right - left)));
    const exact = [pick(top, lower, along), pick(bottom, upper, along)];
    const soft = [soften(top, lower, along), soften(bottom, upper, along)];
    for (let y = first - margin; y < last + margin; y++) {
      const level = fade(first, last, y);
      const offset = (y * width + x) * channels;
      for (let k = 0; k < 3; k++) {
        const [edge, inner] = [exact, soft].map(
          ([above, below]) => above[k] + (below[k] - above[k]) * level,
        );
        upper.data[offset + k] = Math.round(edge + (inner - edge) * 4 * level * (1 - level));
      }
    }
  }
};

/**
 * @param headDocument отдельно сгенерированная голова с шеей, смотрит на +x
 * @param head    поправка к посадке головы — та же, что у модели
 * @param scale, eyes, forward, middle куда и в каком размере приставить новую голову
 */
export const replaceHead =
  (headDocument, { head, ...placement }) =>
  async (document) => {
    const body = readBody(document, head);
    const fresh = readHead(headDocument, placement);
    const headBone = body.names.indexOf('Head');
    const getLevel = createNeckLevel(body.neck);
    const collar = findEdge(fresh).map((i) => fresh.vertices[i]);
    const center = collar
      .reduce((sum, { position }) => sum.add(position), new Vector3())
      .divideScalar(collar.length);
    const getEdgeDistance = (position) =>
      Math.min(...collar.map((vertex) => vertex.position.distanceTo(position)));

    // Срезаем прежнюю голову и ту часть шеи, на место которой встаёт новая.
    const getAngle = ({ x, z }) => Math.atan2(z - center.z, x - center.x);
    const getRadius = ({ x, z }) => Math.hypot(x - center.x, z - center.z);
    const getCollar = (position) => {
      const difference = ({ position: point }) => {
        const angle = getAngle(point) - getAngle(position);
        return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
      };
      return collar.reduce((a, b) => (difference(a) < difference(b) ? a : b)).position;
    };
    const isOldHead = body.vertices.map(({ position, bones, weights }) => {
      if (getLevel(position) < 0.845 || getRadius(position) > 0.1) return false;
      const headWeight = bones.reduce(
        (sum, bone, k) => sum + (HEAD_BONES.test(body.names[bone]) ? weights[k] : 0),
        0,
      );
      return (
        headWeight > 0.6 ||
        getLevel(position) > 0.9 ||
        getRadius(position) < getRadius(getCollar(position)) + GAP ||
        // Спереди над шеей нависает прежняя челюсть.
        (getRadius(position) < 0.065 &&
          Math.abs(getAngle(position)) < 1.2 &&
          position.y > getCollar(position).y - GAP * 2)
      );
    });
    const kept = dropLoosePieces(
      body.vertices,
      body.triangles.filter((corners) => !corners.some((i) => isOldHead[i])),
      (position) => getLevel(position) > 0.84 && getRadius(position) < 0.1,
    );
    const cutEdge = findEdge(
      { vertices: body.vertices, triangles: kept },
      (position) => getLevel(position) > 0.82 && getRadius(position) < 0.1,
    ).map((i) => body.vertices[i]);

    // У среза новая шея движется как старая, выше — вместе с головой.
    const nearNeck = kept.filter((corners) =>
      corners.every((i) => {
        const { position } = body.vertices[i];
        return getLevel(position) > 0.8 && getRadius(position) < 0.11;
      }),
    );
    const findOnBody = createSurface(body.vertices, nearNeck);
    for (const vertex of fresh.vertices) {
      const { position } = vertex;
      const amount = Math.max(
        fade(0, FLEX, getEdgeDistance(position)),
        fade(0.034, 0.046, position.x),
      );
      Object.assign(
        vertex,
        amount === 1
          ? { bones: [headBone, 0, 0, 0], weights: [1, 0, 0, 0] }
          : mixBones(findOnBody(position), headBone, amount),
      );
    }

    const seam = {
      ...stitch(collar, cutEdge, center),
      place: findSeamPlace(body.vertices, kept),
    };
    // Все грани полосы обойдены в одну сторону; если это изнанка, переворачиваем разом.
    const outward = seam.faces.reduce((sum, face) => {
      const middle = face.reduce((total, { vertex }) => total.add(vertex.position), new Vector3());
      return sum + getFaceNormal(face).dot(middle.divideScalar(3).sub(center).setY(0));
    }, 0);
    if (outward < 0) for (const face of seam.faces) face.reverse();
    const keptVertices = [...new Set(kept.flat())].map((i) => body.vertices[i]);
    smoothSeam(seam, [keptVertices, fresh.vertices]);

    // Текстуры: сверху тело, снизу голова.
    const material = body.primitive.getMaterial();
    const isNearNeck = (position) => getEdgeDistance(position) < 0.035;
    let colors;
    for (const slot of ['BaseColor', 'Normal', 'MetallicRoughness']) {
      const texture = material[`get${slot}Texture`]();
      const upper = await readImage(texture);
      const { width, height, channels } = upper;
      const lower = await readImage(fresh.material[`get${slot}Texture`](), width, height);
      if (slot === 'BaseColor') {
        const [ours, theirs] = [
          averageSkin(keptVertices, upper, isNearNeck),
          averageSkin(fresh.vertices, lower, isNearNeck),
        ];
        matchTone(lower, ours, theirs);
        colors = [upper, lower];
      }
      if (slot === 'MetallicRoughness')
        [upper, lower].forEach((image, i) => matchGloss(image, colors[i]));
      if (slot === 'Normal') paintFlat(upper, seam.place);
      else paintSeam(seam, upper, lower);
      const image = await sharp(Buffer.concat([upper.data, lower.data]), {
        raw: { width, height: height * 2, channels },
      })
        .png()
        .toBuffer();
      texture.setImage(image).setMimeType('image/png');
    }

    writeMesh(document, body, fresh, kept, seam);
  };

const writeMesh = (document, { primitive, turns, toWorld, vertices: old }, fresh, kept, seam) => {
  const { place } = seam;
  const [buffer] = document.getRoot().listBuffers();
  const vertices = [
    ...old.map((vertex) => ({ ...vertex, uv: [vertex.uv[0], vertex.uv[1] / 2] })),
    ...fresh.vertices.map((vertex) => ({ ...vertex, uv: [vertex.uv[0], (vertex.uv[1] + 1) / 2] })),
    ...seam.faces.flat().map(({ vertex, along, level }) => ({
      ...vertex,
      uv: [
        place.left + (place.right - place.left) * along,
        (place.top + (place.bottom - place.top) * level) / 2,
      ],
    })),
  ].map((vertex) => {
    // Выпрямление головы ещё впереди: ставим вершину так, чтобы после него она встала на место.
    const matrix = blendTurns(turns, vertex.bones, vertex.weights).multiply(toWorld).invert();
    return {
      ...vertex,
      position: vertex.position.clone().applyMatrix4(matrix).toArray(),
      normal: vertex.normal.clone().transformDirection(matrix).toArray(),
    };
  });
  const indices = [
    ...kept.flat(),
    ...fresh.triangles.flatMap((corners) => corners.map((i) => i + old.length)),
    ...seam.faces.flat().map((_, i) => i + old.length + fresh.vertices.length),
  ];
  const accessor = (type, array) =>
    document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const attributes = [
    ['POSITION', 'VEC3', Float32Array, 'position'],
    ['NORMAL', 'VEC3', Float32Array, 'normal'],
    ['TEXCOORD_0', 'VEC2', Float32Array, 'uv'],
    ['JOINTS_0', 'VEC4', Uint16Array, 'bones'],
    ['WEIGHTS_0', 'VEC4', Float32Array, 'weights'],
  ];
  for (const semantic of primitive.listSemantics()) primitive.setAttribute(semantic, null);
  for (const [semantic, type, ArrayType, name] of attributes)
    primitive.setAttribute(
      semantic,
      accessor(type, new ArrayType(vertices.flatMap((vertex) => vertex[name]))),
    );
  primitive.setIndices(accessor('SCALAR', new Uint32Array(indices)));
};
