import {
  NPC_IDS,
  ZONES,
  findFishingSpot,
  findRegion,
  getNpc,
  isNearNpc,
  type NpcId,
  type Vec3,
} from '@game/shared';
import { useGameStore, type Interaction } from '@/state';
import type { System } from '../context';
import { session } from '../network/session';
import { Health, Motion, Position, getLocalPlayer } from '../world';

const findNpc = (position: Vec3): NpcId | undefined => {
  const { zoneId } = useGameStore.getState();
  const distance = (id: NpcId) => {
    const [x, z] = getNpc(id).at;
    return Math.hypot(x - position.x, z - position.z);
  };
  return NPC_IDS.filter((id) => isNearNpc(id, zoneId, position)).sort(
    (a, b) => distance(a) - distance(b),
  )[0];
};

const findInteraction = (position: Vec3): Interaction | null => {
  const { zoneId, fishing } = useGameStore.getState();
  // С закинутой удочкой не отвлекаемся на разговоры.
  const npcId = fishing ? undefined : findNpc(position);
  if (npcId) return { type: 'npc', npcId };
  return findFishingSpot(zoneId, position) ? { type: 'fish' } : null;
};

/** Где стоит игрок и с чем рядом: местность, житель, место для рыбалки. */
export const interactionSystem: System = ({ input }) => {
  const entity = getLocalPlayer();
  if (!entity) return;
  const store = useGameStore.getState();
  const position = entity.get(Position)!;
  const isAlive = entity.get(Health)!.hp > 0;

  const { regions } = ZONES[store.zoneId];
  store.setRegion(findRegion(regions, position.x, position.z) ?? null);
  const interaction = isAlive ? findInteraction(position) : null;
  store.setInteraction(interaction);
  if (store.dialogNpc && !isNearNpc(store.dialogNpc, store.zoneId, position, 1))
    store.closeDialog();

  if (!interaction || !input.wasPressed('interact')) return;
  if (interaction.type === 'npc') {
    if (store.dialogNpc) store.closeDialog();
    else store.openDialog(interaction.npcId);
    return;
  }
  const spot = findFishingSpot(store.zoneId, position);
  if (spot && !store.fishing)
    entity.get(Motion)!.yaw = Math.atan2(spot.water[0] - position.x, spot.water[1] - position.z);
  session.fish();
};
