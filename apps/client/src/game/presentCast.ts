import {
  getMuzzlePosition,
  getProjectileId,
  resolveAbility,
  type AbilityCastEvent,
} from '@game/shared';
import type { Entity } from 'koota';
import { Vector3 } from 'three';
import { getAbilityView } from '@/content/registry';
import { audio } from '@/engine/audio/AudioEngine';
import { gameNow } from './time';
import {
  Action,
  Identity,
  Motion,
  Outfit,
  PendingEffects,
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
  { castId, slot, step, position, yaw, direction }: CastPresentation,
): void => {
  const { id, archetypeId } = entity.get(Identity)!;
  const { equipment } = entity.get(Outfit)!;
  const ability = resolveAbility(archetypeId, slot, equipment, step);
  const view = getAbilityView(archetypeId, slot, equipment.weapon !== undefined, step);
  if (!ability || !view) return;

  const now = gameNow();
  entity.get(Motion)!.yaw = yaw;
  if (ability.castTime > 0) {
    entity.set(Action, {
      animation: view.animation,
      startedAt: now,
      until: now + ability.castTime,
      isLocking: true,
      hasTrail: view.hasTrail ?? false,
    });
  }
  audio.play(view.sounds, entity.get(Position)!);

  const { charge, effect } = view;
  const queue = [
    ...(charge ? [{ at: now, effect: charge }] : []),
    ...(effect ? [{ at: now + ability.windup, effect }] : []),
  ];
  if (queue.length > 0) {
    const pending = { queue, refine: equipment.weapon?.refine ?? 0 };
    if (entity.has(PendingEffects)) entity.set(PendingEffects, pending);
    else entity.add(PendingEffects(pending));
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
