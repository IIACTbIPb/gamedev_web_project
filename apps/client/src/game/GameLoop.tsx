import { useFrame, useThree } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { useEffect, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import type { System } from './context';
import { PlayerInput } from './PlayerInput';
import { bladeFlamesSystem } from './systems/bladeFlames';
import { bladeTrailsSystem } from './systems/bladeTrails';
import { cameraSystem } from './systems/camera';
import { effectsSystem } from './systems/effects';
import { footprintsSystem } from './systems/footprints';
import { hotkeysSystem } from './systems/hotkeys';
import { interactionSystem } from './systems/interaction';
import { localPlayerSystem } from './systems/localPlayer';
import { networkSyncSystem } from './systems/networkSync';
import { projectilesSystem } from './systems/projectiles';
import { remoteActorsSystem } from './systems/remoteActors';
import { gameNow } from './time';

/** Порядок систем в кадре. Новая механика — новая функция в этом списке. */
const SYSTEMS: readonly System[] = [
  hotkeysSystem,
  interactionSystem,
  localPlayerSystem,
  remoteActorsSystem,
  footprintsSystem,
  projectilesSystem,
  cameraSystem,
  effectsSystem,
  bladeFlamesSystem,
  bladeTrailsSystem,
  networkSyncSystem,
];

/** После сворачивания вкладки кадр «длится» минуты — не даём системам этого увидеть. */
const MAX_DELTA = 0.1;

export const GameLoop = () => {
  const canvas = useThree(({ gl }) => gl.domElement);
  const { rapier, world } = useRapier();
  const [input] = useState(() => new PlayerInput());

  useEffect(() => input.attach(canvas), [input, canvas]);

  useFrame(({ camera }, delta) => {
    const context = {
      delta: Math.min(delta, MAX_DELTA),
      now: gameNow(),
      camera: camera as PerspectiveCamera,
      input,
      physics: { rapier, world },
    };
    for (const system of SYSTEMS) system(context);
    input.endFrame();
  });

  return null;
};
