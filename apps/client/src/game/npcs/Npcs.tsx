import { NPC_IDS, ZONES, getLevelMap, getNpc, type NpcId } from '@game/shared';
import { Billboard, Text, useAnimations, useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { NPC_VIEWS } from '@/content/npcs';
import { cullByDistance } from '@/engine/world/culling';
import { useGameStore } from '@/state';
import { getQuestMarker } from './questMarker';

const VISIBLE_FOR = 120;
const NAME_HEIGHT = 3.5;

const Npc = ({ id }: { id: NpcId }) => {
  const { name, role, url } = NPC_VIEWS[id];
  const { zoneId, at, facing } = getNpc(id);
  const { scene, animations } = useGLTF(url);
  const model = useMemo(() => {
    const copy = cloneSkinned(scene);
    copy.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return copy;
  }, [scene]);
  const { actions } = useAnimations(animations, model);
  const groupRef = useRef<Group>(null);
  const quests = useGameStore((state) => state.quests);
  const inventory = useGameStore((state) => state.inventory);
  const marker = getQuestMarker(id, quests, inventory);

  useEffect(() => {
    const action = actions.Idle;
    action?.reset().play();
    return () => {
      action?.stop();
    };
  }, [actions]);
  useEffect(
    () =>
      cullByDistance({
        object: groupRef.current!,
        x: at[0],
        z: at[1],
        radius: 2,
        visibleFor: VISIBLE_FOR,
      }),
    [at],
  );

  const { y } = getLevelMap(ZONES[zoneId].level).onGround(at);
  return (
    <group ref={groupRef} position={[at[0], y, at[1]]}>
      <primitive object={model} rotation-y={Math.atan2(facing[0] - at[0], facing[1] - at[1])} />
      <Billboard position={[0, NAME_HEIGHT, 0]}>
        <Text
          fontSize={0.3}
          color="#8fe39a"
          fontWeight="bold"
          anchorY="bottom"
          outlineWidth={0.03}
          outlineColor="#000000"
        >
          {name}
        </Text>
        <Text fontSize={0.2} color="#d8d2bc" anchorY="top" outlineWidth={0.02} outlineColor="#000">
          {role}
        </Text>
        {marker && (
          <Text
            position={[0, 0.45, 0]}
            fontSize={1}
            color={marker.color}
            fontWeight="bold"
            anchorY="bottom"
            outlineWidth={0.06}
            outlineColor="#000000"
          >
            {marker.symbol}
          </Text>
        )}
      </Billboard>
    </group>
  );
};

/** Жители текущей зоны. Сервер их не присылает: они часть карты. */
export const Npcs = () => {
  const zoneId = useGameStore((state) => state.zoneId);
  return NPC_IDS.filter((id) => getNpc(id).zoneId === zoneId).map((id) => <Npc key={id} id={id} />);
};

Object.values(NPC_VIEWS).forEach(({ url }) => useGLTF.preload(url));
