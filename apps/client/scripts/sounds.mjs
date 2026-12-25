/**
 * Звуки навыков, собранные кодом: public/sounds/<имя>.wav.
 *
 * Запуск: pnpm --filter client assets:sounds
 *
 * Каждый звук — сумма слоёв: `tone` — тон, `air` — шум, пропущенный через полосу частот. Время —
 * секунды, оно совпадает с движением и правилами навыка. Чтобы звук не резал слух, верх срезан
 * общим фильтром, начало слоёв плавное, а пик заметно ниже предела.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 32000;
const TAU = Math.PI * 2;
const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** Случайность с зерном: одинаковый запуск даёт одинаковый файл. */
const createRandom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Плавное нарастание за `rise` и затухание вдвое каждые `half` секунд. */
const strike = (rise, half) => (t) =>
  Math.sin(clamp01(t / rise) * (Math.PI / 2)) ** 2 * 0.5 ** (Math.max(0, t - rise) / half);
/** Горка: от нуля к единице к моменту `top` и обратно к нулю к `end`. */
const swell =
  (top, end, power = 2) =>
  (t) =>
    t < top
      ? clamp01(t / top) ** power
      : Math.cos(clamp01((t - top) / (end - top)) * (Math.PI / 2)) ** 2;
/** Частота, плавно переходящая от `a` к `b` за `time`. */
const glide = (a, b, time) => (t) => a * (b / a) ** clamp01(t / time);

const createMix = (seconds, seed) => {
  const mix = new Float32Array(Math.ceil(seconds * RATE));
  const random = createRandom(seed);
  const add = (at, length, sample) => {
    const from = Math.round(at * RATE);
    const count = Math.min(mix.length - from, Math.round(length * RATE));
    for (let i = 0; i < count; i++) mix[from + i] += sample(i / RATE);
  };
  return {
    mix,
    /** Тон с мягкими обертонами: `overtones` — громкость второго, третьего и так далее. */
    tone({ at = 0, length, pitch, shape, volume, overtones = [], wobble }) {
      let phase = random() * TAU;
      add(at, length, (t) => {
        phase += (TAU * pitch(t)) / RATE;
        const voice = overtones.reduce(
          (sum, v, k) => sum + v * Math.sin(phase * (k + 2)),
          Math.sin(phase),
        );
        return voice * shape(t) * volume * (wobble ? wobble(t) : 1);
      });
    },
    /** Шум вокруг частоты `pitch`; `width` — ширина полосы, доля частоты. */
    air({ at = 0, length, pitch, width, shape, volume, wobble }) {
      // Два одинаковых фильтра подряд: полоса получается без шипящего хвоста вверху.
      const stages = [
        { low: 0, band: 0 },
        { low: 0, band: 0 },
      ];
      add(at, length, (t) => {
        const g = Math.tan((Math.PI * Math.min(pitch(t), RATE * 0.4)) / RATE);
        let signal = random() * 2 - 1;
        for (const stage of stages) {
          const high = (signal - stage.low - (g + width) * stage.band) / (1 + g * (g + width));
          const band = g * high + stage.band;
          const low = g * band + stage.low;
          stage.band = g * high + band;
          stage.low = g * band + low;
          signal = band * width;
        }
        return signal * shape(t) * volume * (wobble ? wobble(t) : 1);
      });
    },
  };
};

/** Срезает верх: простой фильтр, пройденный дважды. */
const soften = (mix, cutoff) => {
  const share = 1 - Math.exp((-TAU * cutoff) / RATE);
  for (let pass = 0; pass < 2; pass++) {
    let level = 0;
    for (let i = 0; i < mix.length; i++) mix[i] = level += (mix[i] - level) * share;
  }
};

/** Лёгкое эхо открытого места: россыпь тихих повторов, каждый глуше прежнего. */
const addSpace = (mix, amount, seed) => {
  const random = createRandom(seed);
  const wet = new Float32Array(mix.length);
  for (let k = 0; k < 90; k++) {
    const delay = 0.018 + random() ** 1.4 * 0.62;
    const gain = (random() < 0.5 ? -1 : 1) * Math.exp(-delay * 6.5) * 0.16;
    const shift = Math.round(delay * RATE);
    for (let i = shift; i < mix.length; i++) wet[i] += mix[i - shift] * gain;
  }
  soften(wet, 1800);
  for (let i = 0; i < mix.length; i++) mix[i] += wet[i] * amount;
};

/** Приводит к нужному пику, мягко прижимая выбросы, и гасит самый конец. */
const finish = (mix, peak) => {
  const top = mix.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const tail = Math.round(0.08 * RATE);
  mix.forEach((value, i) => {
    const fade = Math.min(1, (mix.length - i) / tail);
    mix[i] = (Math.tanh((value / top) * 1.5) / Math.tanh(1.5)) * peak * fade;
  });
};

/**
 * «Волна клинка»: энергия копится до 0,9 с, короткий провал — и на первой секунде выброс. Времена —
 * из sword-wave.mjs.
 */
const swordWave = () => {
  const { mix, tone, air } = createMix(2.7, 11);
  const HIT = 0.96;
  // Меч заводят к боку: короткий тихий взмах.
  air({
    at: 0.04,
    length: 0.4,
    pitch: glide(380, 760, 0.25),
    width: 0.8,
    shape: swell(0.13, 0.36),
    volume: 2,
  });
  // Гул поднимается и дрожит всё чаще, а перед ударом обрывается.
  const tremble = (t) => 1 - 0.3 * (0.5 + 0.5 * Math.sin(TAU * (4 * t + 4.5 * t * t)));
  const rise = swell(0.6, 0.71, 1.5);
  const hum = (from, to, volume, overtones) =>
    tone({
      at: 0.24,
      length: 0.72,
      pitch: glide(from, to, 0.62),
      shape: rise,
      volume,
      overtones,
      wobble: tremble,
    });
  hum(98, 147, 0.2, [0.7, 0.5, 0.28, 0.12]);
  hum(147.3, 220.8, 0.16, [0.6, 0.35, 0.14]);
  // Воздух стягивается к клинку.
  air({
    at: 0.24,
    length: 0.72,
    pitch: glide(320, 1500, 0.62),
    width: 0.45,
    shape: rise,
    volume: 2.4,
    wobble: tremble,
  });
  // Тихие искры энергии: пентатоника, без резкого верха.
  [440, 523.3, 587.3, 698.5, 784, 880].forEach((note, i) =>
    tone({
      at: 0.32 + i * 0.09,
      length: 0.5,
      pitch: () => note,
      shape: strike(0.02, 0.07),
      volume: 0.06 + i * 0.01,
      overtones: [0.12],
    }),
  );
  // Выброс: низкий толчок, свист клинка и уходящая вдаль волна.
  tone({
    at: HIT,
    length: 1,
    pitch: glide(170, 55, 0.24),
    shape: strike(0.01, 0.1),
    volume: 0.62,
    overtones: [0.45, 0.2, 0.08],
  });
  air({
    at: HIT - 0.05,
    length: 0.5,
    pitch: glide(620, 1500, 0.1),
    width: 0.7,
    shape: swell(0.09, 0.36),
    volume: 4,
  });
  air({
    at: HIT,
    length: 1.5,
    pitch: glide(1300, 260, 0.95),
    width: 0.65,
    shape: strike(0.04, 0.22),
    volume: 4.1,
  });
  [220, 330, 440, 554.4].forEach((note, i) =>
    tone({
      at: HIT + 0.02 + i * 0.018,
      length: 1.5,
      pitch: glide(note * 1.02, note, 0.2),
      shape: strike(0.05, 0.26),
      volume: 0.2 - i * 0.03,
      overtones: [0.2, 0.06],
      wobble: (t) => 1 - 0.15 * Math.sin(TAU * 5 * t),
    }),
  );
  soften(mix, 5200);
  addSpace(mix, 0.75, 5);
  finish(mix, 0.6);
  return mix;
};

/** «Сокрушительный удар»: замах ноги и тяжёлый глухой толчок на 0,4 с. */
const heavyStrike = () => {
  const { mix, tone, air } = createMix(1.4, 23);
  const HIT = 0.39;
  air({
    at: 0.12,
    length: 0.42,
    pitch: glide(280, 900, 0.26),
    width: 0.8,
    shape: swell(0.24, 0.34),
    volume: 3.4,
  });
  tone({
    at: HIT,
    length: 0.8,
    pitch: glide(165, 58, 0.16),
    shape: strike(0.006, 0.075),
    volume: 0.75,
    overtones: [0.5, 0.25, 0.1],
  });
  // Сам удар: плотный хлопок в середине, где его слышно и на маленьких колонках.
  air({
    at: HIT,
    length: 0.35,
    pitch: glide(850, 320, 0.16),
    width: 0.9,
    shape: strike(0.004, 0.04),
    volume: 7.5,
  });
  air({
    at: HIT + 0.03,
    length: 0.8,
    pitch: glide(560, 190, 0.6),
    width: 0.7,
    shape: strike(0.04, 0.13),
    volume: 3,
  });
  soften(mix, 4600);
  addSpace(mix, 0.6, 9);
  finish(mix, 0.58);
  return mix;
};

/** «Вихрь меча»: замах, клинок трижды проносится мимо, приземление на 0,86 с. */
const swordSpin = () => {
  const { mix, tone, air } = createMix(1.8, 37);
  air({
    at: 0.03,
    length: 0.34,
    pitch: glide(300, 520, 0.22),
    width: 0.9,
    shape: swell(0.14, 0.32),
    volume: 1.6,
  });
  // Каждый пролёт клинка — свист, который приближается и уходит; средний самый громкий.
  [
    [0.3, 0.9, 2.1],
    [0.47, 1.1, 3.2],
    [0.64, 0.95, 2.4],
  ].forEach(([at, height, volume]) => {
    air({
      at,
      length: 0.34,
      pitch: (t) => height * (480 + 780 * Math.sin(Math.min(1, t / 0.3) * Math.PI)),
      width: 0.6,
      shape: swell(0.13, 0.32, 1.6),
      volume,
    });
    tone({
      at,
      length: 0.34,
      pitch: (t) => height * (150 + 70 * Math.sin(Math.min(1, t / 0.3) * Math.PI)),
      shape: swell(0.13, 0.32, 1.6),
      volume: volume * 0.085,
      overtones: [0.5, 0.3, 0.12],
    });
  });
  // Воздух, который вихрь увлекает за собой, ещё кружит после оборота.
  air({
    at: 0.36,
    length: 1.3,
    pitch: glide(420, 230, 1.1),
    width: 0.8,
    shape: swell(0.4, 1.25, 1.2),
    volume: 1.5,
    wobble: (t) => 0.75 + 0.25 * Math.sin(TAU * 5.5 * t),
  });
  // Приземление.
  tone({
    at: 0.85,
    length: 0.6,
    pitch: glide(140, 58, 0.14),
    shape: strike(0.008, 0.06),
    volume: 0.34,
    overtones: [0.45, 0.2],
  });
  air({
    at: 0.85,
    length: 0.4,
    pitch: glide(620, 240, 0.2),
    width: 0.9,
    shape: strike(0.006, 0.05),
    volume: 2.4,
  });
  soften(mix, 4800);
  addSpace(mix, 0.6, 14);
  finish(mix, 0.55);
  return mix;
};

/** «Аура меча»: меч поднимают, на 0,6 с он загорается — мягкий аккорд и вздох пламени. */
const swordAura = () => {
  const { mix, tone, air } = createMix(2.6, 53);
  const LIT = 0.58;
  air({
    at: 0.04,
    length: 0.5,
    pitch: glide(320, 700, 0.35),
    width: 0.8,
    shape: swell(0.2, 0.46),
    volume: 1.3,
  });
  tone({
    at: 0.12,
    length: 0.56,
    pitch: glide(147, 220, 0.46),
    shape: swell(0.44, 0.54, 1.6),
    volume: 0.2,
    overtones: [0.5, 0.25, 0.1],
  });
  // Пламя занимается и ровно гудит, угасая.
  air({
    at: LIT - 0.04,
    length: 1.9,
    pitch: glide(1050, 380, 1.1),
    width: 0.6,
    shape: strike(0.09, 0.34),
    volume: 2.6,
    wobble: (t) => 0.8 + 0.2 * Math.sin(TAU * 7 * t),
  });
  tone({
    at: LIT,
    length: 0.9,
    pitch: glide(130, 73, 0.3),
    shape: strike(0.02, 0.13),
    volume: 0.4,
    overtones: [0.45, 0.2],
  });
  // Аккорд раскрывается снизу вверх.
  [293.7, 440, 587.3, 740].forEach((note, i) =>
    tone({
      at: LIT + 0.02 + i * 0.055,
      length: 1.8,
      pitch: () => note,
      shape: strike(0.06, 0.36),
      volume: 0.23 - i * 0.035,
      overtones: [0.22, 0.07],
      wobble: (t) => 1 - 0.12 * Math.sin(TAU * 4.5 * t + i),
    }),
  );
  soften(mix, 4600);
  addSpace(mix, 0.8, 21);
  finish(mix, 0.5);
  return mix;
};

/** Моно, 16 бит. */
const encodeWav = (mix) => {
  const data = Buffer.alloc(44 + mix.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + mix.length * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(mix.length * 2, 40);
  mix.forEach((value, i) => data.writeInt16LE(Math.round(value * 32767), 44 + i * 2));
  return data;
};

const SOUNDS = {
  sword_wave: swordWave,
  sword_spin: swordSpin,
  sword_aura: swordAura,
  heavy_strike: heavyStrike,
};

const output = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/sounds');
await mkdir(output, { recursive: true });
for (const [name, create] of Object.entries(SOUNDS)) {
  const file = encodeWav(create());
  await writeFile(path.join(output, `${name}.wav`), file);
  console.log(`✔ ${name}.wav ${(file.length / 1024).toFixed(0)} КБ`);
}
