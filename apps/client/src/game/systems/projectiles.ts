import { PROJECTILE_STUCK_MS, getProjectilePosition, lerpVec3 } from '@game/shared';
import type { System } from '../context';
import { getCurrentMap } from '../levelMap';
import { Projectile, world } from '../world';

const STUCK_SECONDS = PROJECTILE_STUCK_MS / 1000;

/**
 * Рисует полёт стрел по той же формуле и тем же препятствиям, что и сервер.
 * Урон здесь не считается: о попадании в игрока сообщает сервер.
 */
export const projectilesSystem: System = ({ now }) => {
  const map = getCurrentMap();
  for (const entity of world.query(Projectile)) {
    const projectile = entity.get(Projectile)!;
    if (now >= projectile.expiresAt) {
      entity.destroy();
      continue;
    }
    if (projectile.stuck) {
      projectile.expiresAt = Math.min(projectile.expiresAt, now + STUCK_SECONDS);
      continue;
    }

    const { origin, velocity, position, bornAt } = projectile;
    const next = getProjectilePosition(origin, velocity, now - bornAt);
    const hitAt = map.trace(position, next);
    projectile.position = hitAt === null ? next : lerpVec3(position, next, hitAt);
    projectile.stuck = hitAt !== null;
  }
};
