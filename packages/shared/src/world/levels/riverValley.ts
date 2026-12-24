import {
  alongLine,
  alongRoad,
  arc,
  facing,
  grove,
  inRows,
  placeAll,
  portalGate,
} from '../builders';
import type { RegionDefinition } from '../regions';
import type { Clearing, LevelDefinition, ObjectPlacement, Point, ScatterRule } from '../types';
import { VILLAGE_CLEARINGS, VILLAGE_OBJECTS, VILLAGE_ROADS, VILLAGE_SCATTER } from './village';

const RIVER: Point[] = [
  [150, -220],
  [124, -154],
  [98, -112],
  [88, -66],
  [91, -18],
  [104, 24],
  [98, 66],
  [72, 97],
  [28, 110],
  [-36, 110],
  [-92, 119],
  [-140, 142],
  [-176, 190],
  [-184, 250],
  [-166, 312],
  [-150, 356],
  [-186, 430],
  [-214, 500],
  [-240, 660],
];

const CROSSROADS: Point = [42, 252];
const LAKE: Point = [-142, 366];
const FOREST: Point = [-84, 254];
const BAMBOO: Point = [262, 134];
const TERRACES: Point = [308, 234];
const MAPLES: Point = [50, 436];
const TEMPLE: Point = [172, 500];
const OUTPOST: Point = [350, 10];
const OAKS: Point = [318, 452];

const EAST_ROAD: Point[] = [
  [20, -6],
  [46, -18],
  [70, -40],
  [90, -42],
  [108, -42],
  [134, -38],
  [172, -26],
  [204, 10],
  [210, 66],
  [188, 130],
  [140, 192],
  [92, 230],
  CROSSROADS,
];
const MAPLE_ROAD: Point[] = [
  CROSSROADS,
  [58, 306],
  [40, 366],
  [66, 424],
  [116, 458],
  [148, 480],
  [172, 500],
];
const OUTPOST_ROAD: Point[] = [
  [210, 66],
  [256, 62],
  [300, 40],
  [334, 14],
  [366, 4],
  [400, -6],
];
const BAMBOO_ROAD: Point[] = [
  [230, 64],
  [250, 98],
  [262, 134],
  [270, 180],
  [292, 236],
];

/** Поля: середина и сколько грядок по 4 метра вдоль x и z. */
const WHEAT_FIELDS: { center: Point; size: readonly [number, number] }[] = [
  { center: [101, 187], size: [8, 5] },
  { center: [92, 251], size: [6, 3] },
  { center: [152, 236], size: [6, 5] },
];
const PUMPKIN_FIELD: Point = [66, 205];

/** Древние врата: в зимний край — среди развалин храма, в лагерь бандитов — на их заставе. */
export const TEMPLE_PORTAL: Point = [177, 510];
export const OUTPOST_PORTAL: Point = [384, 1];

/** Рыбацкий двор на южном берегу: дом, причал в заводь, лодки и сушилки. */
const FISHERY: ObjectPlacement[] = [
  { model: 'fisherHouse', at: [-88, 162], yaw: facing([-88, 162], [-72, 146]) },
  { model: 'pier', at: [-72, 138] },
  { model: 'boat', at: [-65, 131], yaw: 0.25, floats: true },
  { model: 'boat', at: [-61, 149], yaw: 1.9 },
  { model: 'fishRack', at: [-76, 160], yaw: 0.5 },
  { model: 'fishRack', at: [-70, 163], yaw: 0.3 },
  { model: 'barrels', at: [-80, 152], yaw: 0.8 },
  { model: 'crates', at: [-67, 153], yaw: 2.4 },
  { model: 'lamp', at: [-77, 149] },
  { model: 'signpost', at: [-50, 151], yaw: 0.6 },
  ...alongLine('fence', 5, [
    [-96, 172],
    [-76, 174],
    [-62, 168],
  ]),
  { model: 'oak', at: [-101, 160], scale: 1.1, yaw: 2 },
  { model: 'maple', at: [-58, 162], yaw: 1 },
];

/** Придорожные вехи: по ним видно, куда ведёт дорога. */
const WAYSIDE: ObjectPlacement[] = [
  // Развилка
  { model: 'signpost', at: [46, 244], yaw: 0.4, scale: 1.4 },
  { model: 'shrine', at: [30, 262], yaw: facing([30, 262], CROSSROADS) },
  ...placeAll('lantern', [
    [34, 243],
    [54, 258],
  ]),
  { model: 'cart', at: [58, 244], yaw: 2.1 },
  // От восточного моста
  { model: 'signpost', at: [128, -31], yaw: -1.2, scale: 1.2 },
  { model: 'shrine', at: [214, 40], yaw: -1.7 },
  { model: 'haystack', at: [150, -14] },
  { model: 'haystack', at: [156, -10], scale: 0.8 },
  ...alongLine('fence', 5, [
    [140, -6],
    [140, 14],
    [172, 14],
    [172, -8],
  ]),
  // От южного моста
  { model: 'signpost', at: [7, 146], yaw: -0.5, scale: 1.2 },
  { model: 'cart', at: [16, 190], yaw: 0.9 },
  ...alongLine('fence', 5, [
    [70, 172],
    [100, 160],
    [128, 168],
  ]),
  // К лесу и озеру
  { model: 'totem', at: [-6, 279], yaw: 2.4 },
  { model: 'totem', at: [2, 293], yaw: 2.4 },
  { model: 'boat', at: [-102, 352], yaw: 0.7, floats: true },
  { model: 'tent', at: [-78, 338], yaw: -1 },
  { model: 'campfire', at: [-84, 344] },
];

/** Развалины храма: лестница колонн к уцелевшим воротам. */
const RUINS: ObjectPlacement[] = [
  { model: 'templeGate', at: [150, 482], yaw: facing([150, 482], [120, 462]) },
  ...placeAll('guardian', [[136, 480]], { yaw: -2.2 }),
  ...placeAll('guardian', [[146, 466]], { yaw: -2.2 }),
  { model: 'templeColumn', at: [158, 498], yaw: 0.2 },
  { model: 'brokenColumn', at: [164, 490], yaw: 1 },
  { model: 'templeColumn', at: [170, 482], yaw: 0.5 },
  { model: 'brokenColumn', at: [165, 508], yaw: 2 },
  { model: 'templeColumn', at: [184, 492], yaw: 1.4 },
  { model: 'templeColumn', at: [167, 516], yaw: 2.5 },
  { model: 'stele', at: [190, 510], yaw: facing([190, 510], [150, 482]) },
  ...alongLine('ruinWall', 7.4, [
    [156, 516],
    [170, 526],
  ]),
  ...alongLine('ruinWall', 7.4, [
    [184, 524],
    [202, 510],
  ]),
  ...alongLine('ruinWall', 7.4, [
    [204, 496],
    [196, 480],
  ]),
];

/** Застава бандитов перед порталом в их лагерь. */
const BANDITS: ObjectPlacement[] = [
  // У врат частокол расступается.
  ...[
    ...alongLine('palisade', 5, arc(OUTPOST, 34, 40, 27, 3.45)),
    ...alongLine('palisade', 5, arc(OUTPOST, 34, 40, 29, 0.2)),
  ].filter(({ at }) => Math.hypot(at[0] - OUTPOST_PORTAL[0], at[1] - OUTPOST_PORTAL[1]) > 10),
  { model: 'watchtower', at: [322, 34], yaw: 0.6 },
  { model: 'watchtower', at: [372, -22], yaw: 0.3 },
  { model: 'gateWood', at: [367, 4], yaw: -1.4, scale: 0.8 },
  { model: 'tent', at: [340, -8], yaw: 0.5 },
  { model: 'tent', at: [352, -14], yaw: -0.2 },
  { model: 'tent', at: [364, 24], yaw: 3 },
  { model: 'campfire', at: [350, 4] },
  { model: 'crates', at: [334, 6], yaw: 0.8 },
  { model: 'barrels', at: [360, -4], yaw: 1.8 },
  { model: 'cart', at: [338, 24], yaw: 1.1 },
];

/** Дуб-патриарх посреди дубравы в кольце камней. */
const STONE_CIRCLE: ObjectPlacement[] = [
  { model: 'ancientOak', at: OAKS, scale: 1.25 },
  ...arc(OAKS, 14.5, 11, 0, 0.3)
    .slice(1)
    .map((at): ObjectPlacement => ({ model: 'stele', at, yaw: facing(at, OAKS), scale: 0.75 })),
];

/** Ветреные луга: флаги вдоль дороги и мельница на холме. */
const MEADOWS: ObjectPlacement[] = [
  ...alongRoad('windBanner', EAST_ROAD, [112, 140, 168, 196, 224], { offset: 7.5 }),
  ...alongRoad('windBanner', EAST_ROAD, [126, 154, 182, 210, 238], { offset: -7.5, turn: Math.PI }),
  { model: 'windmill', at: [226, -56], yaw: facing([226, -56], [172, -26]) },
  { model: 'haystack', at: [212, -48] },
  { model: 'haystack', at: [214, -66], scale: 0.85 },
  { model: 'cart', at: [208, -58], yaw: 2.4 },
  ...alongLine('fence', 5, [
    [206, -76],
    [232, -78],
    [246, -64],
  ]),
];

/** Кабаньи поля: пшеница, тыквы и пугала, которых кабаны не боятся. */
const FIELDS: ObjectPlacement[] = [
  ...WHEAT_FIELDS.flatMap(({ center, size }) => inRows('wheat', center, size, 4)),
  ...inRows('pumpkins', PUMPKIN_FIELD, [4, 3], 5),
  { model: 'scarecrow', at: [101, 174.5] },
  { model: 'scarecrow', at: [80, 251], yaw: -0.6 },
  { model: 'scarecrow', at: [152, 249], yaw: 2.6 },
  { model: 'scarecrow', at: [66, 196], yaw: 0.4 },
  { model: 'haystack', at: [124, 188] },
  { model: 'haystack', at: [128, 194], scale: 0.8 },
  { model: 'haystack', at: [170, 230], scale: 1.1 },
  { model: 'cart', at: [122, 180], yaw: 1.2 },
  ...alongLine('fence', 5, [
    [48, 192],
    [48, 212],
    [58, 219],
  ]),
  ...alongLine('fence', 5, [
    [168, 222],
    [168, 252],
    [140, 254],
  ]),
];

/** Тропа к храму идёт под красными воротами. */
const MAPLE_GATES: ObjectPlacement[] = [
  ...alongRoad('torii', MAPLE_ROAD, [122, 131, 140, 149, 158, 167, 176]),
  ...alongRoad('torii', MAPLE_ROAD, [212], { scale: 1.15 }),
  { model: 'stonePagoda', at: [82, 412], yaw: 0.4 },
];

/** Медвежьи террасы: берлоги под уступами, малинник и разорённая пасека. */
const BEAR_PLACE: ObjectPlacement[] = [
  { model: 'bearCave', at: [304, 262], yaw: facing([304, 262], [294, 238]) },
  { model: 'bearCave', at: [342, 226], yaw: facing([342, 226], [318, 214]), scale: 1.15 },
  { model: 'bearCave', at: [272, 222], yaw: facing([272, 222], [288, 234]), scale: 0.9 },
  ...placeAll('beeTree', [
    [284, 250],
    [314, 212],
    [326, 244],
    [262, 262],
  ]),
  // Пасечник ушёл в спешке
  { model: 'tent', at: [250, 235], yaw: 0.9 },
  { model: 'campfire', at: [256, 242] },
  { model: 'barrels', at: [245, 243], yaw: 0.4 },
  { model: 'crates', at: [262, 237], yaw: 1.1 },
  { model: 'cart', at: [240, 249], yaw: -0.7 },
  // Каменные столбы — только по краям: по ним место видно издалека
  { model: 'spire', at: [330, 270], scale: 1.25, yaw: 1 },
  { model: 'spire', at: [341, 275], scale: 0.75, yaw: 2.4 },
  { model: 'spire', at: [354, 204], scale: 1, yaw: 4 },
  { model: 'spire', at: [364, 212], scale: 0.7, yaw: 5 },
  { model: 'spire', at: [300, 182], scale: 0.95, yaw: 3 },
];

const PORTAL_GATES: ObjectPlacement[] = [
  ...portalGate(TEMPLE_PORTAL, [150, 482]),
  ...portalGate(OUTPOST_PORTAL, [367, 4]),
];

const LANDMARKS: ObjectPlacement[] = [
  // Озеро: ивы у воды и каменная пагода
  ...placeAll('willow', [
    [-82, 372],
    [-92, 334],
    [-112, 322],
  ]),
  { model: 'stonePagoda', at: [-78, 384], yaw: 0.3 },
  // Бамбуковая роща: фонари вдоль тропы
  ...alongRoad('lantern', BAMBOO_ROAD, [30, 54, 78, 102], { offset: 4.5 }),
  ...alongRoad('lantern', BAMBOO_ROAD, [42, 66, 90], { offset: -4.5 }),
  { model: 'stonePagoda', at: [273, 131], scale: 1.2 },
  // Храм: каменная голова смотрит на дорогу
  { model: 'stoneHead', at: [212, 462], yaw: facing([212, 462], [196, 488]), scale: 1.5 },
  // Подступы к заставе
  { model: 'spikes', at: [311, 43], yaw: -0.92 },
  { model: 'spikes', at: [300, 27], yaw: -0.92 },
  { model: 'spikes', at: [305, 48], yaw: -0.6 },
  ...alongRoad('warBanner', OUTPOST_ROAD, [96, 126, 180], { offset: 6.5 }),
  ...alongRoad('warBanner', OUTPOST_ROAD, [96, 180], { offset: -6.5, turn: Math.PI }),
];

const EVERYWHERE = { from: [-280, -140], to: [420, 560] } as const;
const VILLAGE_SIDE = { center: [-14, -16], radius: 168 } as const;

/**
 * Местности узнают не по лесу, а по приметам, поэтому деревьев немного: они стоят
 * редко и не закрывают вид. Густота рощи — `count`.
 */
const WILD_SCATTER: ScatterRule[] = [
  // Кедровый лес — единственное по-настоящему тенистое место
  grove(FOREST, 84, {
    models: ['cedar'],
    count: 230,
    clearance: 3.5,
    scale: [0.95, 1.6],
  }),
  grove(FOREST, 80, {
    models: ['log', 'stump', 'boulder', 'bush'],
    count: 90,
    clearance: 3,
    scale: [0.7, 1.2],
  }),
  grove(BAMBOO, 56, { models: ['bamboo'], count: 190, clearance: 3, scale: [0.8, 1.3] }),
  grove(MAPLES, 88, {
    models: ['maple'],
    count: 170,
    clearance: 4.5,
    scale: [1, 1.7],
  }),
  grove(OAKS, 88, {
    models: ['oak'],
    // Вокруг патриарха — поляна.
    except: { center: OAKS, radius: 40 },
    count: 95,
    clearance: 5,
    scale: [1.1, 1.7],
  }),
  grove(OAKS, 84, {
    models: ['mushrooms', 'mushrooms', 'log', 'bush'],
    count: 130,
    clearance: 2.5,
    scale: [0.7, 1.7],
  }),
  grove(TEMPLE, 58, {
    models: ['maple', 'brokenColumn', 'bush', 'boulder'],
    count: 40,
    clearance: 4,
    scale: [0.8, 1.2],
  }),
  grove(TERRACES, 84, {
    models: ['berryBush'],
    count: 120,
    clearance: 2.5,
    scale: [0.8, 1.5],
  }),
  grove(TERRACES, 88, {
    models: ['boulder', 'log', 'stump', 'oak', 'deadTree'],
    count: 60,
    clearance: 4,
    scale: [0.8, 1.4],
  }),
  grove(OUTPOST, 70, {
    models: ['deadTree', 'stump', 'stump', 'boulder'],
    count: 60,
    clearance: 4,
    scale: [0.8, 1.3],
  }),
  // Озеро
  grove(LAKE, 88, {
    models: ['reeds'],
    aboveWater: [-0.5, 0.7],
    count: 700,
    clearance: 1,
    scale: [0.8, 1.4],
  }),
  grove(LAKE, 62, {
    models: ['lotus'],
    aboveWater: [-3.4, -0.9],
    floats: true,
    count: 170,
    clearance: 1,
    scale: [0.9, 1.7],
  }),
  grove(LAKE, 84, {
    models: ['willow'],
    aboveWater: [0.4, 2.6],
    count: 60,
    clearance: 4,
    scale: [0.8, 1.2],
  }),
  // Берега реки
  {
    from: [-200, 88],
    to: [130, 330],
    models: ['reeds'],
    aboveWater: [-0.5, 0.7],
    count: 1500,
    clearance: 1,
    scale: [0.7, 1.3],
  },
  // Одиночные деревья между местностями
  {
    ...EVERYWHERE,
    models: ['oak', 'oak', 'cedar', 'maple'],
    count: 170,
    except: VILLAGE_SIDE,
    clearance: 5,
    scale: [0.8, 1.35],
  },
  {
    ...EVERYWHERE,
    models: ['bush', 'flowers', 'flowers'],
    count: 1100,
    except: VILLAGE_SIDE,
    clearance: 2,
    scale: [0.7, 1.4],
  },
  {
    ...EVERYWHERE,
    models: ['boulder', 'boulder', 'crag'],
    count: 200,
    except: VILLAGE_SIDE,
    clearance: 5,
    scale: [0.5, 1.6],
  },
];

export const VALLEY_REGIONS: readonly RegionDefinition[] = [
  {
    id: 'village',
    isSafe: true,
    // Граница идёт по реке: безопасность кончается на середине моста.
    area: { polygon: [[-170, -170], ...RIVER.slice(0, 12), [-170, 130]] },
  },
  { id: 'fishery', isSafe: true, area: { center: [-76, 152], radius: 30 } },
  { id: 'oldTemple', area: { center: TEMPLE, radius: 52 } },
  { id: 'whisperingOaks', area: { center: OAKS, radius: 84 } },
  { id: 'mapleGrove', area: { center: MAPLES, radius: 86 } },
  { id: 'mirrorLake', area: { center: LAKE, radius: 78 } },
  { id: 'cedarForest', area: { center: FOREST, radius: 82 } },
  { id: 'bambooGrove', area: { center: BAMBOO, radius: 56 } },
  { id: 'bearTerraces', area: { center: TERRACES, radius: 82 } },
  { id: 'banditOutpost', area: { center: OUTPOST, radius: 62 } },
  { id: 'boarFields', area: { center: [104, 214], radius: 84 } },
  { id: 'windMeadows', area: { center: [196, -40], radius: 104 } },
];

/** Долина реки: безопасная деревня на севере и дикие земли вокруг неё. */
export const RIVER_VALLEY: LevelDefinition = {
  bounds: { min: [-280, -140], max: [420, 560] },
  terrain: {
    seed: 7,
    roughness: 1.7,
    hills: { height: 13, calm: { center: [-14, -10], radius: 152 } },
    rim: 74,
    terraces: [{ center: TERRACES, radius: 88, step: 4 }],
    waterLevel: -2.4,
    roads: [
      ...VILLAGE_ROADS,
      {
        points: [[0, 16], [1, 60], [0, 92], [0, 138], [8, 176], [24, 216], CROSSROADS],
        width: 8.5,
      },
      {
        points: EAST_ROAD,
        width: 8,
      },
      {
        points: [
          [2, 142],
          [-26, 154],
          [-54, 158],
          [-73, 151],
        ],
        width: 5,
      },
      { points: [CROSSROADS, [4, 284], [-40, 316], [-88, 350]], width: 6 },
      {
        points: MAPLE_ROAD,
        width: 6.5,
      },
      {
        points: [CROSSROADS, [104, 272], [172, 288], [236, 262], [292, 236], [330, 200]],
        width: 6.5,
      },
      {
        points: OUTPOST_ROAD,
        width: 7,
      },
      { points: [[180, 498], [224, 478], [268, 462], OAKS], width: 5 },
      {
        points: BAMBOO_ROAD,
        width: 4.5,
      },
    ],
    clearings: [
      ...VILLAGE_CLEARINGS,
      { center: CROSSROADS, radius: [13, 11], surface: 'dirt' },
      { center: [-74, 153], radius: [13, 8], surface: 'dirt' },
      { center: [-90, 354], radius: [14, 11], surface: 'sand' },
      { center: TEMPLE, radius: [22, 18], surface: 'cobble' },
      { center: OUTPOST, radius: [20, 16], surface: 'dirt' },
      { center: BAMBOO, radius: [8, 8], surface: 'dirt' },
      { center: OAKS, radius: [17, 15], surface: 'dirt' },
      ...WHEAT_FIELDS.map(
        ({ center, size }): Clearing => ({
          center,
          radius: [size[0] * 2.6, size[1] * 2.8],
          surface: 'dirt',
        }),
      ),
      { center: PUMPKIN_FIELD, radius: [13, 10], surface: 'dirt' },
    ],
    mountains: [
      // За пагодой и к западу от деревни
      {
        points: [
          [-96, -132],
          [-46, -138],
          [0, -146],
        ],
        radius: 27,
        height: 34,
      },
      {
        points: [
          [-204, -130],
          [-206, -30],
          [-196, 58],
        ],
        radius: 68,
        height: 74,
      },
      {
        points: [
          [-270, 120],
          [-268, 300],
          [-280, 420],
        ],
        radius: 66,
        height: 62,
      },
      // Скалы на внешнем берегу напротив деревни
      {
        points: [
          [122, 78],
          [106, 110],
        ],
        radius: 24,
        height: 26,
      },
      {
        points: [
          [-124, 80],
          [-118, 92],
        ],
        radius: 22,
        height: 17,
      },
      {
        points: [
          [128, 12],
          [136, 30],
        ],
        radius: 20,
        height: 16,
      },
      // Хребты, делящие долину на местности
      {
        points: [
          [292, -120],
          [300, -62],
          [288, -30],
        ],
        radius: 40,
        height: 42,
      },
      {
        points: [
          [160, 100],
          [150, 128],
        ],
        radius: 26,
        height: 20,
      },
      {
        points: [
          [196, 356],
          [262, 352],
          [340, 344],
          [410, 350],
        ],
        radius: 48,
        height: 52,
      },
      {
        points: [
          [-40, 384],
          [-34, 452],
          [-60, 512],
        ],
        radius: 34,
        height: 34,
      },
      {
        points: [
          [112, 350],
          [122, 392],
        ],
        radius: 28,
        height: 26,
      },
      {
        points: [
          [356, 96],
          [400, 120],
        ],
        radius: 40,
        height: 40,
      },
      // Террасы
      {
        points: [
          [280, 280],
          [304, 292],
          [346, 282],
        ],
        radius: 26,
        height: 18,
      },
      {
        points: [
          [346, 184],
          [372, 226],
        ],
        radius: 27,
        height: 17,
      },
    ],
    river: { points: RIVER, width: 18, bank: 6, depth: 2.6 },
    lakes: [
      { center: [-74, 122], radius: [25, 13], depth: 2.8 },
      { center: LAKE, radius: [50, 40], depth: 4 },
    ],
  },
  objects: [
    ...VILLAGE_OBJECTS,
    ...FISHERY,
    ...WAYSIDE,
    ...RUINS,
    ...BANDITS,
    ...STONE_CIRCLE,
    ...MEADOWS,
    ...FIELDS,
    ...MAPLE_GATES,
    ...BEAR_PLACE,
    ...LANDMARKS,
    ...PORTAL_GATES,
  ],
  scatter: [...VILLAGE_SCATTER, ...WILD_SCATTER],
};
