import type { LevelMap, LevelObject, ObjectModel, Obstacle } from '@game/shared';
import { useAnimations, useGLTF } from '@react-three/drei';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { useEffect, useMemo } from 'react';
import { Mesh } from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { OBJECT_VIEWS, type ObjectView } from '@/content/world';
import { PhysicsGroups } from '@/engine/physicsGroups';
import { findModel } from './findModel';
import { Instances } from './Instances';

const AnimatedObject = ({ object, view }: { object: LevelObject; view: ObjectView }) => {
  const { scene, animations } = useGLTF(view.url);
  const model = useMemo(() => {
    const copy = cloneSkinned(findModel(scene, view));
    copy.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return copy;
  }, [scene, view]);
  const { actions, names } = useAnimations(animations, model);

  useEffect(() => {
    const action = names[0] ? actions[names[0]] : null;
    action?.reset().play();
    return () => {
      action?.stop();
    };
  }, [actions, names]);

  const { position, yaw, scale } = object;
  return (
    <group position={[position.x, position.y, position.z]} rotation={[0, yaw, 0]} scale={scale}>
      <primitive object={model} />
    </group>
  );
};

/** Одно неподвижное тело на все коробки: физика не перебирает сотни отдельных тел. */
const Colliders = ({ obstacles, groups }: { obstacles: readonly Obstacle[]; groups: number }) => (
  <RigidBody type="fixed" colliders={false} collisionGroups={groups}>
    {obstacles.map(({ center, halfExtents, yaw }, index) => (
      <CuboidCollider
        key={index}
        args={[halfExtents.x, halfExtents.y, halfExtents.z]}
        position={[center.x, center.y, center.z]}
        rotation={[0, yaw, 0]}
      />
    ))}
  </RigidBody>
);

export const LevelObjects = ({ map }: { map: LevelMap }) => {
  const { batches, animated, walls, decorations } = useMemo(() => {
    const byModel = new Map<ObjectModel, LevelObject[]>();
    for (const object of map.objects)
      byModel.set(object.model, [...(byModel.get(object.model) ?? []), object]);
    return {
      batches: [...byModel].filter(([model]) => !OBJECT_VIEWS[model].animated),
      animated: map.objects.filter(({ model }) => OBJECT_VIEWS[model].animated),
      walls: map.obstacles.filter(({ model }) => OBJECT_VIEWS[model].blocksCamera),
      decorations: map.obstacles.filter(({ model }) => !OBJECT_VIEWS[model].blocksCamera),
    };
  }, [map]);

  return (
    <>
      {batches.map(([model, objects]) => (
        <Instances key={model} view={OBJECT_VIEWS[model]} transforms={objects} />
      ))}
      {animated.map((object, index) => (
        <AnimatedObject key={index} object={object} view={OBJECT_VIEWS[object.model]} />
      ))}
      <Colliders obstacles={walls} groups={PhysicsGroups.ENVIRONMENT} />
      <Colliders obstacles={decorations} groups={PhysicsGroups.DECORATION} />
    </>
  );
};

new Set(Object.values(OBJECT_VIEWS).map(({ url }) => url)).forEach((url) => useGLTF.preload(url));
