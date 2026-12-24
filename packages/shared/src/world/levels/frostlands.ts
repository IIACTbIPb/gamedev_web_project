import { alongRoad, facing, grove, placeAll, portalGate } from '../builders';
import type { RegionDefinition } from '../regions';
import type { LevelDefinition, ObjectPlacement, Point, ScatterRule } from '../types';

export const FROSTLANDS_PORTAL: Point = [0, 116];
const CAMP: Point = [0, 78];
const LAKE: Point = [0, -4];
const PINES: Point = [-112, 12];
const MAMMOTHS: Point = [114, -2];

const PORTAL_ROAD: Point[] = [FROSTLANDS_PORTAL, [2, 98], CAMP];
const PINES_ROAD: Point[] = [CAMP, [-38, 72], [-78, 50], [-108, 22], [-142, 6]];
const MAMMOTHS_ROAD: Point[] = [CAMP, [42, 68], [82, 42], [108, 10], [122, -34]];

const OBJECTS: ObjectPlacement[] = [
  ...portalGate(FROSTLANDS_PORTAL, CAMP),
  ...alongRoad('lantern', PORTAL_ROAD, [12, 22, 32], { offset: 5.5 }),
  ...alongRoad('lantern', PORTAL_ROAD, [12, 22, 32], { offset: -5.5 }),
  // Лагерь
  { model: 'signpost', at: [9, 71], yaw: -0.8, scale: 1.3 },
  { model: 'snowman', at: [-9, 69], yaw: 0.5 },
  { model: 'tent', at: [-17, 84], yaw: 1.9 },
  { model: 'tent', at: [16, 87], yaw: -2 },
  { model: 'campfire', at: [-9, 81] },
  { model: 'crates', at: [-22, 89], yaw: 0.6 },
  { model: 'barrels', at: [19, 79], yaw: 1.4 },
  // Озеро: кристаллы пробили лёд
  { model: 'iceCrystal', at: [-8, 0], scale: 2.1, yaw: 0.4 },
  { model: 'iceCrystal', at: [-18, -6], scale: 1.2, yaw: 2 },
  { model: 'iceCrystal', at: [1, 6], scale: 1.3, yaw: 4 },
  { model: 'iceCrystal', at: [30, -14], scale: 1, yaw: 1 },
  { model: 'boat', at: [26, 36], yaw: 1.1 },
  { model: 'fishRack', at: [34, 40], yaw: 0.4 },
  // Кладбище мамонтов
  { model: 'mammothBones', at: [100, -22], yaw: 2.6, scale: 1.4 },
  { model: 'mammothBones', at: [140, 6], yaw: 0.7, scale: 1.1 },
  { model: 'mammothBones', at: [82, 4], yaw: -1.2 },
  { model: 'iceCrystal', at: [146, -30], scale: 1.8, yaw: 3 },
  { model: 'iceCrystal', at: [153, -22], scale: 1.1, yaw: 1 },
  ...placeAll('totem', [
    [68, 60],
    [59, 47],
  ]),
  // Белый бор
  { model: 'shrine', at: [-150, 16], yaw: facing([-150, 16], [-124, 14]) },
];

const EVERYWHERE = { from: [-190, -130], to: [190, 155] } as const;

const SCATTER: ScatterRule[] = [
  grove(PINES, 72, { models: ['fir'], count: 190, clearance: 3.5, scale: [0.8, 1.5] }),
  grove(PINES, 70, {
    models: ['log', 'stump', 'snowdrift', 'boulder'],
    count: 55,
    clearance: 3,
    scale: [0.7, 1.2],
  }),
  grove(MAMMOTHS, 72, {
    models: ['snowdrift', 'boulder', 'deadTree', 'iceCrystal'],
    count: 55,
    clearance: 4,
    scale: [0.6, 1.3],
  }),
  { ...EVERYWHERE, models: ['fir'], count: 110, clearance: 5, scale: [0.7, 1.4] },
  {
    ...EVERYWHERE,
    models: ['snowdrift', 'snowdrift', 'boulder', 'crag'],
    count: 190,
    clearance: 4,
    scale: [0.6, 1.7],
  },
];

export const FROSTLANDS_REGIONS: readonly RegionDefinition[] = [
  // У портала никто не нападёт на того, у кого ещё грузится карта.
  { id: 'frostCamp', isSafe: true, area: { center: [0, 96], radius: 34 } },
  { id: 'frozenLake', area: { center: LAKE, radius: 60 } },
  { id: 'whitePines', area: { center: PINES, radius: 68 } },
  { id: 'mammothFields', area: { center: MAMMOTHS, radius: 68 } },
];

/** Зимний край: лагерь у портала, замёрзшее озеро, белый бор и кладбище мамонтов. */
export const FROSTLANDS: LevelDefinition = {
  bounds: { min: [-185, -120], max: [185, 145] },
  terrain: {
    seed: 23,
    roughness: 1.7,
    hills: { height: 9, calm: { center: CAMP, radius: 36 } },
    rim: 74,
    isSnowy: true,
    waterLevel: -20,
    roads: [
      { points: PORTAL_ROAD, width: 7 },
      { points: PINES_ROAD, width: 6 },
      { points: MAMMOTHS_ROAD, width: 6 },
      { points: [CAMP, [12, 58], [16, 38]], width: 5 },
    ],
    clearings: [
      { center: CAMP, radius: [14, 11], surface: 'dirt' },
      { center: LAKE, radius: [52, 34], surface: 'ice' },
    ],
    // Острова скал за озером
    mountains: [
      {
        points: [
          [-56, -66],
          [-44, -84],
        ],
        radius: 26,
        height: 28,
      },
      {
        points: [
          [52, -76],
          [66, -66],
        ],
        radius: 28,
        height: 32,
      },
    ],
  },
  objects: OBJECTS,
  scatter: SCATTER,
};
