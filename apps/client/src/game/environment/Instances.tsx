import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type InstancedMesh,
  type Material,
} from 'three';
import { SWAYING_MATERIALS, type ObjectView } from '@/content/world';
import { cullByDistance } from '@/engine/world/culling';
import { addSnow } from '@/engine/world/snow';
import { addWind } from '@/engine/world/wind';
import { findModel } from './findModel';

export interface Transform {
  position: { x: number; y: number; z: number };
  yaw: number;
  scale: number;
  /** Множители цвета модели. */
  color?: readonly [red: number, green: number, blue: number];
}

const UP = new Vector3(0, 1, 0);
const tint = new Color();

interface PartProps {
  part: Mesh;
  transforms: readonly Transform[];
  castShadow: boolean;
  visibleFor?: number;
}

const InstancedPart = ({ part, transforms, castShadow, visibleFor }: PartProps) => {
  const ref = useRef<InstancedMesh>(null);
  const material = part.material as Material;

  useEffect(() => {
    if (SWAYING_MATERIALS.has(material.name)) addWind(material);
    addSnow(material);
  }, [material]);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    const matrix = new Matrix4();
    const isColored = transforms.some(({ color }) => color);
    transforms.forEach(({ position, yaw, scale, color = [1, 1, 1] }, index) => {
      matrix.compose(
        new Vector3(position.x, position.y, position.z),
        new Quaternion().setFromAxisAngle(UP, yaw),
        new Vector3(scale, scale, scale),
      );
      mesh.setMatrixAt(index, matrix.multiply(part.matrixWorld));
      if (isColored) mesh.setColorAt(index, tint.setRGB(...color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (!visibleFor) return;
    const { center, radius } = mesh.boundingSphere!;
    return cullByDistance({ object: mesh, x: center.x, z: center.z, radius, visibleFor });
  }, [part, transforms, visibleFor]);

  return (
    <instancedMesh
      ref={ref}
      args={[part.geometry, material, transforms.length]}
      castShadow={castShadow}
      receiveShadow
      dispose={null}
    />
  );
};

interface InstancesProps {
  view: ObjectView;
  transforms: readonly Transform[];
  castShadow?: boolean;
}

const CELL = { min: 60, max: 150 };

/** Делит копии на квадраты: каждый прячется отдельно, когда он за спиной или далеко. */
const splitIntoCells = (transforms: readonly Transform[], visibleFor = Infinity): Transform[][] => {
  const size = Math.min(CELL.max, Math.max(CELL.min, visibleFor / 2));
  const cells = new Map<string, Transform[]>();
  for (const transform of transforms) {
    const { x, z } = transform.position;
    const key = `${Math.floor(x / size)}:${Math.floor(z / size)}`;
    const cell = cells.get(key);
    if (cell) cell.push(transform);
    else cells.set(key, [transform]);
  }
  return [...cells.values()];
};

/** Много копий одной модели: в каждом квадрате один вызов отрисовки на материал. */
export const Instances = ({ view, transforms, castShadow = true }: InstancesProps) => {
  const { scene } = useGLTF(view.url);
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const meshes: Mesh[] = [];
    findModel(scene, view).traverse((child) => {
      if (child instanceof Mesh) meshes.push(child);
    });
    return meshes;
  }, [scene, view]);

  const cells = useMemo(
    () => splitIntoCells(transforms, view.visibleFor),
    [transforms, view.visibleFor],
  );

  return parts.flatMap((part) =>
    cells.map((cell, index) => (
      <InstancedPart
        key={`${part.uuid}:${index}`}
        part={part}
        transforms={cell}
        castShadow={castShadow}
        visibleFor={view.visibleFor}
      />
    )),
  );
};
