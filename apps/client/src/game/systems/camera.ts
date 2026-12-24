import { MathUtils, Vector3 } from 'three';
import { PhysicsGroups } from '@/engine/physicsGroups';
import { useSettingsStore } from '@/state';
import { dampFactor } from '@/engine/math';
import type { System } from '../context';
import { Body, Motion, Position, getLocalPlayer } from '../world';

const ZOOM = { min: 1.5, max: 20, initial: 10, step: 0.1 };
const FOLLOW_SPEED = 12;
const AIM_BLEND_SPEED = 8;
const NORMAL = { fov: 60, height: 1.2, shoulder: 0 };
const AIMING = { fov: 40, height: 2, shoulder: 1.1, distance: 3 };
/** Угол от вертикали: 0 — строго сверху. */
const NORMAL_POLAR = { min: 0.05, max: Math.PI / 2 + 0.1 };
const AIMING_POLAR = { min: 0.1, max: Math.PI - 0.1 };
const WALL_MARGIN = 0.2;
const MIN_WALL_DISTANCE = 0.5;

const rig = { yaw: 0, polar: 1.2, zoom: ZOOM.initial, aimBlend: 0, isFollowing: false };
/** Куда смотрит камера, в тех же углах, что поворот персонажа. */
export const getViewYaw = (): number => rig.yaw + Math.PI;

const followed = new Vector3();
const target = new Vector3();
const pivot = new Vector3();
const backward = new Vector3();

/** Камера от третьего лица: вращение, зум, прицеливание и защита от стен. */
export const cameraSystem: System = ({ delta, camera, input, physics }) => {
  const look = input.consumeLook();
  const entity = getLocalPlayer();
  const body = entity?.get(Body);
  if (!entity || !body) {
    rig.isFollowing = false;
    return;
  }

  const { aiming } = entity.get(Motion)!;
  const { sensitivity, aimSensitivity } = useSettingsStore.getState();
  const rotation = 2 * Math.PI * (aiming ? aimSensitivity : sensitivity);
  const polarLimits = aiming ? AIMING_POLAR : NORMAL_POLAR;
  rig.yaw -= look.x * rotation;
  rig.polar = MathUtils.clamp(rig.polar - look.y * rotation, polarLimits.min, polarLimits.max);
  rig.zoom = MathUtils.clamp(rig.zoom * (1 + ZOOM.step) ** look.wheel, ZOOM.min, ZOOM.max);
  rig.aimBlend += ((aiming ? 1 : 0) - rig.aimBlend) * dampFactor(AIM_BLEND_SPEED, delta);

  // Точка слежения: сразу встаём на игрока при входе, дальше догоняем плавно.
  target.copy(entity.get(Position)!);
  if (rig.isFollowing) followed.lerp(target, dampFactor(FOLLOW_SPEED, delta));
  else followed.copy(target);
  rig.isFollowing = true;

  backward.setFromSphericalCoords(1, rig.polar, rig.yaw);
  const shoulder = MathUtils.lerp(NORMAL.shoulder, AIMING.shoulder, rig.aimBlend);
  pivot.set(
    followed.x + Math.cos(rig.yaw) * shoulder,
    followed.y + MathUtils.lerp(NORMAL.height, AIMING.height, rig.aimBlend),
    followed.z - Math.sin(rig.yaw) * shoulder,
  );

  // Стена между персонажем и камерой — придвигаемся ближе.
  let distance = MathUtils.lerp(rig.zoom, AIMING.distance, rig.aimBlend);
  const hit = physics.world.castRay(
    new physics.rapier.Ray(pivot, backward),
    distance,
    true,
    undefined,
    PhysicsGroups.CAMERA_RAY,
    undefined,
    body,
  );
  if (hit) distance = Math.max(MIN_WALL_DISTANCE, hit.timeOfImpact - WALL_MARGIN);

  camera.position.copy(pivot).addScaledVector(backward, distance);
  camera.lookAt(pivot);

  const fov = MathUtils.lerp(NORMAL.fov, AIMING.fov, rig.aimBlend);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
};
