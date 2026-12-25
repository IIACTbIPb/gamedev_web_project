import type { CreatureId } from '../archetypes';
import { BANDIT_CAMP, CAMP_PORTAL } from './levels/banditCamp';
import { FROSTLANDS, FROSTLANDS_PORTAL, FROSTLANDS_REGIONS } from './levels/frostlands';
import { OUTPOST_PORTAL, RIVER_VALLEY, TEMPLE_PORTAL, VALLEY_REGIONS } from './levels/riverValley';
import type { RegionDefinition } from './regions';
import type { LevelDefinition, Point } from './types';

export const ZONE_IDS = ['village', 'banditCamp', 'frostlands'] as const;
/** Хранится в базе данных: переименование требует миграции. */
export type ZoneId = (typeof ZONE_IDS)[number];

export interface SpawnerDefinition {
  /** Уникален в пределах зоны: по нему сохраняется состояние. */
  id: string;
  creatureId: CreatureId;
  level: number;
  at: Point;
  /** Разброс групп вокруг точки, метры. */
  radius: number;
  /** Мобы живут группами: ударишь одного — ответят все. */
  packs: number;
  packSize: readonly [min: number, max: number];
  /** Через сколько возрождается группа, убитая целиком. */
  respawnSeconds: number;
  /** Помнить время возрождения после перезапуска сервера — для боссов. */
  persistent?: boolean;
}

export interface PortalDefinition {
  id: string;
  at: Point;
  radius: number;
  to: { zoneId: ZoneId; at: Point };
}

/** Место, откуда можно закинуть удочку. */
export interface FishingSpot {
  at: Point;
  radius: number;
  /** Куда летит поплавок. */
  water: Point;
}

export interface ZoneDefinition {
  level: LevelDefinition;
  /** Могут ли игроки ранить друг друга. */
  pvp: boolean;
  /** Где появляются новые и возрождаются погибшие. */
  spawnPoint: { at: Point; radius: number };
  spawners: readonly SpawnerDefinition[];
  portals: readonly PortalDefinition[];
  regions: readonly RegionDefinition[];
  fishingSpots: readonly FishingSpot[];
}

export const START_ZONE: ZoneId = 'village';

const pack = (
  id: string,
  creatureId: CreatureId,
  level: number,
  at: Point,
  radius: number,
  packs: number,
  packSize: readonly [number, number] = [2, 3],
): SpawnerDefinition => ({
  id,
  creatureId,
  level,
  at,
  radius,
  packs,
  packSize,
  respawnSeconds: 25,
});

/** Все зоны мира. Каждая симулируется отдельно и ничего не знает об остальных. */
export const ZONES: Record<ZoneId, ZoneDefinition> = {
  village: {
    level: RIVER_VALLEY,
    pvp: true,
    spawnPoint: { at: [0, 42], radius: 4 },
    regions: VALLEY_REGIONS,
    // Чем дальше от деревни, тем сильнее.
    spawners: [
      pack('dogs_road', 'WildDog', 1, [172, -58], 34, 5),
      pack('dogs_south', 'WildDog', 1, [42, 178], 26, 3),
      pack('dogs_hills', 'HungryDog', 2, [232, -18], 30, 4),
      pack('dogs_ridge', 'GreyDog', 3, [226, -66], 24, 4),
      pack('dog_leaders', 'DogLeader', 4, [238, -100], 16, 2, [1, 2]),
      pack('boars_fields', 'Boar', 3, [120, 180], 38, 5),
      pack('boars_crossroads', 'Boar', 3, [88, 262], 26, 3),
      pack('wolves_edge', 'Wolf', 4, [-34, 222], 26, 3),
      pack('wolves_forest', 'Wolf', 5, [-88, 262], 42, 6),
      pack('wolves_bamboo', 'Wolf', 5, [262, 132], 32, 4),
      pack('bears_lake', 'Bear', 7, [-66, 408], 28, 3, [2, 2]),
      pack('bears_terraces', 'Bear', 7, [308, 232], 48, 6, [2, 2]),
      pack('tigers_grove', 'Tiger', 9, [48, 438], 44, 5),
      pack('tigers_temple', 'Tiger', 10, [196, 492], 30, 3),
      pack('wolves_oaks', 'Wolf', 8, [286, 436], 34, 3),
      pack('bears_oaks', 'Bear', 9, [342, 462], 36, 4, [2, 2]),
      pack('bandits_outpost', 'Bandit', 6, [346, 12], 26, 5),
      pack('bandits_road', 'Bandit', 5, [286, 52], 18, 2),
    ],
    portals: [
      {
        id: 'to_camp',
        at: OUTPOST_PORTAL,
        radius: 2,
        to: { zoneId: 'banditCamp', at: [0, 19] },
      },
      {
        id: 'to_frostlands',
        at: TEMPLE_PORTAL,
        radius: 2,
        to: { zoneId: 'frostlands', at: [1, 104] },
      },
    ],
    fishingSpots: [
      { at: [-72, 131], radius: 7, water: [-72, 120] },
      { at: [-84, 353], radius: 10, water: [-105, 360] },
    ],
  },
  banditCamp: {
    level: BANDIT_CAMP,
    pvp: false,
    spawnPoint: { at: [0, 19], radius: 1.5 },
    regions: [],
    spawners: [
      pack('camp_guards', 'Bandit', 7, [0, 0], 11, 3),
      {
        id: 'chief',
        creatureId: 'BanditChief',
        level: 10,
        at: [0, -20],
        radius: 0,
        packs: 1,
        packSize: [1, 1],
        respawnSeconds: 300,
        persistent: true,
      },
    ],
    portals: [
      {
        id: 'to_valley',
        at: CAMP_PORTAL,
        radius: 2,
        to: { zoneId: 'village', at: [373, 3] },
      },
    ],
    fishingSpots: [],
  },
  frostlands: {
    level: FROSTLANDS,
    pvp: true,
    spawnPoint: { at: [0, 92], radius: 4 },
    regions: FROSTLANDS_REGIONS,
    spawners: [
      pack('wolves_road', 'FrostWolf', 11, [58, 76], 18, 3),
      pack('wolves_pines', 'FrostWolf', 12, [-112, 14], 42, 6),
      pack('leopards_lake', 'SnowLeopard', 13, [0, -6], 44, 5),
      pack('ice_bears', 'IceBear', 14, [112, -6], 44, 5, [2, 2]),
    ],
    portals: [
      {
        id: 'to_valley',
        at: FROSTLANDS_PORTAL,
        radius: 2,
        to: { zoneId: 'village', at: [168, 501] },
      },
    ],
    fishingSpots: [],
  },
};

export const isZoneId = (id: string): id is ZoneId => (ZONE_IDS as readonly string[]).includes(id);
