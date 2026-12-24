import type { LevelMap, Terrain } from '@game/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useState } from 'react';
import { setSnowField } from '@/engine/world/snow';
import { createSnowfall } from '@/engine/world/snowfall';
import { footprints } from '../footprints';
import { nightAmount } from './daylight';
import { getSnowField } from './snowField';

const NIGHT_DIM = 0.45;

/** Снежный покров, снегопад и следы зимней карты. */
export const Snow = ({ map, terrain }: { map: LevelMap; terrain: Terrain }) => {
  const [snowfall] = useState(createSnowfall);
  useLayoutEffect(() => {
    const field = getSnowField(map, terrain);
    return field ? setSnowField(field) : undefined;
  }, [map, terrain]);
  useEffect(() => () => footprints.clear(), [map]);

  useFrame(({ camera, gl }) =>
    snowfall.update(
      gl.domElement.height,
      camera.position,
      1 - Math.min(1, nightAmount.value) * NIGHT_DIM,
    ),
  );

  return (
    <>
      <primitive object={snowfall.points} />
      <primitive object={footprints.mesh} />
    </>
  );
};
