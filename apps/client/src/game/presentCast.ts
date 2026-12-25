import {
  getAbility,
  getMuzzlePosition,
  getProjectileId,
  type AbilityCastEvent,
} from '@game/shared';
import type { Entity } from 'koota';
import { Vector3 } from 'three';
import { getActorView } from '@/content/registry';
import { audio } from '@/engine/audio/AudioEngine';
import { gameNow } from './time';
import {
  Action,
  Identity,
  Motion,
  Outfit,
  PendingEffect,
  Position,
  Projectile,
  world,
} from './world';

type CastPresentation = Omit<AbilityCastEvent, 'actorId'>;

/**
 * Показывает навык: анимация, звук, эффект, снаряд. Одинаково для своего персонажа
 * (сразу по нажатию), чужих игроков и мобов (по событию сервера).
 */
export const presentCast = (
  entity: Entity,
  { castId, slot, position, yaw, direction }: CastPresentation,
): void => {
  const { id, archetypeId } = entity.get(Identity)!;
  const ability = getAbility(archetypeId, slot);
  const bare = getActorView(archetypeId).abilities[slot];
  if (!ability || !bare) return;
  const isArmed = entity.get(Outfit)!.equipment.weapon !== undefined;
  const view = isArmed ? { ...bare, ...bare.armed } : bare;

  const now = gameNow();
  entity.get(Motion)!.yaw = yaw;
  if (ability.castTime > 0) {
    entity.set(Action, {
      animation: view.animation,
      startedAt: now,
      until: now + ability.castTime,
      isLocking: true,
    });
  }
  audio.play(view.sounds, entity.get(Position)!);

  if (view.effect) {
    const pending = { at: now + ability.windup, effect: view.effect };
    if (entity.has(PendingEffect)) entity.set(PendingEffect, pending);
    else entity.add(PendingEffect(pending));
  }

  const { delivery } = ability;
  if (delivery.type === 'projectile') {
    const origin = getMuzzlePosition(position, direction);
    world.spawn(
      Projectile({
        id: getProjectileId(id, castId),
        origin,
        velocity: {
          x: direction.x * delivery.speed,
          y: direction.y * delivery.speed,
          z: direction.z * delivery.speed,
        },
        position: origin,
        heading: new Vector3(direction.x, direction.y, direction.z),
        bornAt: now,
        expiresAt: now + delivery.lifetime,
        stuck: false,
      }),
    );
  }
};
