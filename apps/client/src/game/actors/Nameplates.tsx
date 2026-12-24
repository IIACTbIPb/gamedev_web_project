import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import type { Entity } from 'koota';
import { useQuery, useTrait } from 'koota/react';
import { useRef, useState } from 'react';
import { Color, MeshBasicMaterial, PlaneGeometry, type Group, type Mesh } from 'three';
import { getActorView } from '@/content/registry';
import { getActorName } from '../actorName';
import { Health, Identity, IsLocal, Level, Position } from '../world';

const HEIGHT = 2.8;
const BAR_WIDTH = 1.5;
const LOW_HEALTH = 0.3;
const HEALTHY_COLOR = new Color(0x22ff22);
const WOUNDED_COLOR = new Color(0xff2222);

const barGeometry = new PlaneGeometry(BAR_WIDTH, 0.15);
const backgroundMaterial = new MeshBasicMaterial({ color: '#333333', depthTest: false });

const HealthBar = ({ entity }: { entity: Entity }) => {
  const fillRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);

  useFrame(() => {
    if (!entity.isAlive() || !fillRef.current || !materialRef.current) return;
    const { hp, maxHp } = entity.get(Health)!;
    const ratio = Math.max(0.001, hp / maxHp);
    fillRef.current.scale.x = ratio;
    fillRef.current.position.x = ((ratio - 1) * BAR_WIDTH) / 2;
    materialRef.current.color.copy(ratio < LOW_HEALTH ? WOUNDED_COLOR : HEALTHY_COLOR);
  });

  return (
    <group position={[0, 0.3, 0]}>
      <mesh
        position={[0, 0, -0.01]}
        geometry={barGeometry}
        material={backgroundMaterial}
        renderOrder={997}
      />
      <mesh ref={fillRef} geometry={barGeometry} renderOrder={998}>
        <meshBasicMaterial ref={materialRef} depthTest={false} />
      </mesh>
    </group>
  );
};

const Nameplate = ({ entity }: { entity: Entity }) => {
  const groupRef = useRef<Group>(null);
  const level = useTrait(entity, Level)?.value;
  const [{ name, color, height, isLocal }] = useState(() => {
    const { kind, archetypeId } = entity.get(Identity)!;
    const isLocal = entity.has(IsLocal);
    const { scale = 1, height = HEIGHT } = getActorView(archetypeId).model;
    const playerColor = isLocal ? '#ffff00' : '#ffffff';
    return {
      name: getActorName(entity),
      color: kind === 'creature' ? '#ff8866' : playerColor,
      height: height * scale,
      isLocal,
    };
  });

  useFrame(({ camera }) => {
    const group = groupRef.current;
    if (!group || !entity.isAlive()) return;
    group.visible = entity.get(Health)!.hp > 0;
    group.position.copy(entity.get(Position)!);
    group.position.y += height;
    group.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={groupRef}>
      <Text
        position={[0, isLocal ? 0.3 : 0.5, 0]}
        fontSize={0.3}
        color={color}
        fontWeight="bold"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.03}
        outlineColor="#000000"
        material-depthTest={false}
        renderOrder={998}
      >
        {`${name} [${level}]`}
      </Text>
      {!isLocal && <HealthBar entity={entity} />}
    </group>
  );
};

export const Nameplates = () =>
  useQuery(Identity).map((entity) => <Nameplate key={entity} entity={entity} />);
