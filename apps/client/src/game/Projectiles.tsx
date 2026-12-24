import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { PROJECTILE_GRAVITY } from '@game/shared';
import { gameNow } from './time';
import { Projectile, world } from './world';

const CAPACITY = 64;
const FORWARD = new Vector3(0, 0, 1);
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

const position = new Vector3();
const direction = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3(1, 1, 1);
const matrix = new Matrix4();

/** Все стрелы — один инстансированный меш: выстрел не создаёт ни мешей, ни материалов. */
export const Projectiles = () => {
  const meshRef = useRef<InstancedMesh>(null);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    let index = 0;
    const now = gameNow();
    for (const entity of world.query(Projectile)) {
      if (index >= CAPACITY) break;
      const projectile = entity.get(Projectile)!;
      if (!projectile.stuck) {
        const { x, y, z } = projectile.velocity;
        direction.set(x, y - PROJECTILE_GRAVITY * (now - projectile.bornAt), z).normalize();
        projectile.heading.copy(direction);
      }
      position.copy(projectile.position);
      rotation.setFromUnitVectors(FORWARD, projectile.heading);
      mesh.setMatrixAt(index++, matrix.compose(position, rotation, scale));
    }
    for (; index < CAPACITY; index++) mesh.setMatrixAt(index, HIDDEN);
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CAPACITY]} frustumCulled={false}>
      <boxGeometry args={[0.08, 0.08, 1.2]} />
      <meshStandardMaterial
        color="#ffdd00"
        emissive="#ffaa00"
        emissiveIntensity={2}
        toneMapped={false}
      />
    </instancedMesh>
  );
};
