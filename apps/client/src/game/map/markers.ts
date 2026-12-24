import {
  NPC_IDS,
  ZONES,
  getNpc,
  type InventorySlots,
  type QuestLog,
  type ZoneId,
} from '@game/shared';
import { NPC_VIEWS } from '@/content/npcs';
import { ZONE_NAMES } from '@/content/zones';
import { getActorName } from '../actorName';
import { getQuestMarker, type QuestMarker } from '../npcs/questMarker';
import { Health, Identity, IsLocal, Motion, Position, getLocalPlayer, world } from '../world';

export type MapMarkerKind = 'creature' | 'player' | 'npc' | 'portal' | 'fishing';

export interface MapMarker {
  kind: MapMarkerKind;
  x: number;
  z: number;
  name?: string;
  /** Знак задания вместо обычной отметки. */
  quest?: QuestMarker | null;
}

/** То, что стоит на месте: жители, переходы, места для рыбалки. */
export const getPlaceMarkers = (
  zoneId: ZoneId,
  quests: QuestLog,
  inventory: InventorySlots,
): MapMarker[] => {
  const { portals, fishingSpots } = ZONES[zoneId];
  return [
    ...fishingSpots.map(({ at: [x, z] }): MapMarker => ({ kind: 'fishing', x, z })),
    ...portals.map(
      ({ at: [x, z], to }): MapMarker => ({ kind: 'portal', x, z, name: ZONE_NAMES[to.zoneId] }),
    ),
    ...NPC_IDS.filter((id) => getNpc(id).zoneId === zoneId).map((id): MapMarker => {
      const [x, z] = getNpc(id).at;
      const { name } = NPC_VIEWS[id];
      return { kind: 'npc', x, z, name, quest: getQuestMarker(id, quests, inventory) };
    }),
  ];
};

/** Живые мобы и чужие игроки. Клиент знает только о тех, кто ближе `VIEW_RADIUS`. */
export const getActorMarkers = (): MapMarker[] => {
  const markers: MapMarker[] = [];
  for (const entity of world.query(Identity, Position, Health)) {
    if (entity.has(IsLocal) || entity.get(Health)!.hp <= 0) continue;
    const { x, z } = entity.get(Position)!;
    const { kind } = entity.get(Identity)!;
    markers.push(kind === 'player' ? { kind, x, z, name: getActorName(entity) } : { kind, x, z });
  }
  // Люди поверх мобов: в свалке их важнее не потерять.
  return markers.sort((a, b) => Number(a.kind === 'player') - Number(b.kind === 'player'));
};

/** Где стоит и куда повёрнут свой персонаж. */
export const getSelf = (): { x: number; z: number; yaw: number } | null => {
  const entity = getLocalPlayer();
  if (!entity) return null;
  const { x, z } = entity.get(Position)!;
  return { x, z, yaw: entity.get(Motion)!.yaw };
};
