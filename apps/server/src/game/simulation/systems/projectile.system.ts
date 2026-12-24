import {
  getChestPosition,
  getMuzzlePosition,
  getProjectileId,
  getProjectilePosition,
  lerpVec3,
  segmentVsActor,
  type Effect,
  type Vec3,
} from '@game/shared';
import type { Actor } from '../actors/actor';
import type { Zone } from '../zone';
import type { EffectSystem } from './effect.system';
import type { InterestSystem } from './interest.system';
import type { System } from './system';

interface Projectile {
  id: string;
  owner: Actor;
  effects: readonly Effect[];
  origin: Vec3;
  velocity: Vec3;
  position: Vec3;
  bornAt: number;
  expiresAt: number;
}

export interface ProjectileLaunch {
  owner: Actor;
  castId: number;
  effects: readonly Effect[];
  direction: Vec3;
  speed: number;
  lifetime: number;
}

export class ProjectileSystem implements System {
  private projectiles: Projectile[] = [];

  constructor(
    private readonly zone: Zone,
    private readonly effects: EffectSystem,
    private readonly interest: InterestSystem,
  ) {}

  launch(launch: ProjectileLaunch): void {
    const { owner, castId, effects, direction, speed, lifetime } = launch;
    const { now } = this.zone;
    const origin = getMuzzlePosition(owner.position, direction);
    const projectile: Projectile = {
      id: getProjectileId(owner.id, castId),
      owner,
      effects,
      origin,
      velocity: {
        x: direction.x * speed,
        y: direction.y * speed,
        z: direction.z * speed,
      },
      position: getChestPosition(owner.position),
      bornAt: now,
      expiresAt: now + lifetime * 1000,
    };
    // Первый отрезок — от груди до лука: иначе стрела родилась бы за стеной или врагом.
    if (this.sweep(projectile, origin)) this.projectiles.push(projectile);
  }

  update(): void {
    this.projectiles = this.projectiles.filter((projectile) => {
      const { origin, velocity, bornAt, expiresAt } = projectile;
      if (this.zone.now >= expiresAt) return false;
      const seconds = (this.zone.now - bornAt) / 1000;
      return this.sweep(
        projectile,
        getProjectilePosition(origin, velocity, seconds),
      );
    });
  }

  /** Двигает снаряд в `next`; false — если по пути он во что-то попал. */
  private sweep(projectile: Projectile, next: Vec3): boolean {
    const { owner, position: from } = projectile;
    let hitAt = this.zone.map.trace(from, next);
    let target: Actor | undefined;

    const middle = lerpVec3(from, next, 0.5);
    const reach = Math.hypot(next.x - from.x, next.z - from.z) / 2 + 1;
    for (const actor of this.zone.near(middle, reach)) {
      if (!actor.isAlive || !this.zone.isHostile(owner, actor)) continue;
      const t = segmentVsActor(from, next, actor.position);
      if (t !== null && (hitAt === null || t < hitAt)) {
        hitAt = t;
        target = actor;
      }
    }

    if (hitAt === null) {
      projectile.position = next;
      return true;
    }

    this.interest.sendAround(owner, 'projectileHit', {
      projectileId: projectile.id,
      position: lerpVec3(from, next, hitAt),
      targetId: target?.id,
    });
    if (target) this.effects.apply(projectile.effects, target, owner);
    return false;
  }
}
