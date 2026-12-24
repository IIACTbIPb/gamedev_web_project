import type { ObjectModel } from '@game/shared';
import type { ReliefPalette } from '@/engine/world/reliefImage';

/** Краски карты: мини-карты и карты мира. */
export const RELIEF_PALETTE: ReliefPalette = {
  heights: [
    [0, [112, 136, 74]],
    [10, [138, 150, 86]],
    [24, [148, 136, 96]],
    [48, [134, 122, 106]],
    [90, [192, 186, 176]],
  ],
  // Земля дорог, мостовая, песок.
  coverage: [
    [196, 166, 118],
    [182, 174, 158],
    [216, 196, 146],
  ],
  snow: [236, 242, 248],
  ice: [150, 200, 220],
  shallow: [104, 164, 172],
  deep: [48, 104, 134],
  deepAt: 2.4,
};

/** Как объект виден сверху: крона нужного радиуса (метры) или крыша по его размерам. */
export type ObjectMark = { crown: string; radius: number } | { roof: string };

const TILES = { roof: '#a8432c' };
const WOOD = { roof: '#8a5f38' };
const STONE = { roof: '#d3cab6' };

/** Чего здесь нет, того нет и на карте: мелочь только рябила бы. */
export const OBJECT_MARKS: Partial<Record<ObjectModel, ObjectMark>> = {
  oak: { crown: '#56752f', radius: 3 },
  cedar: { crown: '#365a35', radius: 2.4 },
  // Охра, а не настоящий красный: красные точки на карте — мобы.
  maple: { crown: '#cf9438', radius: 2.7 },
  bamboo: { crown: '#86a845', radius: 1.7 },
  deadTree: { crown: '#7d6a50', radius: 1.4 },
  wheat: { crown: '#d9b04c', radius: 2.3 },
  pumpkins: { crown: '#d9782c', radius: 1.5 },
  willow: { crown: '#93ab4e', radius: 3 },
  ancientOak: { crown: '#3f6b2c', radius: 13 },
  spire: { crown: '#a59c8c', radius: 3 },
  beeTree: { crown: '#7f8a35', radius: 3.4 },
  berryBush: { crown: '#8d4a3a', radius: 1.2 },
  bearCave: { crown: '#7d766a', radius: 6 },
  fir: { crown: '#2f5546', radius: 2.6 },
  iceCrystal: { crown: '#8fd6f2', radius: 2 },
  mammothBones: { crown: '#d9cfae', radius: 3.6 },
  crag: { crown: '#8b8478', radius: 2.4 },
  boulder: { crown: '#98917f', radius: 1.2 },

  pagoda: TILES,
  hall: TILES,
  inn: TILES,
  shop: TILES,
  smithy: TILES,
  pavilion: TILES,
  fisherHouse: TILES,
  windmill: { roof: '#c9b083' },
  yurt: { roof: '#e2d6b8' },
  tent: { roof: '#d2bd8c' },
  torii: { roof: '#c23a1e' },
  portalBase: { roof: '#6d6f78' },
  portalArch: { roof: '#3f4149' },
  stoneHead: STONE,
  stonePagoda: STONE,
  bridge: WOOD,
  pier: WOOD,
  watchtower: WOOD,
  palisade: WOOD,
  gateWood: WOOD,
  gateStone: STONE,
  wall: STONE,
  wallTower: STONE,
  wallGate: STONE,
  ruinWall: STONE,
  templeGate: STONE,
  templeColumn: STONE,
  stele: STONE,
};
