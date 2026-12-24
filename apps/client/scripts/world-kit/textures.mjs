/**
 * Процедурные бесшовные текстуры. Каждая функция получает u, v (0..1) и возвращает
 * цвет и высоту; из высоты строится карта нормалей.
 */
import sharp from 'sharp';
import { cells, clamp, createRandom, fbm, hash, lerp, smoothstep } from './noise.mjs';

const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((channel, i) => lerp(channel, b[i], clamp(t)));
const shade = (color, factor) => color.map((channel) => channel * factor);

const roofTiles = (light, dark, moss) => (u, v) => {
  const columns = 6;
  const rows = 6;
  const column = Math.floor(u * columns);
  const row = Math.floor(v * rows);
  const cu = u * columns - column;
  const cv = v * rows - row;
  // Выпуклая черепица-«полуцилиндр» между вогнутыми желобами.
  const isRib = cu < 0.46;
  const rib = isRib ? Math.sin((cu / 0.46) * Math.PI) : 0;
  const pan = isRib ? 0 : Math.sin(((cu - 0.46) / 0.54) * Math.PI);
  const overlap = smoothstep(0, 0.14, cv);
  const height = (isRib ? 0.45 + rib * 0.55 : 0.32 - pan * 0.25) - cv * 0.14 + overlap * 0.1;
  const tone = hash(column * 2 + (isRib ? 1 : 0), row, 5);
  const grime = fbm(u, v, 4, 4, 11);
  let color = mix(dark, light, 0.25 + tone * 0.45 + rib * 0.35);
  color = mix(color, moss, smoothstep(0.52, 0.75, grime) * 0.55);
  const light01 = (isRib ? 0.72 + rib * 0.42 : 0.62 - pan * 0.16) * (0.55 + overlap * 0.45);
  return { color: shade(color, light01 * (0.85 + fbm(u, v, 24, 24, 3, 3) * 0.3)), height };
};

const plaster = (u, v) => {
  const stain = fbm(u, v, 3, 3, 21);
  const grain = fbm(u, v, 40, 40, 22, 3);
  const crack = smoothstep(0.035, 0, cells(u, v, 5, 23).edge) * smoothstep(0.55, 0.7, stain);
  const color = mix(hex('#d9ccb2'), hex('#a8987a'), smoothstep(0.42, 0.8, stain) * 0.8);
  return {
    color: shade(color, 0.9 + grain * 0.18 - crack * 0.25),
    height: grain * 0.2 - crack * 0.5,
  };
};

const paintedWood = (base, worn) => (u, v) => {
  const grain = fbm(u, v, 24, 2, 31);
  const fine = fbm(u, v, 90, 5, 32, 3);
  const wear = fbm(u, v, 5, 5, 33);
  const color = mix(base, worn, smoothstep(0.5, 0.78, wear) * 0.7 + (fine - 0.5) * 0.4);
  return { color: shade(color, 0.72 + grain * 0.5), height: grain * 0.5 + fine * 0.3 };
};

const planks = (u, v) => {
  const count = 6;
  const plank = Math.floor(u * count);
  const pu = u * count - plank;
  const offset = hash(plank, 1, 41);
  const joint = Math.abs(((v + offset) % 1) - 0.5) < 0.004 ? 1 : 0;
  const gap = Math.max(smoothstep(0.045, 0.01, pu), smoothstep(0.955, 0.99, pu), joint);
  const grain = fbm(u, v + offset, 40, 3, 42 + plank);
  const color = mix(hex('#8a6a45'), hex('#5b4028'), hash(plank, 2, 43) * 0.6 + grain * 0.5);
  return {
    color: shade(color, (0.78 + grain * 0.4) * (1 - gap * 0.75)),
    height: 0.6 + grain * 0.2 - gap * 0.6,
  };
};

const stoneBlocks = (u, v) => {
  const rows = 6;
  const columns = 4;
  const row = Math.floor(v * rows);
  const shifted = u * columns + (row % 2) * 0.5;
  const column = Math.floor(shifted) % columns;
  const bu = shifted - Math.floor(shifted);
  const bv = v * rows - row;
  const rough = (fbm(u, v, 16, 16, 51, 4) - 0.5) * 0.05;
  const edge = Math.min(bu / 1.5, (1 - bu) / 1.5, bv, 1 - bv) + rough;
  const face = smoothstep(0.02, 0.1, edge);
  const grain = fbm(u, v, 22, 22, 52);
  const tone = hash(column, row, 53);
  const moss = smoothstep(0.55, 0.75, fbm(u, v, 3, 3, 54)) * 0.5;
  let color = mix(hex('#8f8c86'), hex('#6c6a66'), tone);
  color = mix(color, hex('#5f6b45'), moss);
  return {
    color: shade(color, (0.7 + grain * 0.55) * (0.45 + face * 0.55)),
    height: face * 0.7 + grain * 0.3,
  };
};

const carvedStone = (u, v) => {
  const swirl = fbm(u, v, 6, 6, 61, 3);
  const relief = 0.5 + 0.5 * Math.sin((swirl * 5 + fbm(u, v, 3, 3, 62, 2) * 3) * Math.PI * 2);
  const groove = smoothstep(0.28, 0.5, relief);
  const grain = fbm(u, v, 30, 30, 63, 3);
  const grime = fbm(u, v, 4, 3, 64);
  const color = mix(hex('#b3aba9'), hex('#8b8489'), smoothstep(0.4, 0.8, grime));
  return {
    color: shade(color, (0.8 + grain * 0.32) * (0.9 + groove * 0.1)),
    height: groove * 0.6 + grain * 0.25,
  };
};

/** Тёмный камень врат: мелкое зерно, сколы и подтёки. */
const darkStone = (u, v) => {
  const grain = fbm(u, v, 26, 26, 201, 4);
  const stain = fbm(u, v, 4, 3, 202);
  const crack = smoothstep(0.03, 0, cells(u, v, 4, 203).edge) * smoothstep(0.5, 0.65, stain);
  const color = mix(hex('#85878d'), hex('#565961'), smoothstep(0.35, 0.75, stain));
  return {
    color: shade(color, 0.68 + grain * 0.6 - crack * 0.35),
    height: grain * 0.45 - crack * 0.5,
  };
};

const distanceToSegment = (x, y, [ax, ay, bx, by]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
};

/** Черты, из которых складываются руны: знаки придуманы и ничего не значат. */
const RUNE_STROKES = [
  [0, -0.7, 0, 0.7],
  [-0.5, -0.6, 0.5, -0.6],
  [-0.5, 0.6, 0.5, 0.6],
  [-0.5, 0, 0.5, 0],
  [-0.5, -0.6, 0.45, 0.6],
  [0.5, -0.6, -0.45, 0.6],
  [-0.5, -0.6, -0.5, 0.2],
  [0.5, -0.2, 0.5, 0.6],
];

/** Пояс рун: выпуклые знаки в утопленной дорожке. */
const runeStone = (u, v) => {
  const base = darkStone(u, v);
  const count = 5;
  const column = Math.floor(u * count);
  const x = (u * count - column) * 2 - 1;
  const y = (v * 2 - 1) * 1.25;
  let distance = 1;
  RUNE_STROKES.forEach((stroke, i) => {
    if (hash(column, i, 214) > 0.6) distance = Math.min(distance, distanceToSegment(x, y, stroke));
  });
  const rune = smoothstep(0.17, 0.08, distance);
  const border = smoothstep(0.9, 0.96, Math.abs(v * 2 - 1));
  const raised = Math.max(rune, border);
  return {
    color: shade(base.color, 0.58 + raised * 0.8),
    height: base.height * 0.3 + raised * 0.7,
  };
};

/** Грань скола: у каждой ячейки свой наклон, поэтому камень выглядит рубленым, а не мятым. */
const facet = (u, v, count, seed) => {
  const { id, offset, edge } = cells(u, v, count, seed, 1);
  const angle = id * Math.PI * 2;
  const tilt = offset[0] * Math.cos(angle) + offset[1] * Math.sin(angle);
  return 0.5 + tilt * 0.55 + (id - 0.5) * 0.3 - smoothstep(0.06, 0, edge) * 0.12;
};

const rock = (u, v) => {
  const warpU = u + (fbm(u, v, 5, 5, 70, 5) - 0.5) * 0.14;
  const warpV = v + (fbm(u, v, 5, 5, 76, 5) - 0.5) * 0.14;
  const grain = fbm(u, v, 18, 18, 71, 5);
  const height = clamp(
    facet(warpU, warpV, 3, 72) * 0.42 +
      facet(warpU, warpV, 8, 73) * 0.2 +
      facet(warpU, warpV, 23, 74) * 0.12 +
      grain * 0.32,
  );
  const color = mix(hex('#77736d'), hex('#b0aaa0'), smoothstep(0.25, 0.8, height));
  const tint = mix(color, hex('#8f826a'), smoothstep(0.48, 0.7, fbm(u, v, 3, 3, 75)) * 0.35);
  return { color: shade(tint, 0.62 + height * 0.5 + grain * 0.12), height };
};

const bark = (u, v) => {
  const ridges = 1 - Math.abs(fbm(u, v, 14, 3, 81, 4) * 2 - 1);
  const fine = fbm(u, v, 40, 12, 82, 3);
  const color = mix(hex('#3b2f25'), hex('#75634f'), smoothstep(0.5, 1, ridges) * 0.8 + fine * 0.2);
  return { color: shade(color, 0.7 + fine * 0.5), height: ridges };
};

const grass = (u, v) => {
  const clumps = fbm(u, v, 6, 6, 91, 4);
  const blades = fbm(u + fbm(u, v, 10, 10, 92, 2) * 0.05, v, 110, 34, 93, 3);
  const light = fbm(u, v, 60, 60, 94, 3);
  let color = mix(hex('#3b4520'), hex('#6f7a3c'), clumps * 0.65 + blades * 0.55 - 0.15);
  color = mix(color, hex('#8f8850'), smoothstep(0.62, 0.8, light) * 0.4);
  return { color: shade(color, 0.6 + blades * 0.75), height: blades };
};

const dirt = (u, v) => {
  const big = fbm(u, v, 5, 5, 101, 5);
  const grain = fbm(u, v, 70, 70, 102, 3);
  const pebble = cells(u, v, 26, 103, 1);
  const isPebble = pebble.id > 0.8 ? smoothstep(0.3, 0.14, pebble.center) : 0;
  let color = mix(hex('#64533f'), hex('#978264'), big * 0.8 + grain * 0.3 - 0.1);
  color = mix(color, hex('#a59b88'), isPebble * 0.6);
  return {
    color: shade(color, 0.76 + grain * 0.42),
    height: big * 0.3 + grain * 0.2 + isPebble * 0.5,
  };
};

const sand = (u, v) => {
  const big = fbm(u, v, 5, 5, 111, 4);
  const grain = fbm(u, v, 90, 90, 112, 2);
  const color = mix(hex('#a08a68'), hex('#bfa983'), big);
  return { color: shade(color, 0.82 + grain * 0.32), height: big * 0.4 + grain * 0.3 };
};

const cobble = (u, v) => {
  const warp = (fbm(u, v, 12, 12, 121, 3) - 0.5) * 0.03;
  const { edge, id } = cells(u + warp, v + warp, 9, 122, 0.75);
  const face = smoothstep(0.03, 0.2, edge);
  const grain = fbm(u, v, 40, 40, 123, 3);
  const stone = mix(hex('#8b867c'), hex('#b1a896'), id);
  const color = mix(hex('#5d5141'), stone, smoothstep(0.02, 0.1, edge));
  return {
    color: shade(color, (0.74 + grain * 0.38) * (0.7 + face * 0.3)),
    height: face * 0.8 + grain * 0.15,
  };
};

const felt = (u, v) => {
  const weave = fbm(u, v, 60, 60, 131, 2);
  const stain = fbm(u, v, 3, 3, 132);
  const band = Math.abs(v - 0.8) < 0.07 ? 1 : 0;
  const zigzag = Math.abs(((u * 12) % 1) - 0.5) * 2 * 0.1 + 0.75 < v && band ? 1 : 0;
  let color = mix(hex('#cfc6b0'), hex('#9c917a'), smoothstep(0.4, 0.8, stain));
  if (band) color = mix(color, zigzag ? hex('#8c3b2a') : hex('#c8a765'), 0.75);
  return { color: shade(color, 0.84 + weave * 0.3), height: weave };
};

/** Парус мельницы: выцветшая ткань с рейками и отвлечённым орнаментом. */
const sail = (u, v) => {
  const weave = fbm(u, v, 80, 80, 141, 2);
  const stain = fbm(u, v, 3, 5, 142);
  const batten = smoothstep(0.03, 0.015, Math.abs(((v * 6) % 1) - 0.5) / 6);
  const ring = Math.abs(Math.hypot((u - 0.5) * 1.6, ((v * 2) % 1) - 0.5) - 0.27);
  const motif = smoothstep(0.05, 0.03, ring) * smoothstep(0.35, 0.5, fbm(u, v, 14, 14, 143, 3));
  let color = mix(hex('#d08a3c'), hex('#9a5a26'), smoothstep(0.35, 0.8, stain));
  color = mix(color, hex('#7d2a18'), motif * 0.8);
  color = mix(color, hex('#4f3520'), batten);
  return { color: shade(color, 0.82 + weave * 0.32), height: batten };
};

const straw = (u, v) => {
  const stalks = fbm(u + fbm(u, v, 6, 6, 151, 2) * 0.1, v, 12, 70, 152, 4);
  const color = mix(hex('#8d6d2f'), hex('#d8b865'), stalks);
  return { color: shade(color, 0.6 + stalks * 0.7), height: stalks };
};

/** Мех и ткань почти белые: цвет зверя и одежды хранится в вершинах. */
const fur = (u, v) => {
  const strands = fbm(u + fbm(u, v, 6, 6, 171, 2) * 0.1, v, 64, 16, 172, 3);
  const clumps = fbm(u, v, 14, 9, 173, 3);
  const light = 0.72 + (strands - 0.5) * 0.42 + (clumps - 0.5) * 0.34;
  return { color: shade([236, 230, 222], light), height: strands };
};

/** Зимний мех: светлее и ровнее, иначе белый зверь выходит бурым. */
const snowFur = (u, v) => {
  const strands = fbm(u + fbm(u, v, 6, 6, 171, 2) * 0.1, v, 64, 16, 172, 3);
  const clumps = fbm(u, v, 14, 9, 173, 3);
  const light = 0.97 + (strands - 0.5) * 0.16 + (clumps - 0.5) * 0.06;
  return { color: shade([242, 249, 255], light), height: strands };
};

const cloth = (u, v) => {
  const weave = 0.5 + 0.25 * Math.sin(u * Math.PI * 128) + 0.25 * Math.sin(v * Math.PI * 128);
  const folds = fbm(u, v, 6, 2, 181, 4);
  return { color: shade([235, 232, 226], 0.62 + folds * 0.5 + weave * 0.08), height: folds };
};

const stalk = (u, v) => {
  const grain = fbm(u, v, 30, 3, 191, 4);
  const color = mix(hex('#6f8a3a'), hex('#b0b05e'), grain * 0.8);
  return { color: shade(color, 0.72 + grain * 0.5), height: grain };
};

const water = (u, v) => ({
  color: [0, 0, 0],
  height: fbm(u, v, 5, 9, 161, 5) * 0.7 + fbm(u, v, 14, 20, 162, 3) * 0.3,
});

/** Оконная решётка и двери рисуются вектором: там важны ровные линии. */
const lattice = () => {
  const lines = [];
  for (let i = 0; i <= 8; i++) {
    const p = 24 + i * 58;
    lines.push(`<path d="M${p} 24V488M24 ${p}H488"/>`);
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = 82 + i * 116;
      const y = 82 + j * 116;
      lines.push(`<path d="M${x} ${y - 29}L${x + 29} ${y}L${x} ${y + 29}L${x - 29} ${y}Z"/>`);
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs><radialGradient id="g"><stop offset="0" stop-color="#f1dfae"/><stop offset="1" stop-color="#b99a62"/></radialGradient></defs>
    <rect width="512" height="512" fill="url(#g)"/>
    <g stroke="#2a1610" stroke-width="15" fill="none" opacity=".55" transform="translate(5 7)">${lines.join('')}</g>
    <g stroke="#5a2d1c" stroke-width="13" fill="none">${lines.join('')}</g>
    <rect x="10" y="10" width="492" height="492" fill="none" stroke="#43200f" stroke-width="22"/></svg>`;
};

const door = () => {
  const leaf = (x) => `
    <rect x="${x}" y="8" width="240" height="496" fill="#6e2a1b" stroke="#33140b" stroke-width="10"/>
    <rect x="${x + 28}" y="34" width="184" height="210" fill="#d7bd84"/>
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M${x + 28 + i * 46} 34v210M${x + 28} ${34 + i * 52}h184" stroke="#4a1d10" stroke-width="10"/>`).join('')}
    <rect x="${x + 28}" y="268" width="184" height="70" fill="#7d3422" stroke="#3d180d" stroke-width="8"/>
    <rect x="${x + 28}" y="360" width="184" height="118" fill="#7d3422" stroke="#3d180d" stroke-width="8"/>
    <path d="M${x + 60} 419l60-34 60 34-60 34z" fill="none" stroke="#b98a3e" stroke-width="7"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#33140b"/>
    ${leaf(10)}${leaf(262)}<circle cx="236" cy="300" r="12" fill="#c9a04a"/><circle cx="276" cy="300" r="12" fill="#c9a04a"/></svg>`;
};

/** Ветка с листьями. `shape` рисует один лист в начале координат, остриём вверх. */
const foliage = ({ seed, colors, count, size, shape, spread }) => {
  const random = createRandom(seed);
  const leaves = Array.from({ length: count }, (_, index) => {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * spread * (0.8 + 0.2 * Math.sin(angle * 5 + seed));
    const x = 256 + Math.cos(angle) * distance;
    const y = 256 + Math.sin(angle) * distance;
    const depth = index / count;
    const color = shade(hex(colors[Math.floor(random() * colors.length)]), 0.5 + depth * 0.55);
    const scale = size * (0.7 + random() * 0.6);
    return `<g transform="translate(${x} ${y}) rotate(${random() * 360}) scale(${scale})" fill="rgb(${color.map(Math.round).join()})">${shape}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${leaves.join('')}</svg>`;
};

const OVAL = '<path d="M0-20C11-12 12 6 0 20C-12 6-11-12 0-20Z"/>';
const NEEDLES = [-60, -36, -14, 14, 36, 60]
  .map((angle) => `<path transform="rotate(${angle})" d="M-2.6 0L0-30L2.6 0Z"/>`)
  .join('');
const MAPLE = '<path d="M0-22L5-9L17-13L11-1L20 6L7 8L0 20L-7 8L-20 6L-11-1L-17-13L-5-9Z"/>';

const LANCE = '<path d="M0-34C7-14 6 8 0 30C-6 8-7-14 0-34Z"/>';

/** Камыш с коричневыми початками. */
const reedTuft = () => {
  const random = createRandom(15);
  const blades = Array.from({ length: 46 }, () => {
    const x = 256 + (random() - 0.5) * 260;
    const lean = (x - 256) * 0.45 + (random() - 0.5) * 80;
    const height = 260 + random() * 230;
    const color = mix(hex('#4d5a2a'), hex('#9a9550'), random());
    return `<path d="M${x - 5} 512Q${x + lean * 0.3} ${512 - height * 0.6} ${x + lean} ${512 - height}Q${x + lean * 0.3 + 6} ${512 - height * 0.5} ${x + 5} 512Z" fill="rgb(${color.map(Math.round).join()})"/>`;
  });
  const heads = Array.from({ length: 7 }, () => {
    const x = 256 + (random() - 0.5) * 230;
    const top = 40 + random() * 120;
    const tip = x + (x - 256) * 0.3;
    return `<path d="M${x} 512Q${x} 300 ${tip} ${top}" stroke="#7a7440" stroke-width="5" fill="none"/><rect x="${tip - 9}" y="${top}" width="18" height="78" rx="9" fill="#5a3a20"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${blades.join('')}${heads.join('')}</svg>`;
};

const fishingNet = () => {
  const lines = [];
  for (let i = -8; i <= 16; i++) {
    const p = i * 64;
    lines.push(`<path d="M${p} 0L${p + 512} 512M${p + 512} 0L${p} 512"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><g stroke="#a08a5c" stroke-width="11" fill="none">${lines.join('')}</g></svg>`;
};

const grassTuft = () => {
  const random = createRandom(9);
  const blades = Array.from({ length: 60 }, (_, index) => {
    const x = 256 + (random() - 0.5) * 330;
    const lean = (x - 256) * 0.55 + (random() - 0.5) * 130;
    const height = 200 + random() * 270;
    const width = 7 + random() * 8;
    const color = mix(hex('#37431f'), hex('#6f7a3e'), random() * 0.7 + (index / 60) * 0.3);
    return `<path d="M${x - width} 512Q${x + lean * 0.2} ${512 - height * 0.6} ${x + lean} ${512 - height}Q${x + lean * 0.2 + width} ${512 - height * 0.5} ${x + width} 512Z" fill="rgb(${color.map(Math.round).join()})"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${blades.join('')}</svg>`;
};

const svg = (content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${content}</svg>`;
const rgb = (color) => `rgb(${color.map(Math.round).join()})`;

/** Травинка от нижнего края: `tip` — куда клонится верхушка. */
const blade = (x, tip, top, width, color) =>
  `<path d="M${x - width} 512Q${x + (tip - x) * 0.2} ${top + (512 - top) * 0.4} ${tip} ${top}Q${x + (tip - x) * 0.2 + width} ${top + (512 - top) * 0.5} ${x + width} 512Z" fill="${rgb(color)}"/>`;

/** Ковыль: выгоревшие стебли с пушистыми метёлками. */
const tallGrassTuft = () => {
  const random = createRandom(21);
  const blades = Array.from({ length: 58 }, () => {
    const x = 256 + (random() - 0.5) * 280;
    const color = mix(hex('#77803f'), hex('#c2ad66'), random());
    return blade(
      x,
      x + (x - 256) * 0.7 + random() * 80,
      90 + random() * 260,
      5 + random() * 4,
      color,
    );
  });
  const plumes = Array.from({ length: 13 }, () => {
    const x = 256 + (random() - 0.5) * 220;
    const tip = x + (x - 256) * 0.55 + 30;
    const top = 30 + random() * 110;
    const color = mix(hex('#bfa869'), hex('#dcc896'), random());
    const lean = 14 + random() * 12;
    return `<path d="M${x} 512Q${x} 260 ${tip} ${top + 90}" stroke="#a3934f" stroke-width="4" fill="none"/><ellipse transform="translate(${tip + 6} ${top + 52}) rotate(${lean})" rx="13" ry="56" fill="${rgb(color)}"/>`;
  });
  return svg(blades.join('') + plumes.join(''));
};

const wheatTuft = () => {
  const random = createRandom(22);
  const ears = Array.from({ length: 34 }, () => {
    const x = 20 + random() * 472;
    const tip = x + (random() - 0.5) * 50;
    const top = 20 + random() * 110;
    const color = mix(hex('#c9973c'), hex('#ecc873'), random());
    const grains = Array.from({ length: 6 }, (_, i) =>
      [-1, 1]
        .map(
          (side) =>
            `<ellipse transform="translate(${tip + side * 7} ${top + i * 15}) rotate(${side * 28})" rx="6.5" ry="12"/>`,
        )
        .join(''),
    ).join('');
    return `<path d="M${x} 512Q${x} 260 ${tip} ${top + 60}" stroke="#b08a3e" stroke-width="6" fill="none"/><g fill="${rgb(color)}">${grains}<path d="M${tip - 3} ${top}L${tip} ${top - 26}L${tip + 3} ${top}Z"/></g>`;
  });
  const blades = Array.from({ length: 46 }, () => {
    const x = random() * 512;
    return blade(
      x,
      x + (random() - 0.5) * 150,
      150 + random() * 200,
      7,
      mix(hex('#8c7432'), hex('#b99b4a'), random()),
    );
  });
  return svg(blades.join('') + ears.join(''));
};

const poppyTuft = () => {
  const random = createRandom(23);
  const leaves = Array.from({ length: 34 }, () => {
    const x = 256 + (random() - 0.5) * 340;
    return blade(
      x,
      x + (random() - 0.5) * 120,
      250 + random() * 160,
      8,
      mix(hex('#45591f'), hex('#6d8237'), random()),
    );
  });
  const flowers = Array.from({ length: 15 }, () => {
    const x = 60 + random() * 392;
    const y = 60 + random() * 230;
    const color = [hex('#d8432c'), hex('#e8653a'), hex('#f0ead8')][Math.floor(random() * 2.7)];
    const petals = [0, 90, 180, 270]
      .map(
        (angle) => `<ellipse transform="rotate(${angle + 20}) translate(0 -15)" rx="19" ry="17"/>`,
      )
      .join('');
    return `<path d="M${256 + (x - 256) * 0.6} 512Q${x} ${y + 150} ${x} ${y}" stroke="#5c7230" stroke-width="6" fill="none"/><g transform="translate(${x} ${y})"><g fill="${rgb(color)}">${petals}</g><circle r="9" fill="#2a1a12"/></g>`;
  });
  return svg(leaves.join('') + flowers.join(''));
};

/** Паучья лилия: алые завитые лепестки и длинные тычинки. */
const lilyTuft = () => {
  const random = createRandom(24);
  const leaves = Array.from({ length: 20 }, () => {
    const x = 256 + (random() - 0.5) * 220;
    return blade(
      x,
      x + (random() - 0.5) * 160,
      330 + random() * 100,
      7,
      mix(hex('#3b4a22'), hex('#5c6b31'), random()),
    );
  });
  const flowers = Array.from({ length: 8 }, () => {
    const x = 80 + random() * 352;
    const y = 90 + random() * 130;
    const color = rgb(mix(hex('#c01f1c'), hex('#e8412c'), random()));
    const petals = Array.from({ length: 11 }, (_, i) => {
      const angle = -100 + i * 20;
      return `<path transform="rotate(${angle})" d="M-4 0Q-9 -34 0 -52Q12 -58 14 -42Q8 -46 5 -34Q3 -16 4 0Z" fill="${color}"/><path transform="rotate(${angle + 9})" d="M0 0Q-6 -44 4 -72" stroke="#f0705a" stroke-width="4" fill="none"/>`;
    }).join('');
    return `<path d="M${256 + (x - 256) * 0.65} 512Q${x} 330 ${x} ${y}" stroke="#6b7a3a" stroke-width="8" fill="none"/><g transform="translate(${x} ${y}) scale(1.15)">${petals}</g>`;
  });
  return svg(leaves.join('') + flowers.join(''));
};

/** Одна вайя папоротника, основание внизу. */
const fernLeaf = () => {
  const leaflets = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const y = 490 - t * 460;
    const length = 215 * Math.sin((0.18 + t * 0.82) * Math.PI) ** 0.7 + 12;
    const color = rgb(mix(hex('#3f5a26'), hex('#7c9440'), t * 0.7 + (i % 2) * 0.15));
    return [-1, 1]
      .map(
        (side) =>
          `<path d="M256 ${y + 10}Q${256 + side * length * 0.6} ${y - 16} ${256 + side * length} ${y - 34}Q${256 + side * length * 0.5} ${y + 14} 256 ${y - 10}Z" fill="${color}"/>`,
      )
      .join('');
  });
  return svg(`${leaflets.join('')}<path d="M256 512V20" stroke="#5a6b30" stroke-width="9"/>`);
};

/** Еловая лапа: ствол внизу, хвоя веером по бокам. */
const firBranch = () => {
  const random = createRandom(27);
  const twig = (x, y, angle, length, tone) => {
    const needles = Array.from({ length: Math.round(length / 6) }, (_, i) => {
      const at = i * 6;
      const size = 22 * (1 - (at / length) * 0.45);
      return [-1, 1]
        .map((side) => `<path d="M0 ${-at}L${side * size} ${-at - size * 0.75}"/>`)
        .join('');
    }).join('');
    const color = rgb(mix(hex('#24402f'), hex('#5a7a4a'), tone));
    return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${color}" stroke-width="6.5" stroke-linecap="round"><path d="M0 0V${-length}" stroke="#4a3a28" stroke-width="7"/>${needles}</g>`;
  };
  const twigs = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const y = 500 - t * 400;
    const length = 215 * Math.sin((0.25 + t * 0.7) * Math.PI) ** 0.8 + 40;
    return [-1, 1]
      .map((side) => twig(256, y, side * (62 - t * 26), length, random() * 0.6 + t * 0.3))
      .join('');
  });
  return svg(twigs.join('') + twig(256, 505, 0, 470, 0.7));
};

/** Пряди ивы: свисают сверху вниз. */
const willowLeaves = () => {
  const random = createRandom(26);
  const strands = Array.from({ length: 21 }, () => {
    const x = 16 + random() * 480;
    const bottom = 300 + random() * 205;
    const sway = (random() - 0.5) * 46;
    const count = Math.round(bottom / 15);
    const leaves = Array.from({ length: count }, (_, i) => {
      const t = i / count;
      const side = i % 2 ? 1 : -1;
      const color = rgb(mix(hex('#5f7a35'), hex('#a3b45c'), random() * 0.7 + t * 0.3));
      return `<path transform="translate(${x + sway * t * t} ${t * bottom}) rotate(${side * 28}) scale(.95)" d="M0 0C8 14 6 30 0 42C-6 30-8 14 0 0Z" fill="${color}"/>`;
    }).join('');
    return `<path d="M${x} 0Q${x} ${bottom / 2} ${x + sway} ${bottom}" stroke="#76803f" stroke-width="3" fill="none"/>${leaves}`;
  });
  return svg(strands.join(''));
};

/** Полотнище с каймой, кругом и рваным низом. */
const banner = (base, dark, accent, emblem) =>
  svg(
    `<path d="M8 4H504V500L440 470L380 508L310 474L250 510L180 472L110 506L60 476L8 500Z" fill="${base}"/>
    <path d="M8 4H504V40H8ZM8 4H44V488L8 500ZM468 4H504V500L468 484Z" fill="${dark}"/>
    <path d="M58 54H454M58 446H454" stroke="${accent}" stroke-width="7"/>
    <!-- Полотнище вчетверо выше ширины: эмблему сжимаем, чтобы круг остался кругом. -->
    <g transform="translate(256 128) scale(2 .52) translate(-256 -150)"><circle cx="256" cy="150" r="74" fill="none" stroke="${accent}" stroke-width="12"/>${emblem}</g>
    <path d="M60 300h392M60 330h392" stroke="${dark}" stroke-width="10" opacity=".55"/>`,
  );

const flowerTuft = () => {
  const random = createRandom(12);
  const stems = Array.from({ length: 26 }, () => {
    const x = 256 + (random() - 0.5) * 380;
    const y = 90 + random() * 260;
    return { x, y, base: 256 + (x - 256) * 0.55 };
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    ${stems
      .map(
        ({
          x,
          y,
          base,
        }) => `<path d="M${base} 512Q${base} ${y + 120} ${x} ${y}" stroke="#4d6b2a" stroke-width="7" fill="none"/>
      <path d="M${base} 512q-34-70-60-110q48 20 66 110zM${base} 512q34-60 66-90q-20 50-54 90z" fill="#567a2f"/>`,
      )
      .join('')}
    ${stems.map(({ x, y }) => [0, 72, 144, 216, 288].map((angle) => `<ellipse transform="translate(${x} ${y}) rotate(${angle}) translate(0 -15)" rx="10" ry="15" fill="${random() > 0.4 ? '#b9b1d6' : '#756cb8'}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="8" fill="#e8c14c"/>`).join('')}</svg>`;
};

/** `normal` — сила рельефа в карте нормалей; без неё карта не создаётся. */
export const SURFACES = {
  roofGreen: { paint: roofTiles(hex('#4a6b58'), hex('#22392f'), hex('#59683a')), normal: 5 },
  roofGrey: { paint: roofTiles(hex('#7d7a70'), hex('#3e3d3b'), hex('#6a6340')), normal: 5 },
  plaster: { paint: plaster },
  timber: { paint: paintedWood(hex('#6d2f1f'), hex('#6a4a35')) },
  darkWood: { paint: paintedWood(hex('#4b3222'), hex('#76583d')) },
  planks: { paint: planks, normal: 3 },
  stoneBlocks: { paint: stoneBlocks, normal: 4 },
  carvedStone: { paint: carvedStone, normal: 1.6 },
  darkStone: { paint: darkStone, normal: 2.5 },
  runeStone: { paint: runeStone, normal: 5 },
  rock: { paint: rock, normal: 9 },
  bark: { paint: bark, normal: 4 },
  felt: { paint: felt },
  sail: { paint: sail },
  straw: { paint: straw, normal: 4 },
  stalk: { paint: stalk },
  fur: { paint: fur, normal: 1.2 },
  snowFur: { paint: snowFur, normal: 0.35 },
  cloth: { paint: cloth },
};

export const GROUND_SURFACES = {
  grass: { paint: grass },
  dirt: { paint: dirt },
  sand: { paint: sand },
  cobble: { paint: cobble, normal: 4 },
  rock: { paint: rock, normal: 9 },
  water: { paint: water, normal: 5, colorless: true },
};

export const PICTURES = {
  lattice: { svg: lattice() },
  door: { svg: door() },
  oakLeaves: {
    svg: foliage({
      seed: 3,
      colors: ['#43562c', '#526634', '#384a27', '#66763d'],
      count: 980,
      size: 0.8,
      shape: OVAL,
      spread: 225,
    }),
    cutout: true,
  },
  cedarLeaves: {
    svg: foliage({
      seed: 4,
      colors: ['#2e4530', '#3a5438', '#263a2a', '#4a5f3e'],
      count: 520,
      size: 1.3,
      shape: NEEDLES,
      spread: 215,
    }),
    cutout: true,
  },
  mapleLeaves: {
    svg: foliage({
      seed: 5,
      colors: ['#94452a', '#ac5a30', '#7c3424', '#b87a3c'],
      count: 700,
      size: 0.92,
      shape: MAPLE,
      spread: 222,
    }),
    cutout: true,
  },
  bushLeaves: {
    svg: foliage({
      seed: 6,
      colors: ['#46582c', '#586c36', '#38482a', '#737f45'],
      count: 860,
      size: 0.85,
      shape: OVAL,
      spread: 228,
    }),
    cutout: true,
  },
  bambooLeaves: {
    svg: foliage({
      seed: 7,
      colors: ['#5f7a34', '#7a9440', '#4d692f', '#94a552'],
      count: 420,
      size: 1.15,
      shape: LANCE,
      spread: 226,
    }),
    cutout: true,
  },
  willowTop: {
    svg: foliage({
      seed: 8,
      colors: ['#66803a', '#7f9646', '#546d33', '#98a955'],
      count: 640,
      size: 1,
      shape: LANCE,
      spread: 226,
    }),
    cutout: true,
  },
  willowLeaves: { svg: willowLeaves(), cutout: true },
  tallGrassTuft: { svg: tallGrassTuft(), cutout: true },
  wheatTuft: { svg: wheatTuft(), cutout: true },
  poppyTuft: { svg: poppyTuft(), cutout: true },
  lilyTuft: { svg: lilyTuft(), cutout: true },
  fernLeaf: { svg: fernLeaf(), cutout: true },
  bannerBlue: {
    svg: banner(
      '#e4dcc4',
      '#2d5f7c',
      '#c08a3a',
      '<path d="M200 168q28-52 56-14t56-22M200 192q28-52 56-14t56-22" stroke="#2d5f7c" stroke-width="13" fill="none"/>',
    ),
    cutout: true,
  },
  bannerRed: {
    svg: banner(
      '#8e2419',
      '#241512',
      '#d8b06a',
      '<path d="M214 108l84 84M298 108l-84 84" stroke="#241512" stroke-width="20"/>',
    ),
    cutout: true,
  },
  firBranch: { svg: firBranch(), cutout: true },
  reedTuft: { svg: reedTuft(), cutout: true },
  net: { svg: fishingNet(), cutout: true },
  grassTuft: { svg: grassTuft(), cutout: true },
  flowerTuft: { svg: flowerTuft(), cutout: true },
};

const SIZE = 512;

/** Рисует поверхность: `color` и, если нужна, `normal` — готовые WebP. */
export const renderSurface = async ({ paint, normal, colorless }, size = SIZE) => {
  const pixels = Buffer.alloc(size * size * 3);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const { color, height } = paint(x / size, y / size);
      const index = y * size + x;
      heights[index] = height;
      for (let channel = 0; channel < 3; channel++)
        pixels[index * 3 + channel] = clamp(color[channel], 0, 255);
    }
  const raw = { raw: { width: size, height: size, channels: 3 } };
  const result = {};
  if (!colorless) result.color = await sharp(pixels, raw).webp({ quality: 88 }).toBuffer();
  if (normal) {
    const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
    const normals = Buffer.alloc(size * size * 3);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const nx = (at(x - 1, y) - at(x + 1, y)) * normal;
        // Ось V в glTF идёт вниз, а зелёный канал — вверх.
        const ny = (at(x, y + 1) - at(x, y - 1)) * normal;
        const length = Math.hypot(nx, ny, 1);
        const index = (y * size + x) * 3;
        normals[index] = (nx / length / 2 + 0.5) * 255;
        normals[index + 1] = (ny / length / 2 + 0.5) * 255;
        normals[index + 2] = (1 / length / 2 + 0.5) * 255;
      }
    result.normal = await sharp(normals, raw).webp({ quality: 90 }).toBuffer();
  }
  return result;
};

/** Рисует вектор. Под прозрачными пикселями оставляем цвет листвы, иначе по краям светлая кайма. */
export const renderPicture = async ({ svg, cutout }) => {
  const image = sharp(Buffer.from(svg)).ensureAlpha();
  if (!cutout) return image.removeAlpha().webp({ quality: 90 }).toBuffer();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 200) {
      for (let c = 0; c < 3; c++) sum[c] += data[i + c];
      weight++;
    }
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] < 60) for (let c = 0; c < 3; c++) data[i + c] = sum[c] / weight;
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 95, exact: true })
    .toBuffer();
};
