import {
  SKILL_SLOTS,
  getAbility,
  getStats,
  resolveAbility,
  yawToForward,
  type AbilityDefinition,
  type AbilitySlot,
  type LevelMap,
  type Vec3,
} from '@game/shared';
import type { RapierRigidBody } from '@react-three/rapier';
import type { Entity } from 'koota';
import { Vector3, type PerspectiveCamera } from 'three';
import { audio } from '@/engine/audio/AudioEngine';
import { getActorView } from '@/content/registry';
import { useGameStore, useSettingsStore } from '@/state';
import { dampFactor, lerpAngle } from '@/engine/math';
import { castLocalAbility } from '../castLocalAbility';
import { advanceCombo, getComboStep } from '../combo';
import type { FrameContext, System } from '../context';
import { getCurrentMap } from '../levelMap';
import {
  Avatar,
  Body,
  Health,
  Identity,
  Level,
  Motion,
  Outfit,
  Position,
  getActiveStatuses,
  getLocalPlayer,
  isBusy,
} from '../world';

const TURN_SPEED = 15;
const AIM_TURN_SPEED = 20;
/** Насколько быстро можно поменять направление в воздухе. */
const AIR_CONTROL = 3;
/** Опора не дальше этого от ступней: на склоне капсула касается земли боком. */
const GROUND_REACH = 0.4;
const RAY_START = 0.6;
/** После взлёта столько секунд опору не ищем: ступни ещё рядом с землёй. */
const TAKEOFF_TIME = 0.25;
/** Насколько впереди проверяем воду и обрывы, метры: чуть больше радиуса капсулы. */
const LOOK_AHEAD = 0.7;
/** На столько метров вперёд меряем уклон под ногами. */
const SLOPE_PROBE = 0.3;
const AIM_DISTANCE = 25;
const AIM_HEIGHT = 1.5;

const cameraForward = new Vector3();
const cameraRight = new Vector3();
const moveDirection = new Vector3();
const aimDirection = new Vector3();

let airborneUntil = 0;
/** Атаку нажали, пока герой ещё занят прошлым взмахом: ударим сразу после него. */
let isAttackQueued = false;
/** Продвижение вперёд во время удара. */
let lunge = { yaw: 0, speed: 0, until: 0 };

const findGround = (
  { rapier, world: physicsWorld }: FrameContext['physics'],
  body: RapierRigidBody,
) => {
  const { x, y, z } = body.translation();
  const ray = new rapier.Ray({ x, y: y + RAY_START, z }, { x: 0, y: -1, z: 0 });
  return physicsWorld.castRay(
    ray,
    RAY_START + GROUND_REACH,
    true,
    undefined,
    undefined,
    undefined,
    body,
  );
};

/** Не пускает в глубокую воду и на обрыв: гасит скорость туда и скользит вдоль края. */
const keepOnLand = (map: LevelMap, x: number, z: number, velocity: { x: number; z: number }) => {
  const speed = Math.hypot(velocity.x, velocity.z);
  if (speed < 0.01 || !map.canStand(x, z)) return velocity;
  const canGo = (vx: number, vz: number) =>
    map.canStand(x + (vx / speed) * LOOK_AHEAD, z + (vz / speed) * LOOK_AHEAD);
  if (canGo(velocity.x, velocity.z)) return velocity;
  // Ищем ближайшее по направлению место, куда шагнуть можно.
  for (const angle of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const vx = velocity.x * cos - velocity.z * sin;
    const vz = velocity.x * sin + velocity.z * cos;
    if (canGo(vx, vz)) return { x: vx * cos, z: vz * cos };
  }
  return { x: 0, z: 0 };
};

const readMoveDirection = (
  camera: PerspectiveCamera,
  isDown: (action: 'forward' | 'backward' | 'left' | 'right') => boolean,
): Vector3 => {
  camera.getWorldDirection(cameraForward).setY(0).normalize();
  cameraRight.crossVectors(cameraForward, camera.up).normalize();
  moveDirection.set(0, 0, 0);
  if (isDown('forward')) moveDirection.add(cameraForward);
  if (isDown('backward')) moveDirection.sub(cameraForward);
  if (isDown('right')) moveDirection.add(cameraRight);
  if (isDown('left')) moveDirection.sub(cameraRight);
  return moveDirection.normalize();
};

/** Направление из груди персонажа в точку под прицелом. */
const readAimDirection = (camera: PerspectiveCamera, feet: { x: number; y: number; z: number }) => {
  camera.getWorldDirection(aimDirection).multiplyScalar(AIM_DISTANCE).add(camera.position);
  aimDirection.x -= feet.x;
  aimDirection.y -= feet.y + AIM_HEIGHT;
  aimDirection.z -= feet.z;
  return aimDirection.normalize();
};

/** Вертикальная скорость вдоль земли: иначе под гору герой подпрыгивает, а в гору буксует. */
const followSlope = (
  map: LevelMap,
  { x, y, z }: Vec3,
  velocity: { x: number; z: number },
  fallback: number,
): number => {
  const speed = Math.hypot(velocity.x, velocity.z);
  const ground = map.getGroundHeight(x, z, y);
  // Стоим на ящике или бочке, а не на земле — оставляем физике.
  if (speed < 0.1 || Math.abs(y - ground) > GROUND_REACH) return Math.min(fallback, 0);
  const ahead = map.getGroundHeight(
    x + (velocity.x / speed) * SLOPE_PROBE,
    z + (velocity.z / speed) * SLOPE_PROBE,
    y,
  );
  return ((ahead - ground) / SLOPE_PROBE) * speed;
};

/** Навык есть у класса, доступен с тем, что в руке, и перезарядился. */
const isReady = (entity: Entity, slot: AbilitySlot, now: number): boolean =>
  resolveAbility(entity.get(Identity)!.archetypeId!, slot, entity.get(Outfit)!.equipment) !==
    undefined && (useGameStore.getState().cooldowns[slot]?.endsAt ?? 0) <= now;

/** Во время удара герой едет туда, куда бьёт. */
const startLunge = (yaw: number, { travel = 0, castTime }: AbilityDefinition, now: number) => {
  lunge = { yaw, speed: castTime > 0 ? travel / castTime : 0, until: now + castTime };
};

/** Удар в ближнем бою: с оружием — очередной взмах связки, без него — удар класса. */
const strike = (entity: Entity, yaw: number, now: number): void => {
  const isArmed = entity.get(Outfit)!.equipment.weapon !== undefined;
  const step = isArmed ? getComboStep(now) : undefined;
  const ability = castLocalAbility('primary', yaw, yawToForward(yaw), step);
  if (!ability) return;
  if (step !== undefined) advanceCombo(step, now, ability.castTime);
  startLunge(yaw, ability, now);
};

/** Управление своим персонажем: навыки, атака, движение. */
export const localPlayerSystem: System = ({ delta, now, camera, input, physics }) => {
  const isPrimaryPressed = input.consumePrimaryPress();
  const entity = getLocalPlayer();
  const body = entity?.get(Body);
  if (!entity || !body) return;

  const { archetypeId } = entity.get(Identity)!;
  const motion = entity.get(Motion)!;
  const position = entity.get(Position)!;
  entity.get(Avatar)?.getWorldPosition(position);

  const velocity = body.linvel();
  if (entity.get(Health)!.hp <= 0) {
    isAttackQueued = false;
    motion.aiming = false;
    useGameStore.getState().setAiming(false);
    body.setLinvel({ x: 0, y: velocity.y, z: 0 }, true);
    return;
  }

  const direction = readMoveDirection(camera, (action) => input.isDown(action));
  const isMoving = direction.lengthSq() > 0;
  const moveYaw = Math.atan2(direction.x, direction.z);

  // --- Навыки ---
  const primary = getAbility(archetypeId, 'primary')!;
  const isMenuOpen = useSettingsStore.getState().isOpen;

  if (motion.aiming && !input.primaryHeld) {
    motion.aiming = false;
    const direction = readAimDirection(camera, body.translation());
    castLocalAbility('primary', Math.atan2(direction.x, direction.z), {
      x: direction.x,
      y: direction.y,
      z: direction.z,
    });
  } else if (primary.delivery.type === 'projectile') {
    const canAim = !isBusy(entity, now) && isReady(entity, 'primary', now);
    if (isPrimaryPressed && !isMenuOpen && canAim) {
      motion.aiming = true;
      audio.play(getActorView(archetypeId).abilities.primary?.aim?.sounds, position);
    }
  } else {
    if ((isPrimaryPressed && !isMenuOpen) || input.wasPressed('attack')) isAttackQueued = true;
    const wantsAttack = isAttackQueued || input.isDown('attack');
    if (wantsAttack && !isBusy(entity, now) && isReady(entity, 'primary', now)) {
      isAttackQueued = false;
      // Бьём туда, куда указывают клавиши движения, а без них — куда смотрим.
      strike(entity, isMoving ? moveYaw : motion.yaw, now);
    }
  }
  if (!motion.aiming && !isBusy(entity, now)) {
    const slot = SKILL_SLOTS.find((s) => input.isDown(s) && isReady(entity, s, now));
    if (slot) {
      const yaw = isMoving ? moveYaw : motion.yaw;
      const ability = castLocalAbility(slot, yaw, yawToForward(yaw));
      if (ability) startLunge(yaw, ability, now);
      if (ability?.launchImpulse) airborneUntil = now + TAKEOFF_TIME;
    }
  }
  useGameStore.getState().setAiming(motion.aiming);

  // --- Движение ---
  const isGrounded = now >= airborneUntil && findGround(physics, body) !== null;
  const isLocked = motion.aiming || isBusy(entity, now);

  if (motion.aiming) {
    const aimYaw = Math.atan2(cameraForward.x, cameraForward.z);
    motion.yaw = lerpAngle(motion.yaw, aimYaw, dampFactor(AIM_TURN_SPEED, delta));
  } else if (isMoving && !isLocked) {
    motion.yaw = lerpAngle(motion.yaw, moveYaw, dampFactor(TURN_SPEED, delta));
  }

  if (now < lunge.until) {
    const forward = yawToForward(lunge.yaw);
    direction.set(forward.x * lunge.speed, 0, forward.z * lunge.speed);
  } else if (isLocked) {
    direction.setScalar(0);
  } else {
    const { moveSpeed } = getStats(
      archetypeId,
      entity.get(Level)!.value,
      getActiveStatuses(entity, now),
      entity.get(Outfit)!.equipment,
    );
    direction.multiplyScalar(moveSpeed);
  }
  const control = isGrounded ? 1 : dampFactor(AIR_CONTROL, delta);
  // Скорость читаем заново: импульс навыка уже мог её изменить.
  const current = body.linvel();
  const { x, y, z } = body.translation();
  const map = getCurrentMap();
  const next = keepOnLand(map, x, z, {
    x: current.x + (direction.x - current.x) * control,
    z: current.z + (direction.z - current.z) * control,
  });
  body.setLinvel(
    { ...next, y: isGrounded ? followSlope(map, { x, y, z }, next, current.y) : current.y },
    true,
  );

  const groundLocomotion = isMoving && !isLocked ? 'run' : 'idle';
  motion.locomotion = isGrounded ? groundLocomotion : 'airborne';
};
