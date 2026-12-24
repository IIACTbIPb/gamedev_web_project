import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Stats } from '@react-three/drei';
import { GameAudio } from './GameAudio';
import { ActorWarmup } from './actors/ActorWarmup';
import { Level, Sky } from './environment';
import { Actors } from './actors/Actors';
import { Nameplates } from './actors/Nameplates';
import { FishingLine } from './FishingLine';
import { Npcs } from './npcs/Npcs';
import { Projectiles } from './Projectiles';
import { vfx } from './vfx';
import styles from './GameCanvas.module.css';
import { GameLoop } from './GameLoop';

/** `?colliders` в адресе показывает коробки столкновений поверх моделей. */
const SHOW_COLLIDERS =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('colliders');

export const GameCanvas = () => (
  <Canvas shadows="percentage" camera={{ position: [0, 14, 78], far: 900 }} dpr={[1, 2]}>
    {import.meta.env.DEV && <Stats className={styles.stats} />}
    <Sky />
    <Physics debug={SHOW_COLLIDERS}>
      <Level />
      <Actors />
      <GameLoop />
    </Physics>
    <Npcs />
    <FishingLine />
    <Projectiles />
    <Nameplates />
    <primitive object={vfx.root} />
    <GameAudio />
    <ActorWarmup />
  </Canvas>
);
