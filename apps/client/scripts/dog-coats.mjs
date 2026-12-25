import sharp from 'sharp';
import { Vector3 } from 'three';
import { readBody } from './skinned-body.mjs';
import { fbm, smoothstep } from './world-kit/noise.mjs';

/**
 * Окрасы собаки. Модель и развёртка одни, а текстур несколько: рисунок шерсти берётся с
 * исходной, цвет — из описания. Для каждой точки текстуры известно, где она на теле, поэтому
 * спина, брюхо, маска и носочки ложатся на свои места без ручной разметки.
 *
 * Новый окрас — запись в COATS и строка в `content/creatures/dogs.ts`.
 */
const COATS = {
  sandy: {
    back: '#80542d',
    side: '#a87a48',
    belly: '#cbb48f',
    socks: { color: '#c4ab83', height: 0.1 },
    muzzle: '#bd9c6e',
  },
  grey: {
    back: '#363a40',
    side: '#747a81',
    belly: '#c4c1ba',
    socks: { color: '#c0bdb5', height: 0.24 },
    muzzle: '#c8c5be',
    mask: '#c2bfb8',
    eyes: '#8cc4e8',
  },
  black: {
    back: '#262322',
    side: '#35302d',
    belly: '#43372f',
    socks: { color: '#7a5030', height: 0.17 },
    muzzle: '#74492a',
    chest: '#7d5333',
    brows: '#8a5c33',
    eyes: '#d99a3e',
  },
};

/** Глаза: середина в осях исходника и радиус. Их красит только `eyes`, шерсть обходит. */
const EYES = [new Vector3(0.0305, 0.5215, 0.394), new Vector3(-0.044, 0.5285, 0.3995)];
const EYE_RADIUS = 0.0135;
const BROWS = [new Vector3(0.036, 0.562, 0.372), new Vector3(-0.052, 0.57, 0.378)];
/** Насколько рисунок шерсти темнит и светлит окрас. */
const FUR = { contrast: 1.15, brightest: 1.25 };
/** Темнее этой доли средней яркости — нос, губы, когти и веки: они у всех собак чёрные. */
const BARE = { full: 0.42, none: 0.6 };
/** На сколько точек цвет заходит за край куска развёртки, чтобы швы не светились. */
const BLEED = 10;

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

/** Насколько точка может быть за краем треугольника, если других на неё нет: ловит самые тонкие. */
const NEAR = 0.8;

/** Для каждой точки текстуры — место на теле и нормаль; пусто, где модели нет. */
const mapSurface = ({ vertices, indices }, size) => {
  const surface = new Float32Array(size * size * 6);
  const filled = new Uint8Array(size * size);
  // Сначала точки внутри треугольников, потом те, что лишь задеты краем.
  const passes = [0.001, NEAR].flatMap((slack) =>
    Array.from({ length: indices.length / 3 }, (_, t) => ({ i: t * 3, slack })),
  );
  for (const { i, slack } of passes) {
    const corners = [0, 1, 2].map((k) => vertices[indices[i + k]]);
    const [a, b, c] = corners.map(({ uv }) => [uv[0] * size, uv[1] * size]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    /** Запас в точках текстуры, пересчитанный в доли треугольника. */
    const [overB, overC, overA] = [
      [c, a],
      [a, b],
      [b, c],
    ].map(([from, to]) => (slack * Math.hypot(to[0] - from[0], to[1] - from[1])) / Math.abs(area));
    const range = (axis) => [
      Math.max(0, Math.floor(Math.min(a[axis], b[axis], c[axis]) - slack)),
      Math.min(size - 1, Math.ceil(Math.max(a[axis], b[axis], c[axis]) + slack)),
    ];
    const [[left, right], [top, bottom]] = [range(0), range(1)];
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const v = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area;
        const w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area;
        if (v < -overB || w < -overC || v + w > 1 + overA) continue;
        if (slack === NEAR && filled[y * size + x]) continue;
        const share = [1 - v - w, v, w];
        const at = (y * size + x) * 6;
        filled[y * size + x] = 1;
        ['x', 'y', 'z'].forEach((axis, k) => {
          surface[at + k] = corners.reduce((sum, p, j) => sum + p.position[axis] * share[j], 0);
          surface[at + 3 + k] = corners.reduce((sum, p, j) => sum + p.normal[axis] * share[j], 0);
        });
      }
  }
  return { surface, filled };
};

/** Цвет окраса в этом месте тела, sRGB. */
const paintAt = (coat, position, normal) => {
  const { x, y, z } = position;
  const mottled = fbm((x + 1) * 1.2, (z + y + 2) * 1.2, 12, 12, 7, 3) - 0.5;
  const rough = mottled * 0.7;
  const isHead = smoothstep(0.24, 0.32, z + (y - 0.45) * 0.3);
  // Вдоль спины темнее, к брюху светлее.
  const height = (y - 0.33) / 0.12;
  let color = mix(
    coat.side,
    coat.back,
    smoothstep(0.05, 0.8, normal.y * 0.55 + height * 0.5 + rough),
  );
  const under = smoothstep(0.15, 0.75, -normal.y + rough) * smoothstep(0.42, 0.34, y);
  color = mix(color, coat.belly, under);
  if (coat.chest) {
    const front = smoothstep(0.35, 0.75, normal.z + rough) * smoothstep(0.44, 0.38, y);
    color = mix(color, coat.chest, front * smoothstep(0.12, 0.2, z) * smoothstep(0.17, 0.24, y));
  }
  const { socks } = coat;
  color = mix(
    color,
    socks.color,
    smoothstep(socks.height + 0.05, socks.height - 0.03, y + rough * 0.12),
  );
  if (coat.mask) {
    // Светлые щёки и лоб вокруг глаз, тёмная полоса посередине.
    const side = smoothstep(0.012, 0.03, Math.abs(x + 0.007) + rough * 0.01);
    const cheeks = smoothstep(0.56, 0.52, y + rough * 0.02) * smoothstep(0.32, 0.37, z);
    color = mix(color, coat.mask, cheeks * Math.max(side, smoothstep(0.5, 0.48, y)));
  }
  const muzzle =
    smoothstep(0.405, 0.435, z + rough * 0.02) * smoothstep(0.525, 0.495, y + rough * 0.01);
  color = mix(color, coat.muzzle, muzzle * isHead);
  if (coat.brows)
    for (const brow of BROWS)
      color = mix(color, coat.brows, smoothstep(0.018, 0.01, position.distanceTo(brow)));
  return color;
};

/** Растягивает цвет за края кусков развёртки. */
const bleed = (pixels, filled, size) => {
  let border = filled;
  for (let round = 0; round < BLEED; round++) {
    const next = Uint8Array.from(border);
    for (let i = 0; i < border.length; i++) {
      if (border[i]) continue;
      const x = i % size;
      const near = [x > 0 && i - 1, x < size - 1 && i + 1, i - size, i + size].filter(
        (k) => k !== false && border[k],
      );
      if (near.length === 0) continue;
      for (let c = 0; c < 3; c++)
        pixels[i * 3 + c] = near.reduce((sum, k) => sum + pixels[k * 3 + c], 0) / near.length;
      next[i] = 1;
    }
    border = next;
  }
};

/** Текстуры всех окрасов: имя → картинка. Вызывать для исходника, пока модель не тронута. */
export const paintCoats = async (document, size) => {
  const body = readBody(document);
  const texture = body.primitive.getMaterial().getBaseColorTexture();
  const source = await sharp(texture.getImage(), { failOn: 'none' })
    .resize(size, size)
    .removeAlpha()
    .raw()
    .toBuffer();
  const { surface, filled } = mapSurface(body, size);
  const luminance = (i) =>
    0.3 * source[i * 3] + 0.59 * source[i * 3 + 1] + 0.11 * source[i * 3 + 2];
  let [sum, count] = [0, 0];
  for (let i = 0; i < filled.length; i++)
    if (filled[i]) {
      sum += luminance(i);
      count++;
    }
  const average = sum / count;

  const [position, normal] = [new Vector3(), new Vector3()];
  const paint = (coat) => {
    const pixels = Buffer.from(source);
    for (let i = 0; i < filled.length; i++) {
      // Фон между кусками: вдали он подмешивается к шерсти и на тёмной светился бы крапинками.
      if (!filled[i]) {
        for (let c = 0; c < 3; c++) pixels[i * 3 + c] = coat.side[c];
        continue;
      }
      position.fromArray(surface, i * 6);
      normal.fromArray(surface, i * 6 + 3).normalize();
      const toEye = Math.min(...EYES.map((eye) => eye.distanceTo(position)));
      const isEye = smoothstep(EYE_RADIUS, EYE_RADIUS * 0.85, toEye);
      const light = luminance(i) / average;
      const bare = smoothstep(BARE.none, BARE.full, light);
      const fur = Math.min(FUR.brightest, light ** FUR.contrast);
      const color = paintAt(coat, position, normal);
      for (let c = 0; c < 3; c++) {
        const own = source[i * 3 + c];
        // Кожа вокруг носа и век тёмная сама по себе, без коричневого оттенка исходника.
        const skin = luminance(i) * 0.8;
        const painted = Math.min(255, color[c] * fur);
        const iris = coat.eyes ? own * (coat.eyes[c] / 110) : own;
        const outside = painted + (skin - painted) * bare;
        pixels[i * 3 + c] = Math.round(outside + (Math.min(255, iris) - outside) * isEye);
      }
    }
    bleed(pixels, filled, size);
    return sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 88, smartSubsample: true })
      .toBuffer();
  };

  const read = (value) =>
    typeof value === 'string' ? parse(value) : { ...value, color: parse(value.color) };
  return Object.fromEntries(
    await Promise.all(
      Object.entries(COATS).map(async ([name, coat]) => [
        name,
        await paint(
          Object.fromEntries(Object.entries(coat).map(([key, value]) => [key, read(value)])),
        ),
      ]),
    ),
  );
};
