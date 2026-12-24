import type { Terrain } from '@game/shared';
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { RepeatWrapping, type Texture } from 'three';
import { WATER_NORMAL } from '@/content/world';
import { createWaterGeometry } from '@/engine/world/terrainGeometry';
import { createWaterMaterial } from '@/engine/world/waterMaterial';

const repeat = (texture: Texture) => {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
};

export const Water = ({ terrain }: { terrain: Terrain }) => {
  const ripples = useTexture(WATER_NORMAL, repeat);
  const geometry = useMemo(() => createWaterGeometry(terrain, terrain.waterLevel), [terrain]);
  const material = useMemo(() => createWaterMaterial(ripples), [ripples]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  return geometry && <mesh geometry={geometry} material={material} />;
};
