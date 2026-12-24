import { ZONES } from '@game/shared';
import { Environment, Stars } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type DirectionalLight, type Mesh, type ShaderMaterial } from 'three';
import { worldTime } from '@/engine/world/clock';
import { updateCulling } from '@/engine/world/culling';
import { createSkyMaterial } from '@/engine/world/skyMaterial';
import { useGameStore, useSettingsStore } from '@/state';
import { Position, getLocalPlayer } from '../world';
import { nightAmount } from './daylight';

const SUN_DIRECTION = new Vector3(0.55, 0.72, 0.42).normalize();
const SUN_DISTANCE = 160;
/** Половина стороны квадрата с тенями вокруг игрока, метры. */
const SHADOW_REACH = 85;
const SHADOW_MAP = 2048;
/** Свет сдвигаем шагами: иначе края теней дрожат при ходьбе. */
const SHADOW_SNAP = 4;

const DAY = {
  horizon: '#b4cbdb',
  zenith: '#3a78b8',
  cloud: '#f7f8fa',
  sunColor: '#fff0cf',
  cloudiness: 0.5,
  fog: [170, 720],
  sun: { intensity: 3.1, color: '#ffeccb' },
  hemisphere: { intensity: 1.15, sky: '#bcd6f0', ground: '#6d6a4a' },
  environment: 0.35,
  night: 0,
} as const;
const NIGHT = {
  horizon: '#141f33',
  zenith: '#04070f',
  cloud: '#1f2b42',
  sunColor: '#8fa6d8',
  cloudiness: 0.42,
  fog: [70, 330],
  sun: { intensity: 1.5, color: '#9db6ea' },
  hemisphere: { intensity: 1.1, sky: '#5570a6', ground: '#1c2130' },
  environment: 0.1,
  night: 1.5,
} as const;

/** Зимой пасмурно и метёт: солнца не видно, даль тонет в снегу. */
const WINTER_DAY = {
  ...DAY,
  horizon: '#d3dde6',
  zenith: '#8fa3b5',
  cloud: '#e9eef3',
  sunColor: '#000000',
  cloudiness: 0.95,
  fog: [26, 270],
  sun: { intensity: 1.9, color: '#ffeccb' },
} as const;
const WINTER_NIGHT = {
  ...NIGHT,
  horizon: '#25324a',
  zenith: '#111a2b',
  cloud: '#33425e',
  sunColor: '#000000',
  cloudiness: 0.9,
  fog: [20, 190],
  sun: { intensity: 1.2, color: '#9db6ea' },
} as const;

type SkyLook = typeof DAY | typeof NIGHT | typeof WINTER_DAY | typeof WINTER_NIGHT;

/** Солнце идёт за игроком: тени нужны только вокруг него. */
const Sun = ({ intensity, color }: { intensity: number; color: string }) => {
  const lightRef = useRef<DirectionalLight>(null);
  const hasShadows = useSettingsStore((state) => state.hasShadows);

  useFrame(({ camera }) => {
    const light = lightRef.current;
    if (!light) return;
    const { x, y, z } = getLocalPlayer()?.get(Position) ?? camera.position;
    const snap = (value: number) => Math.round(value / SHADOW_SNAP) * SHADOW_SNAP;
    light.target.position.set(snap(x), snap(y), snap(z));
    light.position.copy(light.target.position).addScaledVector(SUN_DIRECTION, SUN_DISTANCE);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={intensity}
      color={color}
      castShadow={hasShadows}
      shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
      shadow-normalBias={0.12}
      shadow-bias={-0.0004}
    >
      <orthographicCamera
        attach="shadow-camera"
        args={[-SHADOW_REACH, SHADOW_REACH, SHADOW_REACH, -SHADOW_REACH, 20, 330]}
      />
    </directionalLight>
  );
};

const applySky = ({ uniforms }: ShaderMaterial, sky: SkyLook): void => {
  for (const name of ['horizon', 'zenith', 'cloud', 'sunColor'] as const)
    uniforms[name].value.set(sky[name]);
  uniforms.cloudiness.value = sky.cloudiness;
  uniforms.sunDirection.value.copy(SUN_DIRECTION);
};

export const Sky = () => {
  const isNight = useSettingsStore((state) => state.isNight);
  const isSnowy = useGameStore(({ zoneId }) => ZONES[zoneId].level.terrain?.isSnowy ?? false);
  const [day, night] = isSnowy ? [WINTER_DAY, WINTER_NIGHT] : [DAY, NIGHT];
  const sky = isNight ? night : day;
  const domeRef = useRef<Mesh>(null);
  const material = useMemo(() => createSkyMaterial(), []);

  useEffect(() => {
    applySky(material, sky);
    nightAmount.value = sky.night;
  }, [material, sky]);

  useFrame(({ camera }, delta) => {
    worldTime.value += delta;
    updateCulling(camera);
    domeRef.current?.position.copy(camera.position);
  });

  return (
    <>
      <fog attach="fog" args={[sky.horizon, ...sky.fog]} />
      <mesh ref={domeRef} material={material} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[500, 32, 16]} />
      </mesh>
      {isNight && !isSnowy && <Stars radius={180} depth={60} count={3500} factor={5} fade />}
      <Sun {...sky.sun} />
      <hemisphereLight
        intensity={sky.hemisphere.intensity}
        color={sky.hemisphere.sky}
        groundColor={sky.hemisphere.ground}
      />
      <Environment preset="city" environmentIntensity={sky.environment} />
    </>
  );
};
