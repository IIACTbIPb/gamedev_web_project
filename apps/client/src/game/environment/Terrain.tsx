import type { LevelMap, RegionDefinition, Terrain as TerrainData } from '@game/shared';
import { useTexture } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { CuboidCollider, HeightfieldCollider, RigidBody } from '@react-three/rapier';
import { useEffect, useMemo } from 'react';
import { DataTexture, LinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { GROUND_TEXTURES } from '@/content/world';
import { PhysicsGroups } from '@/engine/physicsGroups';
import { createGroundMaterial, type GroundTextures } from '@/engine/world/groundMaterial';
import { createTerrainGeometries } from '@/engine/world/terrainGeometry';
import { getArea, getCoverage } from './coverage';
import { nightAmount } from './daylight';
import { getGroundTint } from './groundStyle';

const ANISOTROPY = 8;
const DATA_TEXTURES: ReadonlySet<string> = new Set(['cobbleNormal', 'rockNormal']);

const prepareTextures = (textures: Record<string, Texture>): void => {
  for (const [name, texture] of Object.entries(textures)) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = ANISOTROPY;
    if (!DATA_TEXTURES.has(name)) texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
  }
};

/** Shift+клик по земле печатает в консоль готовую строку объекта для файла уровня в shared. */
const logPlacement = (event: ThreeEvent<MouseEvent>) => {
  if (!event.shiftKey) return;
  event.stopPropagation();
  const { x, z } = event.point;
  const yaw = (Math.random() * Math.PI * 2).toFixed(2);
  console.log(`{ model: 'oak', at: [${x.toFixed(1)}, ${z.toFixed(1)}], yaw: ${yaw} },`);
};

/** Высоты для физики: она хранит их по столбцам. */
const toHeightfield = ({ columns, rows, heights }: TerrainData): number[] => {
  const result: number[] = [];
  for (let column = 0; column <= columns; column++)
    for (let row = 0; row <= rows; row++) result.push(heights[row * (columns + 1) + column]);
  return result;
};

interface TerrainMeshProps {
  map: LevelMap;
  terrain: TerrainData;
  regions: readonly RegionDefinition[];
}

const TerrainMesh = ({ map, terrain, regions }: TerrainMeshProps) => {
  const textures = useTexture(GROUND_TEXTURES, prepareTextures) as unknown as GroundTextures;
  const geometries = useMemo(() => createTerrainGeometries(terrain), [terrain]);
  const tint = useMemo(() => {
    const { data, size } = getGroundTint(map, terrain, regions);
    const texture = new DataTexture(data, size, size);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, [map, terrain, regions]);
  const material = useMemo(
    () =>
      createGroundMaterial({
        textures,
        coverage: getCoverage(map)!,
        tint,
        area: getArea(terrain),
        waterLevel: terrain.waterLevel,
        night: nightAmount,
      }),
    [map, terrain, textures, tint],
  );
  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => tint.dispose(), [tint]);

  return geometries.map((geometry) => (
    <mesh
      key={geometry.uuid}
      geometry={geometry}
      material={material}
      receiveShadow
      onPointerDown={import.meta.env.DEV ? logPlacement : undefined}
    />
  ));
};

interface TerrainProps {
  map: LevelMap;
  regions: readonly RegionDefinition[];
}

export const Terrain = ({ map, regions }: TerrainProps) => {
  const { terrain, bounds } = map;
  const heightfield = useMemo(() => terrain && toHeightfield(terrain), [terrain]);
  const { origin, size } = terrain
    ? getArea(terrain)
    : {
        origin: bounds.min,
        size: [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1]] as const,
      };

  return (
    <>
      <RigidBody
        type="fixed"
        colliders={false}
        position={[origin[0] + size[0] / 2, 0, origin[1] + size[1] / 2]}
        collisionGroups={PhysicsGroups.ENVIRONMENT}
      >
        {terrain && heightfield ? (
          <HeightfieldCollider
            args={[terrain.rows, terrain.columns, heightfield, { x: size[0], y: 1, z: size[1] }]}
          />
        ) : (
          <CuboidCollider args={[size[0] / 2, 0.5, size[1] / 2]} position={[0, -0.5, 0]} />
        )}
      </RigidBody>
      {terrain && <TerrainMesh map={map} terrain={terrain} regions={regions} />}
    </>
  );
};
