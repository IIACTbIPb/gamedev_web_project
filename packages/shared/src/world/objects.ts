/** Коробка столкновений в координатах модели: начало — на земле под центром модели. */
export interface BoxShape {
  center: readonly [x: number, y: number, z: number];
  size: readonly [width: number, height: number, depth: number];
}

export interface ObjectShape {
  boxes: readonly BoxShape[];
  /** Радиус ровной вытоптанной площадки под постройкой, метры. */
  pad?: number;
  /** По верхним граням можно ходить. */
  walkable?: boolean;
  /** Мост: ложится на берега на этом расстоянии друг от друга, а не на дно. */
  span?: number;
}

const box = (width: number, height: number, depth: number, x = 0, z = 0, bottom = 0): BoxShape => ({
  center: [x, bottom + height / 2, z],
  size: [width, height, depth],
});

const PILLAR_BOTTOM = -1;

const SHAPES = {
  // Ворота и стены
  gateStone: {
    boxes: [-12.5, -5, 5, 12.5].map((x) => box(2.2, 16, 2.6, x, 0, PILLAR_BOTTOM)),
  },
  gateWood: {
    boxes: [-9.5, -3.6, 3.6, 9.5].map((x) => box(1.6, 12, 2.2, x, 0, PILLAR_BOTTOM)),
  },
  wall: { boxes: [box(8, 7, 1.4, 0, 0, -1.5)] },
  wallTower: { boxes: [box(2.6, 9, 2.6, 0, 0, -1.5)] },
  wallGate: { boxes: [box(2.6, 9, 3, -5.2, 0, -1), box(2.6, 9, 3, 5.2, 0, -1)], pad: 6 },
  fence: { boxes: [box(5, 1.9, 0.35)] },

  // Дома
  pagoda: { boxes: [box(21, 1.4, 21), box(16, 34, 16)], pad: 15 },
  hall: { boxes: [box(24, 1, 16), box(21, 16, 12.5)], pad: 15 },
  inn: { boxes: [box(13, 14, 10.5, -3.5), box(8, 8, 9, 7, 0.5)], pad: 12 },
  shop: { boxes: [box(12.5, 9.5, 9), box(0.5, 4, 0.5, -5.6, 7), box(0.5, 4, 0.5, 5.6, 7)], pad: 9 },
  smithy: {
    boxes: [box(9.5, 8.5, 8.5, 1), box(3, 15, 3, -5.4, 0.5)],
    pad: 8,
  },
  pavilion: { boxes: [box(13, 1, 13), box(9.6, 13, 9.6)], pad: 9 },
  windmill: { boxes: [box(10, 22, 10)], pad: 9 },
  yurt: { boxes: [box(8.4, 5, 8.4)], pad: 6 },
  bridge: {
    boxes: [box(9, 2, 36, 0, 0, -2), box(0.6, 3.4, 36, -4.4, 0, -2), box(0.6, 3.4, 36, 4.4, 0, -2)],
    walkable: true,
    span: 33,
  },

  // Рыбацкий двор
  fisherHouse: { boxes: [box(11, 9, 8.5), box(9, 0.9, 3.6, 0, 6)], pad: 9 },
  pier: {
    boxes: [box(4.4, 1.6, 20, 0, 0, -1.45), box(9, 1.6, 5, 0, -11.5, -1.45)],
    walkable: true,
    span: 19,
  },
  boat: { boxes: [box(2, 1.2, 5.6)] },
  fishRack: { boxes: [box(4.6, 2.6, 0.8)] },

  // Дикие земли
  templeColumn: { boxes: [box(1.8, 8, 1.8)] },
  brokenColumn: { boxes: [box(1.8, 3.2, 1.8)] },
  ruinWall: { boxes: [box(7, 4, 1.4)] },
  templeGate: { boxes: [box(2, 9, 2, -4.6), box(2, 9, 2, 4.6)] },
  stele: { boxes: [box(2, 4.6, 1)] },
  guardian: { boxes: [box(2.4, 4.4, 3)] },
  shrine: { boxes: [box(2.8, 4.4, 2.6)], pad: 3 },
  watchtower: {
    boxes: [
      box(0.6, 10, 0.6, -2, -2),
      box(0.6, 10, 0.6, 2, -2),
      box(0.6, 10, 0.6, -2, 2),
      box(0.6, 10, 0.6, 2, 2),
    ],
    pad: 4,
  },
  palisade: { boxes: [box(5, 4.4, 0.8)] },
  tent: { boxes: [box(4.4, 3, 5)], pad: 4 },
  campfire: { boxes: [box(1.8, 0.8, 1.8)] },

  // Приметы местностей
  wheat: { boxes: [] },
  pumpkins: { boxes: [box(2.6, 1, 2.6)] },
  scarecrow: { boxes: [box(0.5, 3.6, 0.5)] },
  windBanner: { boxes: [box(0.6, 9, 0.6)] },
  warBanner: { boxes: [box(0.6, 9, 0.6)] },
  spikes: { boxes: [box(4.8, 1.8, 1.8)] },
  log: { boxes: [box(7, 1, 1.2)] },
  mushrooms: { boxes: [box(1.4, 2, 1.4)] },
  lotus: { boxes: [] },
  willow: { boxes: [box(1.2, 7, 1.2)] },
  spire: { boxes: [box(5.4, 17, 5)] },
  torii: { boxes: [box(1, 8, 1, -3.7), box(1, 8, 1, 3.7)] },
  ancientOak: { boxes: [box(4.8, 16, 4.8)] },
  stoneHead: { boxes: [box(4.8, 5.6, 4.6)] },
  stonePagoda: { boxes: [box(2.6, 6.6, 2.6)] },

  // Врата: помост в две ступени и опоры арки, проход посередине
  portalBase: {
    boxes: [
      box(16, 1.2, 6.6, 0, 0, -0.98),
      box(6.6, 1.2, 16, 0, 0, -0.98),
      box(11.8, 1.2, 11.8, 0, 0, -0.98),
      box(13.6, 1.4, 5.6, 0, 0, -0.96),
      box(5.6, 1.4, 13.6, 0, 0, -0.96),
      box(10, 1.4, 10, 0, 0, -0.96),
    ],
    walkable: true,
    pad: 9,
  },
  portalArch: { boxes: [box(3.4, 9.5, 2, -4.2), box(3.4, 9.5, 2, 4.2)] },

  // Медвежьи террасы
  bearCave: {
    boxes: [
      box(3.4, 6, 7, -4.2, -0.6, -1),
      box(3.4, 6, 7, 4.2, -0.6, -1),
      box(11, 6, 2.6, 0, -3.6, -1),
    ],
    pad: 6,
  },
  berryBush: { boxes: [] },
  beeTree: { boxes: [box(1.6, 8, 1.6)] },

  // Зимний край
  fir: { boxes: [box(1, 9, 1)] },
  iceCrystal: { boxes: [box(3, 5, 3)] },
  mammothBones: {
    boxes: [box(1.6, 5, 9.5, -2.7, -1), box(1.6, 5, 9.5, 2.7, -1), box(2.6, 3.4, 3, 0, 6.4)],
  },
  snowman: { boxes: [box(1.8, 3.4, 1.8)] },
  snowdrift: { boxes: [] },

  // Мелочи
  lamp: { boxes: [box(0.5, 6, 0.5)] },
  lantern: { boxes: [box(1.2, 3.4, 1.2)] },
  totem: { boxes: [box(1.1, 8, 1.1)] },
  signpost: { boxes: [box(0.4, 3.4, 0.4)] },
  well: { boxes: [box(3, 1.6, 3)] },
  stall: {
    boxes: [box(5, 1.7, 2.2, 0, 0.6), box(0.3, 4, 0.3, -2.7, 1.6), box(0.3, 4, 0.3, 2.7, 1.6)],
  },
  cart: { boxes: [box(2.4, 2, 4)] },
  crates: { boxes: [box(2.8, 1.5, 2)] },
  barrels: { boxes: [box(2.4, 1.7, 1.8)] },
  haystack: { boxes: [box(3.6, 2.8, 3.6)] },
  pedestal: { boxes: [box(5, 1.5, 5)], pad: 4 },
  boulder: { boxes: [box(2.6, 1.9, 2.2, 0, 0, -0.3)] },
  crag: { boxes: [box(4.6, 4.6, 4.2, 0, 0, -1.2)] },

  // Растения
  oak: { boxes: [box(1.1, 8, 1.1)] },
  cedar: { boxes: [box(0.9, 9, 0.9)] },
  maple: { boxes: [box(0.8, 7, 0.8)] },
  bamboo: { boxes: [box(1.6, 9, 1.6)] },
  deadTree: { boxes: [box(0.8, 7, 0.8)] },
  stump: { boxes: [box(1.4, 0.9, 1.4)] },
  reeds: { boxes: [] },
  bush: { boxes: [] },
  flowers: { boxes: [] },

  // Персонажи и статуи
  warriorStatue: { boxes: [box(1.26, 1.9, 0.68, 0, 0, -0.95)] },
  pathfinder: { boxes: [box(0.4, 0.8, 0.4)] },
} satisfies Record<string, ObjectShape>;

export type ObjectModel = keyof typeof SHAPES;

/**
 * Формы всех объектов карты. Те же данные использует физика клиента, стрелы и проверка
 * движения на сервере. Размеры должны совпадать с моделью: их видно в режиме `?colliders`.
 */
export const OBJECT_SHAPES: Record<ObjectModel, ObjectShape> = SHAPES;
