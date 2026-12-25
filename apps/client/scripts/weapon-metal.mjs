import sharp from 'sharp';

/**
 * Карта металла для моделей, у которых генератор её не сделал: сталь узнаём по цвету. Она
 * светлая и чуть розоватая от запечённого света, кость — светлая и желтоватая, ткань и
 * свечение — насыщенные. Тёмные пластины считаем воронёной сталью.
 *
 * Игра ищет сталь по нейтральному цвету (engine/materials/shine.ts), поэтому розовый налёт с неё
 * заодно снимаем.
 */
const PALE_STEEL = { metal: 1, rough: 0.42 };
const DARK_STEEL = { metal: 0.7, rough: 0.55 };
const OTHER = { metal: 0, rough: 0.85 };
/** Какую долю оттенка сталь теряет и насколько темнеет: почти белой некуда светлеть при заточке. */
const NEUTRALIZE = 0.8;
const STEEL_TONE = 0.62;

const ramp = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const paintMetal = async (document, material) => {
  const base = material.getBaseColorTexture();
  if (!base) return;
  const { data, info } = await sharp(base.getImage(), { failOn: 'none' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const surface = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const lightest = Math.max(r, g, b);
    const saturation = 1 - Math.min(r, g, b) / Math.max(1, lightest);
    // У кости синего заметно меньше, чем зелёного, у розоватой стали — почти поровну.
    const pink = ramp(-8, 8, r - g - (g - b));
    const pale = ramp(110, 150, lightest) * ramp(0.42, 0.3, saturation) * pink;
    const dark = ramp(110, 80, lightest) * ramp(0.62, 0.45, saturation);
    const mix = (key) =>
      OTHER[key] + (PALE_STEEL[key] - OTHER[key]) * pale + (DARK_STEEL[key] - OTHER[key]) * dark;
    surface[i] = 255;
    surface[i + 1] = Math.round(mix('rough') * 255);
    surface[i + 2] = Math.round(mix('metal') * 255);

    const gray = 0.3 * r + 0.59 * g + 0.11 * b;
    const tone = 1 + (STEEL_TONE - 1) * pale;
    for (const [k, value] of [r, g, b].entries())
      data[i + k] = Math.round((value + (gray - value) * NEUTRALIZE * pale) * tone);
  }
  const raw = { width: info.width, height: info.height, channels: 3 };
  const encode = (pixels) => sharp(pixels, { raw }).png().toBuffer();
  base.setImage(await encode(data)).setMimeType('image/png');
  const texture = document
    .createTexture(`${material.getName()}_metal`)
    .setImage(await encode(surface))
    .setMimeType('image/png');
  material.setMetallicRoughnessTexture(texture).setRoughnessFactor(1);
};
