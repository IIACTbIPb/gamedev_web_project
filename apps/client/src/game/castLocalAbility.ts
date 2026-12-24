import {
  getAbility,
  getProjectileId,
  type AbilityDefinition,
  type AbilitySlot,
  type Effect,
  type Vec3,
} from '@game/shared';
import type { Entity } from 'koota';
import { useGameStore } from '@/state';
import { serverClock } from './network/serverClock';
import { session } from './network/session';
import { presentCast } from './presentCast';
import { gameNow } from './time';
import { Body, Identity, Projectile, Statuses, getLocalPlayer, world } from './world';

let nextCastId = 0;

/** Эффекты, которые навык накладывает на самого героя: их клиент предсказывает. */
const getSelfEffects = ({ onCast = [], delivery, effects }: AbilityDefinition): Effect[] => [
  ...onCast,
  ...(delivery.type === 'self' ? effects : []),
];

const predictStatuses = (entity: Entity, effects: readonly Effect[]): void => {
  const statuses = new Map(entity.get(Statuses)!);
  for (const effect of effects) {
    if (effect.type === 'applyStatus') statuses.set(effect.status, gameNow() + effect.duration);
    if (effect.type === 'removeStatus') statuses.delete(effect.status);
  }
  entity.set(Statuses, statuses);
};

/** Применяет навык локального игрока: показываем сразу, решает сервер. */
export const castLocalAbility = (slot: AbilitySlot, yaw: number, direction: Vec3): void => {
  const entity = getLocalPlayer();
  const { archetypeId, id } = entity?.get(Identity) ?? {};
  const ability = archetypeId && getAbility(archetypeId, slot);
  if (!entity || !ability || !id) return;

  const castId = nextCastId++;
  const { x, y, z } = entity.get(Body)!.translation();
  presentCast(entity, { castId, slot, yaw, direction, position: { x, y, z } });
  useGameStore.getState().startCooldown(slot, gameNow(), ability.cooldown);

  const statusesBefore = entity.get(Statuses)!;
  predictStatuses(entity, getSelfEffects(ability));
  if (ability.launchImpulse) {
    entity.get(Body)!.applyImpulse({ x: 0, y: ability.launchImpulse, z: 0 }, true);
  }

  const viewTime = serverClock.renderTime();
  void session.cast({ castId, slot, yaw, direction, viewTime }).then((accepted) => {
    if (accepted) return;
    // Сервер отказал — откатываем то, что предсказали.
    useGameStore.getState().clearCooldown(slot);
    if (entity.isAlive()) entity.set(Statuses, statusesBefore);
    const projectileId = getProjectileId(id, castId);
    world
      .query(Projectile)
      .find((candidate) => candidate.get(Projectile)?.id === projectileId)
      ?.destroy();
  });
};
