import {
  ABILITY_SLOTS,
  TICK_MS,
  getChestPosition,
  horizontalDistance,
  yawToForward,
  type AbilitySlot,
  type Delivery,
  type Locomotion,
  type Vec3,
} from '@game/shared';
import type { Actor } from '../actors/actor';
import type { Creature } from '../actors/creature';
import type { Zone } from '../zone';
import type { AbilitySystem } from './ability.system';
import type { System } from './system';

const TICK_SECONDS = TICK_MS / 1000;
/** Подходим чуть ближе предела, чтобы отступивший на шаг не выпал из удара. */
const RANGE_MARGIN = 0.8;
const PROJECTILE_RANGE = 20;
const HOME_DISTANCE = 0.5;
/** Возвращаясь домой, моб бежит быстрее, чтобы его нельзя было бить в спину бесплатно. */
const RETURN_SPEED = 1.5;
/** Чтобы толпа мобов не сливалась в одного. */
const PERSONAL_SPACE = 2.2;
/** Ближе этого стоящие рядом расходятся вокруг цели. */
const CROWDED = 1.6;
const STROLL_RADIUS = 7;
const STROLL_SPEED = 0.3;
const STROLL_REST = [2500, 9000] as const;
/** Не дошёл за это время — передумал. */
const STROLL_TIMEOUT = 9000;
/** Препятствие по курсу — пробуем обойти под всё большим углом. */
const DETOUR_ANGLES = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8];
const LOOK_AHEAD = 1;

const getRange = (delivery: Delivery): number => {
  switch (delivery.type) {
    case 'self':
      return Infinity;
    case 'melee':
    case 'wave':
    case 'whirl':
      return delivery.range;
    case 'projectile':
      return PROJECTILE_RANGE;
  }
};

const directionTo = (from: Vec3, to: Vec3): number =>
  Math.atan2(to.x - from.x, to.z - from.z);

/**
 * Поведение мобов: бродит у логова → в ответ на удар по любому из группы гонится →
 * бьёт → теряет цель и возвращается. Агрессивные нападают и сами.
 * Мобы применяют те же навыки через ту же AbilitySystem, что и игроки.
 */
export class CreatureAiSystem implements System {
  private nextCastId = 0;

  constructor(
    private readonly zone: Zone,
    private readonly abilities: AbilitySystem,
  ) {
    zone.events.on('damaged', ({ target, source }) => {
      const creature = zone.creatures.get(target.id);
      for (const ally of creature?.pack ?? [])
        if (ally.isAlive && !ally.isReturning) ally.target ??= source;
    });
    zone.events.on('removed', ({ actor }) => {
      for (const creature of zone.creatures.values())
        if (creature.target === actor) creature.target = null;
    });
  }

  update(): void {
    // В пустой зоне некому нападать и не на кого смотреть.
    if (this.zone.players.size === 0) return;
    for (const creature of this.zone.creatures.values())
      if (creature.isAlive) this.think(creature);
  }

  private think(creature: Creature): void {
    if (this.zone.now < creature.busyUntil) return;
    if (creature.isReturning) return this.goHome(creature);

    if (creature.target && !this.canChase(creature, creature.target)) {
      creature.target = null;
      creature.isReturning = true;
      return;
    }
    creature.target ??= this.findTarget(creature);
    if (creature.target) this.fight(creature, creature.target);
    else this.stroll(creature);
  }

  private canChase({ home, definition }: Creature, target: Actor): boolean {
    return (
      target.isAlive &&
      !target.isHidden &&
      !this.zone.isSafe(target.position) &&
      horizontalDistance(home, target.position) <= definition.leashRadius
    );
  }

  private findTarget(creature: Creature): Actor | null {
    let nearest: Actor | null = null;
    let nearestDistance = Infinity;
    const { aggroRadius } = creature.definition;
    if (!aggroRadius) return null;
    for (const actor of this.zone.near(creature.position, aggroRadius)) {
      if (!this.zone.isHostile(creature, actor)) continue;
      if (!this.canChase(creature, actor)) continue;
      const distance = horizontalDistance(creature.position, actor.position);
      if (distance < nearestDistance) {
        nearest = actor;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  /** Пока всё спокойно, моб бродит у логова. */
  private stroll(creature: Creature): void {
    const { now } = this.zone;
    const { strollTo, position, stats } = creature;
    if (
      strollTo &&
      horizontalDistance(position, strollTo) > HOME_DISTANCE &&
      now < creature.strollAt
    ) {
      const yaw = directionTo(position, strollTo);
      if (this.walk(creature, yaw, stats.moveSpeed * STROLL_SPEED, 'walk'))
        return;
    }
    creature.locomotion = 'idle';
    if (strollTo) {
      creature.strollTo = null;
      creature.strollAt = now + this.pause(STROLL_REST);
    } else if (now >= creature.strollAt) {
      const { x, z } = creature.home;
      creature.strollTo = this.zone.randomPoint([x, z], STROLL_RADIUS);
      creature.strollAt = now + STROLL_TIMEOUT;
    }
  }

  private pause([min, max]: readonly [number, number]): number {
    return min + this.zone.random() * (max - min);
  }

  private fight(creature: Creature, target: Actor): void {
    const distance = horizontalDistance(creature.position, target.position);
    creature.yaw = directionTo(creature.position, target.position);

    const slot = this.pickAbility(creature, distance);
    if (slot) {
      creature.locomotion = 'idle';
      this.abilities.cast(creature, {
        castId: this.nextCastId++,
        slot,
        yaw: creature.yaw,
        direction: this.aimAt(creature, target),
        viewTime: this.zone.now,
      });
      return;
    }

    const { delivery } = creature.definition.abilities.primary;
    const { yaw, stats } = creature;
    if (distance > getRange(delivery) * RANGE_MARGIN)
      this.walk(creature, yaw, stats.moveSpeed);
    else if (this.isCrowded(creature))
      this.walk(creature, yaw + Math.PI / 2, stats.moveSpeed * 0.5, 'walk');
    else creature.locomotion = 'idle';
  }

  /** Самый сильный из готовых: специальные навыки идут раньше обычной атаки. */
  private pickAbility(
    creature: Creature,
    distance: number,
  ): AbilitySlot | undefined {
    return ABILITY_SLOTS.toReversed().find((slot) => {
      const ability = creature.getReadyAbility(slot, this.zone.now);
      return ability && distance <= getRange(ability.delivery) * RANGE_MARGIN;
    });
  }

  private aimAt(creature: Creature, target: Actor): Vec3 {
    const from = getChestPosition(creature.position);
    const to = getChestPosition(target.position);
    return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  }

  private goHome(creature: Creature): void {
    const { home, position, stats } = creature;
    if (horizontalDistance(position, home) > HOME_DISTANCE) {
      const yaw = directionTo(position, home);
      this.walk(creature, yaw, stats.moveSpeed * RETURN_SPEED);
      return;
    }
    creature.isReturning = false;
    creature.hp = stats.maxHp;
    creature.locomotion = 'idle';
  }

  /** false, если пройти некуда. */
  private walk(
    creature: Creature,
    yaw: number,
    speed: number,
    locomotion: Locomotion = 'run',
  ): boolean {
    const { position } = creature;
    const from = getChestPosition(position);
    for (const detour of DETOUR_ANGLES) {
      const forward = yawToForward(yaw + detour);
      const ahead = {
        x: from.x + forward.x * LOOK_AHEAD,
        y: from.y + this.getClimb(position, forward, LOOK_AHEAD),
        z: from.z + forward.z * LOOK_AHEAD,
      };
      const { map } = this.zone;
      if (!map.canStand(ahead.x, ahead.z)) continue;
      if (map.trace(from, ahead) !== null) continue;

      const push = this.separate(creature);
      const step = speed * TICK_SECONDS;
      creature.yaw = yaw + detour;
      creature.locomotion = locomotion;
      this.zone.place(
        creature,
        map.onGround([
          position.x + (forward.x + push.x) * step,
          position.z + (forward.z + push.z) * step,
        ]),
      );
      return true;
    }
    creature.locomotion = 'idle';
    return false;
  }

  /** Насколько земля поднимается впереди: взгляд идёт вдоль склона, а не в него. */
  private getClimb({ x, z }: Vec3, forward: Vec3, distance: number): number {
    const { map } = this.zone;
    return (
      map.getGroundHeight(x + forward.x * distance, z + forward.z * distance) -
      map.getGroundHeight(x, z)
    );
  }

  private isCrowded(creature: Creature): boolean {
    return creature.pack.some(
      (ally) =>
        ally !== creature &&
        ally.isAlive &&
        // Из двоих отходит один, иначе они кружили бы вместе.
        ally.id < creature.id &&
        horizontalDistance(ally.position, creature.position) < CROWDED,
    );
  }

  /** Толпа мобов не должна слипаться в одну точку. */
  private separate(creature: Creature): Vec3 {
    const push = { x: 0, y: 0, z: 0 };
    const { position } = creature;
    for (const other of this.zone.near(position, PERSONAL_SPACE)) {
      if (other === creature || other.kind !== 'creature' || !other.isAlive)
        continue;
      const dx = position.x - other.position.x;
      const dz = position.z - other.position.z;
      const distance = Math.hypot(dx, dz) || 1;
      push.x += (dx / distance) * 0.5;
      push.z += (dz / distance) * 0.5;
    }
    return push;
  }
}
