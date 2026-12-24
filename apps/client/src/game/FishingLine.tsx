import { findFishingSpot } from '@game/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Line,
  LineBasicMaterial,
  Vector3,
  type Group,
} from 'three';
import { worldTime } from '@/engine/world/clock';
import { useGameStore } from '@/state';
import { getCurrentMap } from './levelMap';
import { Motion, Position, getLocalPlayer } from './world';

const CAST_DISTANCE = 7;
const LINE_POINTS = 9;
/** Конец удилища относительно рыбака: вперёд, вверх, вбок. */
const ROD = { grip: new Vector3(-0.55, 1.35, 0.35), tip: new Vector3(-0.4, 3.7, 2.6) };

const UP = new Vector3(0, 1, 0);
const tip = new Vector3();
const float = new Vector3();
const point = new Vector3();

/** Удилище, леска и поплавок своего героя, пока он рыбачит. */
export const FishingLine = () => {
  const fishing = useGameStore((state) => state.fishing);
  const groupRef = useRef<Group>(null);
  const rodRef = useRef<Group>(null);
  const lineRef = useRef<Line>(null);
  const floatRef = useRef<Group>(null);
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
    const object = new Line(geometry, new LineBasicMaterial({ color: '#e8e4d8' }));
    object.frustumCulled = false;
    return object;
  }, []);

  useFrame(() => {
    const entity = getLocalPlayer();
    const group = groupRef.current;
    if (!group) return;
    group.visible = Boolean(fishing && entity);
    if (!fishing || !entity) return;

    const position = entity.get(Position)!;
    const spot = findFishingSpot(useGameStore.getState().zoneId, position);
    const { yaw } = entity.get(Motion)!;
    const rod = rodRef.current!;
    rod.position.copy(ROD.grip).applyAxisAngle(UP, yaw).add(position);
    tip.copy(ROD.tip).applyAxisAngle(UP, yaw).add(position);
    rod.lookAt(tip);
    rod.scale.z = rod.position.distanceTo(tip);

    const time = worldTime.value;
    const [waterX, waterZ] = spot?.water ?? [position.x, position.z];
    float.set(waterX - position.x, 0, waterZ - position.z).setLength(CAST_DISTANCE);
    float.add(position);
    const isBite = fishing === 'bite';
    float.y =
      (getCurrentMap().terrain?.waterLevel ?? 0) +
      (isBite ? -0.28 + Math.sin(time * 26) * 0.14 : Math.sin(time * 2.2) * 0.05);
    floatRef.current!.position.copy(float);

    const vertices = lineRef.current!.geometry.attributes.position;
    for (let i = 0; i < LINE_POINTS; i++) {
      const t = i / (LINE_POINTS - 1);
      point.lerpVectors(tip, float, t);
      point.y -= Math.sin(t * Math.PI) * (isBite ? 0.1 : 0.7);
      vertices.setXYZ(i, point.x, point.y, point.z);
    }
    vertices.needsUpdate = true;
  });

  return (
    <group ref={groupRef} visible={false}>
      <group ref={rodRef}>
        <mesh position={[0, 0, 0.5]} castShadow>
          <boxGeometry args={[0.05, 0.05, 1]} />
          <meshStandardMaterial color="#a88445" />
        </mesh>
      </group>
      <group ref={floatRef}>
        <mesh position={[0, 0.12, 0]}>
          <sphereGeometry args={[0.14, 12, 8]} />
          <meshStandardMaterial color="#d8322a" />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.13, 12, 8]} />
          <meshStandardMaterial color="#f4efe0" />
        </mesh>
      </group>
      <primitive ref={lineRef} object={line} />
    </group>
  );
};
