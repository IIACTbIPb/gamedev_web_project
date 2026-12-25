import { ACTOR_CAPSULE } from '@game/shared';
import { useFrame } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { Entity } from 'koota';
import { useQuery, useTrait } from 'koota/react';
import { useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { getActorView } from '@/content/registry';
import { dampFactor, lerpAngle } from '@/engine/math';
import { PhysicsGroups } from '@/engine/physicsGroups';
import { gameNow } from '../time';
import {
  Action,
  Avatar,
  Body,
  Health,
  Identity,
  IsLocal,
  Motion,
  Outfit,
  Position,
  isBusy,
  isHidden,
} from '../world';
import { useActorModel } from './useActorModel';

const LOCKED_ROTATIONS: [boolean, boolean, boolean] = [false, false, false];
/** Чужих невидимок сервер не присылает, поэтому прозрачным бывает только свой герой. */
const HIDDEN_OPACITY = 0.3;
/** Как быстро герой доворачивается, когда атака меняет направление. */
const ATTACK_TURN_SPEED = 25;
/**
 * Столько секунд после взмаха держим его последнюю позу: следующий взмах начинается на кадр
 * позже, а у чужих героев — с задержкой сети, и между ними мелькала бы стойка.
 */
const SWING_HOLD = 0.08;

/** Анимация — чистая функция состояния: смерть > навык > прицел > движение > реакция на удар. */
const resolveAnimation = (entity: Entity): { name: string; token: number } => {
  const { reactions, abilities, locomotion, armedLocomotion } = getActorView(
    entity.get(Identity)!.archetypeId,
  );
  const motion = entity.get(Motion)!;
  const { animation, startedAt, until, isLocking, hasTrail } = entity.get(Action)!;

  if (entity.get(Health)!.hp <= 0) return { name: reactions.death, token: 0 };
  const now = gameNow();
  const isActing = animation !== undefined && now < until;
  const isHeld = hasTrail && motion.locomotion === 'idle' && now < until + SWING_HOLD;
  if (animation && (isHeld || (isActing && (isLocking || motion.locomotion === 'idle'))))
    return { name: animation, token: startedAt };
  if (motion.aiming && abilities.primary?.aim)
    return { name: abilities.primary.aim.animation, token: 0 };
  const isArmed = entity.get(Outfit)!.equipment.weapon !== undefined;
  const armed = isArmed ? armedLocomotion?.[motion.locomotion] : undefined;
  return { name: armed ?? locomotion[motion.locomotion], token: 0 };
};

const ActorBody = ({ entity }: { entity: Entity }) => {
  const [{ archetypeId }] = useState(() => entity.get(Identity)!);
  const { object, animator, setYaw, setOpacity } = useActorModel(
    archetypeId,
    useTrait(entity, Outfit)?.equipment,
  );

  const shownYaw = useRef(entity.get(Motion)!.yaw);

  useFrame((_, delta) => {
    if (!entity.isAlive()) return;
    const { name, token } = resolveAnimation(entity);
    animator.play(name, token);
    animator.update(delta);
    const { yaw } = entity.get(Motion)!;
    const turn = isBusy(entity, gameNow()) ? dampFactor(ATTACK_TURN_SPEED, delta) : 1;
    shownYaw.current = lerpAngle(shownYaw.current, yaw, turn);
    setYaw(shownYaw.current);
    setOpacity(isHidden(entity, gameNow()) ? HIDDEN_OPACITY : 1);
  });

  return <primitive object={object} scale={getActorView(archetypeId).model.scale ?? 1} />;
};

const Actor = ({ entity }: { entity: Entity }) => {
  const [initial] = useState(() => ({
    isLocal: entity.has(IsLocal),
    position: entity.get(Position)!.toArray(),
  }));

  const bodyRef = useRef<RapierRigidBody>(null);
  const avatarRef = useRef<Group>(null);

  // Эффект родителя выполняется после эффектов RigidBody, поэтому здесь всегда живое
  // тело — в том числе когда StrictMode пересоздаёт его при монтировании.
  useEffect(() => {
    entity.add(Body(bodyRef.current!), Avatar(avatarRef.current!));
    return () => {
      if (entity.isAlive()) entity.remove(Body, Avatar);
    };
  }, [entity]);

  return (
    <RigidBody
      ref={bodyRef}
      type={initial.isLocal ? 'dynamic' : 'kinematicPosition'}
      colliders={false}
      position={initial.position}
      enabledRotations={LOCKED_ROTATIONS}
    >
      <CapsuleCollider
        args={[ACTOR_CAPSULE.halfHeight, ACTOR_CAPSULE.radius]}
        position={[0, ACTOR_CAPSULE.centerY, 0]}
        // Без своей группы капсулу считает стеной камера и прыгает к игроку вплотную.
        collisionGroups={PhysicsGroups.PLAYER}
      />
      <group ref={avatarRef}>
        <ActorBody entity={entity} />
      </group>
    </RigidBody>
  );
};

export const Actors = () =>
  useQuery(Identity).map((entity) => <Actor key={entity} entity={entity} />);
