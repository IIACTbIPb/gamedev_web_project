import { alongLine, arc, facing, placeAll } from '../builders';
import type { ObjectModel } from '../objects';
import type { Clearing, ObjectPlacement, Point, Road, ScatterRule } from '../types';

const PLAZA: Point = [0, 0];
const ARENA: Point = [-64, 62];

const building = (model: ObjectModel, at: Point, target: Point = PLAZA): ObjectPlacement => ({
  model,
  at,
  yaw: facing(at, target),
});

const BUILDINGS: ObjectPlacement[] = [
  // Вокруг площади
  building('inn', [-43, 18]),
  building('pavilion', [40, 15]),
  building('hall', [51, -45]),
  building('shop', [60, -4]),
  building('smithy', [63, 27]),
  // Вдоль дорог
  building('inn', [-60, -27], [-52, 0]),
  building('shop', [33, -61], [17, -58]),
  building('shop', [23, 53], [0, 53]),
  building('smithy', [-22, 62], [0, 60]),
  building('shop', [-88, 14], [-90, -10]),
  // Мельница и пастбище на западе
  building('windmill', [-106, -46], [-70, 0]),
  building('smithy', [-118, 12], [-110, -14]),
  // Стойбище за северными воротами
  building('yurt', [27, -124], [40, -112]),
  building('yurt', [47, -127], [40, -112]),
  building('yurt', [58, -113], [40, -112]),
];

/** Двор пагоды за каменной стеной. */
const COMPOUND: ObjectPlacement[] = [
  { model: 'pagoda', at: [-42, -86] },
  { model: 'wallGate', at: [-40, -56] },
  ...alongLine('wall', 8, [
    [-46.5, -56],
    [-72, -56],
    [-72, -108],
    [-12, -108],
    [-12, -56],
    [-33.5, -56],
  ]),
  ...placeAll('wallTower', [
    [-72, -56],
    [-72, -108],
    [-12, -108],
    [-12, -56],
  ]),
  ...placeAll('lantern', [
    [-47, -66],
    [-33, -66],
  ]),
  { model: 'cedar', at: [-62, -98], scale: 0.9 },
  { model: 'cedar', at: [-21, -66], scale: 0.8, yaw: 2 },
  { model: 'maple', at: [-63, -65], yaw: 1 },
  { model: 'maple', at: [-20, -98], yaw: 4 },
];

const GATES_AND_BRIDGES: ObjectPlacement[] = [
  { model: 'gateStone', at: [0, 80] },
  { model: 'gateStone', at: [63, -33.5], yaw: 2.29, scale: 0.75 },
  { model: 'gateStone', at: [23, -84], yaw: 2.78, scale: 0.62 },
  { model: 'gateWood', at: [-78, -11], yaw: 1.29 },
  { model: 'bridge', at: [0, 110] },
  { model: 'bridge', at: [89.5, -42], yaw: Math.PI / 2 },
];

const DETAILS: ObjectPlacement[] = [
  // Площадь
  { model: 'pedestal', at: PLAZA },
  { model: 'warriorStatue', at: PLAZA, scale: 2.4, lift: 3.7 },
  { model: 'pathfinder', at: [9, 27], scale: 3, lift: 0, yaw: facing([9, 27], [0, 44]) },
  ...placeAll('totem', [
    [19, -15],
    [28, -9],
  ]),
  building('stall', [-29, 10]),
  building('stall', [-31, 2]),
  building('stall', [29, 7]),
  { model: 'well', at: [-27, -17] },

  // Фонари вдоль дорог
  ...placeAll('lamp', [
    [-7, 28],
    [7, 28],
    [-7, 50],
    [7, 50],
    [-7, 70],
    [7, 70],
    [-24, 26],
    [36, -17],
    [54, -33],
    [-42, 4],
    [-62, 1],
    [10, -28],
    [-22, -30],
    [-32, -48],
    [40, 34],
  ]),
  ...placeAll('lantern', [
    [-19, 15],
    [19, 15],
    [-19, -15],
    [8, -20],
    [-7, 88],
    [7, 88],
    [68, 52],
    [54, 68],
  ]),

  // Тренировочная арена
  ...alongLine('fence', 5, arc(ARENA, 16.5, 20, 2, 2.35)),
  { model: 'crates', at: [-50, 74], yaw: 0.7 },
  { model: 'signpost', at: [-48, 51], yaw: 0.9 },

  // Каменный круг у обрыва
  { model: 'signpost', at: [62, 62], yaw: -0.8, scale: 1.2 },
  { model: 'crag', at: [78, 70], yaw: 0.4 },
  { model: 'boulder', at: [73, 75], yaw: 1.4, scale: 1.3 },
  { model: 'boulder', at: [81, 63], yaw: 2.6 },

  // Хозяйство
  { model: 'cart', at: [51, 34], yaw: 0.5 },
  { model: 'barrels', at: [66, 35], yaw: 1.2 },
  { model: 'crates', at: [51, -12], yaw: -0.4 },
  { model: 'barrels', at: [-33, 27], yaw: 2.2 },
  { model: 'crates', at: [15, 60], yaw: 1.5 },
  { model: 'barrels', at: [-14, 54], yaw: 0.2 },
  { model: 'cart', at: [-98, 6], yaw: 1.9 },
  { model: 'haystack', at: [-101, 24] },
  { model: 'haystack', at: [-107, 27], scale: 0.8 },
  { model: 'haystack', at: [-92, -52], scale: 0.9 },
  ...alongLine('fence', 5, [
    [-126, 24],
    [-126, 44],
    [-96, 44],
    [-96, 32],
  ]),
  { model: 'crates', at: [36, -108], yaw: 0.3 },
  { model: 'cart', at: [22, -112], yaw: 2.4 },

  // Деревья, поставленные вручную: обрамляют площадь и дорогу к воротам
  { model: 'oak', at: [18, 20], scale: 1, yaw: 0.6 },
  { model: 'oak', at: [-20, 40], scale: 0.95, yaw: 2.1 },
  { model: 'cedar', at: [17, 74], scale: 1.1, yaw: 1 },
  { model: 'oak', at: [-19, 80], scale: 1.05, yaw: 4 },
  { model: 'oak', at: [34, -28], scale: 0.9, yaw: 3 },
  { model: 'cedar', at: [-46, -34], scale: 1, yaw: 5 },
  { model: 'oak', at: [-62, 36], scale: 1.1, yaw: 5.4 },
  { model: 'maple', at: [46, 48], yaw: 0.2 },
  { model: 'maple', at: [8, -46], yaw: 2.2, scale: 0.9 },
];

export const VILLAGE_OBJECTS: readonly ObjectPlacement[] = [
  ...BUILDINGS,
  ...COMPOUND,
  ...GATES_AND_BRIDGES,
  ...DETAILS,
];

export const VILLAGE_ROADS: readonly Road[] = [
  {
    points: [
      [4, -14],
      [13, -44],
      [22, -80],
      [38, -114],
    ],
    width: 6.5,
  },
  {
    points: [
      [-14, -10],
      [-30, -30],
      [-40, -48],
      [-41, -74],
    ],
    width: 6.5,
  },
  {
    points: [
      [-22, 2],
      [-54, -4],
      [-82, -12],
      [-108, -18],
      [-138, -8],
    ],
    width: 6.5,
  },
  {
    points: [
      [-8, 14],
      [-30, 34],
      [-53, 54],
    ],
    width: 5.5,
  },
  {
    points: [
      [12, 14],
      [34, 36],
      [58, 58],
    ],
    width: 6,
  },
  {
    points: [
      [-104, -18],
      [-108, 0],
      [-112, 34],
    ],
    width: 4.5,
  },
];

export const VILLAGE_CLEARINGS: readonly Clearing[] = [
  { center: PLAZA, radius: [26, 18], surface: 'cobble' },
  { center: [62, 62], radius: [10, 10], surface: 'cobble' },
  { center: ARENA, radius: [16, 16], surface: 'sand' },
  { center: [42, -115], radius: [15, 11], surface: 'dirt' },
];

export const VILLAGE_SCATTER: readonly ScatterRule[] = [
  {
    models: ['oak', 'oak', 'cedar'],
    count: 330,
    from: [-150, -150],
    to: [150, 150],
    except: { center: PLAZA, radius: 36 },
    clearance: 5,
    scale: [0.75, 1.25],
  },
  {
    models: ['maple'],
    count: 60,
    from: [-140, -140],
    to: [140, 140],
    except: { center: PLAZA, radius: 50 },
    clearance: 5,
    scale: [0.8, 1.15],
  },
  {
    models: ['bush', 'bush', 'flowers'],
    count: 420,
    from: [-138, -138],
    to: [138, 138],
    except: { center: PLAZA, radius: 24 },
    clearance: 2,
    scale: [0.7, 1.3],
  },
  {
    models: ['boulder', 'boulder', 'crag'],
    count: 70,
    from: [-145, -145],
    to: [145, 145],
    except: { center: PLAZA, radius: 70 },
    clearance: 5,
    scale: [0.5, 1.3],
  },
];
