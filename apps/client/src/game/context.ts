import type { RapierContext } from '@react-three/rapier';
import type { PerspectiveCamera } from 'three';
import type { PlayerInput } from './PlayerInput';

/** Всё, что нужно системам в кадре. */
export interface FrameContext {
  /** Секунды с прошлого кадра. */
  delta: number;
  /** Игровое время, секунды. */
  now: number;
  camera: PerspectiveCamera;
  input: PlayerInput;
  physics: Pick<RapierContext, 'rapier' | 'world'>;
}

export type System = (context: FrameContext) => void;
