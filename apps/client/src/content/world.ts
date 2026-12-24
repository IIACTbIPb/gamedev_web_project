import type { ObjectModel } from '@game/shared';

export interface ObjectView {
  url: string;
  /** Узел внутри файла-набора; без него берём файл целиком. */
  node?: string;
  /** Играет свой первый клип. Такие объекты рисуются по одному, а не пачкой. */
  animated?: boolean;
  /** Камера не проходит сквозь него. */
  blocksCamera?: boolean;
  /** Дальше стольких метров не рисуем; без этого поля — видно всегда. */
  visibleFor?: number;
}

/** Все постройки, предметы и растения. Собирается командой `pnpm --filter client assets:world`. */
const KIT_URL = '/world/kit.glb';

const kit = (node: string, options: Omit<ObjectView, 'url' | 'node'> = {}): ObjectView => ({
  url: KIT_URL,
  node,
  ...options,
});
const solid = { blocksCamera: true };
const small = { visibleFor: 150 };
const tree = { visibleFor: 430 };

/** Как выглядят объекты карты. Чтобы заменить модель, укажите здесь другой файл. */
export const OBJECT_VIEWS: Record<ObjectModel, ObjectView> = {
  gateStone: kit('gateStone'),
  gateWood: kit('gateWood'),
  wall: kit('wall', solid),
  wallTower: kit('wallTower', solid),
  wallGate: kit('wallGate'),
  fence: kit('fence', small),
  pagoda: kit('pagoda', solid),
  hall: kit('hall', solid),
  inn: kit('inn', solid),
  shop: kit('shop', solid),
  smithy: kit('smithy', solid),
  pavilion: kit('pavilion', solid),
  windmill: kit('windmill', { animated: true, ...solid }),
  yurt: kit('yurt', solid),
  bridge: kit('bridge', solid),
  lamp: kit('lamp', small),
  lantern: kit('lantern', small),
  totem: kit('totem'),
  signpost: kit('signpost', small),
  well: kit('well', small),
  stall: kit('stall', small),
  cart: kit('cart', small),
  crates: kit('crates', small),
  barrels: kit('barrels', small),
  haystack: kit('haystack'),
  pedestal: kit('pedestal'),
  boulder: kit('boulder', { visibleFor: 260 }),
  crag: kit('crag', solid),
  oak: kit('oak', tree),
  cedar: kit('cedar', tree),
  maple: kit('maple', tree),
  bamboo: kit('bamboo', { visibleFor: 330 }),
  deadTree: kit('deadTree', { visibleFor: 260 }),
  stump: kit('stump', small),
  reeds: kit('reeds', small),
  bush: kit('bush', small),
  flowers: kit('flowers', { visibleFor: 110 }),

  fisherHouse: kit('fisherHouse', solid),
  pier: kit('pier'),
  boat: kit('boat'),
  fishRack: kit('fishRack', small),

  templeColumn: kit('templeColumn'),
  brokenColumn: kit('brokenColumn'),
  ruinWall: kit('ruinWall', solid),
  templeGate: kit('templeGate'),
  stele: kit('stele'),
  guardian: kit('guardian'),
  shrine: kit('shrine'),
  watchtower: kit('watchtower'),
  palisade: kit('palisade', solid),
  tent: kit('tent', solid),
  campfire: kit('campfire', small),

  wheat: kit('wheat', { visibleFor: 200 }),
  pumpkins: kit('pumpkins', { visibleFor: 160 }),
  scarecrow: kit('scarecrow', { visibleFor: 260 }),
  windBanner: kit('windBanner'),
  warBanner: kit('warBanner'),
  spikes: kit('spikes', { visibleFor: 200 }),
  log: kit('log', { visibleFor: 200 }),
  mushrooms: kit('mushrooms', { visibleFor: 170 }),
  lotus: kit('lotus', { visibleFor: 190 }),
  willow: kit('willow', tree),
  spire: kit('spire', solid),
  torii: kit('torii'),
  ancientOak: kit('ancientOak'),
  stoneHead: kit('stoneHead', solid),
  stonePagoda: kit('stonePagoda'),

  portalBase: kit('portalBase'),
  portalArch: kit('portalArch', solid),
  bearCave: kit('bearCave', solid),
  berryBush: kit('berryBush', { visibleFor: 170 }),
  beeTree: kit('beeTree', tree),
  fir: kit('fir', tree),
  iceCrystal: kit('iceCrystal'),
  mammothBones: kit('mammothBones'),
  snowman: kit('snowman', { visibleFor: 220 }),
  snowdrift: kit('snowdrift', { visibleFor: 200 }),

  warriorStatue: { url: '/WarriorMetin.glb' },
  pathfinder: { url: '/Pathfinder.glb', animated: true },
};

/** Трава вокруг дорог и домов — только картинка, столкновений у неё нет. */
export const GRASS_VIEW: ObjectView = kit('grass', { visibleFor: 95 });

/** Материалы, которые качает ветер. */
export const SWAYING_MATERIALS: ReadonlySet<string> = new Set([
  'oakLeaves',
  'cedarLeaves',
  'mapleLeaves',
  'bushLeaves',
  'grassTuft',
  'flowerTuft',
  'bambooLeaves',
  'reedTuft',
  'tallGrassTuft',
  'poppyTuft',
  'lilyTuft',
  'fernLeaf',
  'wheatTuft',
  'willowTop',
  'willowLeaves',
  'bannerBlue',
  'bannerRed',
  'firBranch',
]);

/** Что освещает землю ночью и на сколько метров. */
export const LIGHT_SOURCES: Partial<Record<ObjectModel, number>> = {
  lamp: 11,
  lantern: 6,
  smithy: 9,
  fisherHouse: 12,
  campfire: 13,
  shrine: 6,
};

export const GROUND_TEXTURES = {
  grass: '/world/ground/grass.webp',
  dirt: '/world/ground/dirt.webp',
  sand: '/world/ground/sand.webp',
  cobble: '/world/ground/cobble.webp',
  cobbleNormal: '/world/ground/cobble-normal.webp',
  rock: '/world/ground/rock.webp',
  rockNormal: '/world/ground/rock-normal.webp',
};
export const WATER_NORMAL = '/world/ground/water-normal.webp';

/** Сияние в портале. */
export const PORTAL_GLOW = { color: '#b80d0a', spark: '#ffc58a', radius: 3.7 };
