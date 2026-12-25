import type { ItemId } from '../items';
import type { Vec3 } from '../math';
import type { Point, ZoneId } from '../world';
import type { QuestId } from './quests';

export * from './fishing';
export * from './quests';

export interface NpcDefinition {
  zoneId: ZoneId;
  at: Point;
  /** Куда смотрит. */
  facing: Point;
  /** Чем торгует. Покупает он всё. */
  shop?: readonly ItemId[];
  /** Точит снаряжение. */
  refines?: boolean;
  quests?: readonly QuestId[];
}

/**
 * Жители. Стоят на месте и неуязвимы, поэтому сервер их не симулирует: он лишь
 * проверяет, что игрок рядом. Имена, реплики и модели — на клиенте.
 */
export const NPCS = {
  elder: {
    zoneId: 'village',
    at: [-6, 15],
    facing: [0, 40],
    quests: ['strayDogs', 'boarTusks'],
  },
  apothecary: {
    zoneId: 'village',
    at: [30.4, 7.3],
    facing: [0, 0],
    shop: ['healthPotion', 'greaterPotion'],
  },
  grocer: {
    zoneId: 'village',
    at: [-30.3, 10.4],
    facing: [0, 0],
    shop: ['riceCake', 'healthPotion'],
  },
  furTrader: {
    zoneId: 'village',
    at: [-32.4, 2.1],
    facing: [0, 0],
    shop: ['riceCake', 'warriorArmor10'],
  },
  blacksmith: {
    zoneId: 'village',
    at: [-14, 58.5],
    facing: [0, 54],
    shop: ['crimsonSword10', 'demonSword20'],
    refines: true,
  },
  gateGuard: {
    zoneId: 'village',
    at: [5.6, 87],
    facing: [0, 100],
    quests: ['wolfPack', 'banditBadges'],
  },
  hunter: {
    zoneId: 'village',
    at: [66, -45],
    facing: [60, -30],
    quests: ['bearClaws', 'tigerHunt'],
  },
  fisherman: {
    zoneId: 'village',
    at: [-68.6, 148.4],
    facing: [-72, 158],
    shop: ['riceCake'],
    quests: ['firstCatch'],
  },
} as const satisfies Record<string, NpcDefinition>;

export type NpcId = keyof typeof NPCS;
export const NPC_IDS = Object.keys(NPCS) as NpcId[];

export const getNpc = (id: NpcId): NpcDefinition => NPCS[id];

/** С какого расстояния можно заговорить, метры. */
export const TALK_RADIUS = 5.5;

export const isNearNpc = (id: NpcId, zoneId: ZoneId, { x, z }: Vec3, slack = 0): boolean => {
  const npc = getNpc(id);
  return npc.zoneId === zoneId && Math.hypot(npc.at[0] - x, npc.at[1] - z) <= TALK_RADIUS + slack;
};

export const findQuestGiver = (questId: QuestId): NpcId | undefined =>
  NPC_IDS.find((id) => getNpc(id).quests?.includes(questId));
