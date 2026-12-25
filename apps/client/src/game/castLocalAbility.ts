import {
  getProjectileId,
  resolveAbility,
  type AbilityDefinition,
  type AbilitySlot,
  type Effect,
  type Vec3,
} from '@game/shared';
import type { Entity } from 'koota';
import { useGameStore } from '@/state';
import { resetCombo } from './combo';
import { serverClock } from './network/serverClock';
import { session } from './network/session';
import { presentCast } from './presentCast';
import { gameNow } from './time';
import { Body, Identity, Outfit, Projectile, Statuses, getLocalPlayer, world } from './world';

let nextCastId = 0;

/**
 * Эффекты, которые навык накладывает на самого героя: их клиент предсказывает. О тех, что
 * наступят лишь после замаха, скажет сервер.
 */
const getSelfEffects = ({
  onCast = [],
  delivery,
  effects,
  windup,
}: AbilityDefinition): Effect[] => [
  ...onCast,
  ...(delivery.type === 'self' && windup === 0 ? effects : []),
];

const predictStatuses = (entity: Entity, effects: readonly Effect[]): void => {
  const statuses = new Map(entity.get(Statuses)!);
  for (const effect of effects) {
    if (effect.type === 'applyStatus') statuses.set(effect.status, gameNow() + effect.duration);
    if (effect.type === 'removeStatus') statuses.delete(effect.status);
  }
  entity.set(Statuses, statuses);
};

/**
 * Применяет навык локального игрока: показываем сразу, решает сервер. Возвращает навык, если
 * он начат.
 *
 * @param step номер взмаха, если навык — связка
 */
export const castLocalAbility = (
  slot: AbilitySlot,
  yaw: number,
  direction: Vec3,
  step?: number,
): AbilityDefinition | undefined => {
  const entity = getLocalPlayer();
  const { archetypeId, id } = entity?.get(Identity) ?? {};
  if (!entity || !archetypeId || !id) return undefined;
  const ability = resolveAbility(archetypeId, slot, entity.get(Outfit)!.equipment, step);
  if (!ability) return undefined;

  const castId = nextCastId++;
  const { x, y, z } = entity.get(Body)!.translation();
  // Перезарядка — раньше показа: она не должна кончаться позже самого взмаха.
  useGameStore.getState().startCooldown(slot, gameNow(), ability.cooldown);
  presentCast(entity, { castId, slot, step, yaw, direction, position: { x, y, z } });

  const statusesBefore = entity.get(Statuses)!;
  predictStatuses(entity, getSelfEffects(ability));
  if (ability.launchImpulse) {
    entity.get(Body)!.applyImpulse({ x: 0, y: ability.launchImpulse, z: 0 }, true);
  }

  const viewTime = serverClock.renderTime();
  void session.cast({ castId, slot, step, yaw, direction, viewTime }).then((accepted) => {
    if (accepted) return;
    // Сервер отказал — откатываем то, что предсказали.
    useGameStore.getState().clearCooldown(slot);
    if (step !== undefined) resetCombo();
    if (entity.isAlive()) entity.set(Statuses, statusesBefore);
    const projectileId = getProjectileId(id, castId);
    world
      .query(Projectile)
      .find((candidate) => candidate.get(Projectile)?.id === projectileId)
      ?.destroy();
  });
  return ability;
};
