import {
  getChestPosition,
  isInMeleeArc,
  normalize,
  type AbilityDefinition,
  type CastRequest,
  type Delivery,
  type Vec3,
} from '@game/shared';
import type { Actor } from '../actors/actor';
import type { Zone } from '../zone';
import type { EffectSystem } from './effect.system';
import type { InterestSystem } from './interest.system';
import type { ProjectileSystem } from './projectile.system';
import type { System } from './system';

/** Дальше в прошлое не отматываем, иначе жертву убивают уже за углом. */
const MAX_REWIND_MS = 400;
/** Запас к радиусу удара: в прошлом цель могла стоять не там, где сейчас. */
const REWIND_REACH = 6;

interface Impact {
  at: number;
  caster: Actor;
  ability: AbilityDefinition;
  request: CastRequest;
  /** На сколько мс картинка атакующего отставала от сервера. */
  rewind: number;
}

/** Удар, который длится: волна в пути или вихрь вокруг героя. */
interface Sweep {
  caster: Actor;
  ability: AbilityDefinition;
  bornAt: number;
  /** Что он накрывает через столько секунд; `isOver` — это последний миг. */
  reach(seconds: number): {
    center: Vec3;
    range: number;
    yaw: number;
    halfAngle: number;
    isOver: boolean;
  };
  rewind: number;
  /** Кого уже задела. */
  touched: Set<Actor>;
}

type DeliveryHandlers = {
  [Type in Delivery['type']]: (
    delivery: Extract<Delivery, { type: Type }>,
    impact: Impact,
  ) => void;
};

/**
 * Применение навыков: проверка, замах, поиск целей. Что произойдёт с целью, решают
 * эффекты. Новый способ доставки (луч, область) — новый вариант `Delivery` в shared
 * и обработчик здесь.
 */
export class AbilitySystem implements System {
  private pending: Impact[] = [];
  private sweeps: Sweep[] = [];

  private readonly deliver: DeliveryHandlers = {
    self: (_, { caster, ability }) =>
      this.effects.apply(ability.effects, caster, caster),

    melee: ({ range, halfAngle }, { caster, ability, request, rewind }) => {
      const { zone } = this;
      const reach = range + REWIND_REACH;
      for (const target of zone.near(caster.position, reach)) {
        if (!target.isAlive || !zone.isHostile(caster, target)) continue;
        const seenAt = target.history.at(zone.now - rewind, target.position);
        if (
          isInMeleeArc(caster.position, request.yaw, seenAt, range, halfAngle)
        )
          this.effects.apply(ability.effects, target, caster);
      }
    },

    wave: ({ range, halfAngle, speed }, impact) => {
      const center = { ...impact.caster.position };
      const { yaw } = impact.request;
      this.startSweep(impact, (seconds) => {
        const front = Math.min(range, seconds * speed);
        const isOver = front >= range;
        return { center, range: front, yaw, halfAngle, isOver };
      });
    },

    whirl: ({ range, duration }, impact) =>
      this.startSweep(impact, (seconds) => ({
        center: impact.caster.position,
        range,
        yaw: 0,
        halfAngle: Math.PI,
        isOver: seconds >= duration || !impact.caster.isAlive,
      })),

    projectile: ({ speed, lifetime }, { caster, ability, request }) =>
      this.projectiles.launch({
        owner: caster,
        castId: request.castId,
        effects: ability.effects,
        direction: request.direction,
        speed,
        lifetime,
      }),
  };

  constructor(
    private readonly zone: Zone,
    private readonly effects: EffectSystem,
    private readonly projectiles: ProjectileSystem,
    private readonly interest: InterestSystem,
  ) {
    zone.events.on('removed', ({ actor }) => {
      this.pending = this.pending.filter(({ caster }) => caster !== actor);
      this.sweeps = this.sweeps.filter(({ caster }) => caster !== actor);
    });
  }

  /** Возвращает false, если навык сейчас применить нельзя. */
  cast(caster: Actor, request: CastRequest): boolean {
    const { now } = this.zone;
    const ability = caster.getReadyAbility(request.slot, now, request.step);
    if (!ability) return false;

    caster.startAbility(request.slot, ability, now, request.step);
    caster.yaw = request.yaw;
    if (ability.onCast) this.effects.apply(ability.onCast, caster, caster);

    const direction = normalize(request.direction);
    this.interest.sendToOthers(caster, 'abilityCast', {
      actorId: caster.id,
      castId: request.castId,
      slot: request.slot,
      step: request.step,
      position: caster.position,
      yaw: request.yaw,
      direction,
    });

    const impact: Impact = {
      at: now + ability.windup * 1000,
      caster,
      ability,
      request: { ...request, direction },
      rewind: Math.min(MAX_REWIND_MS, Math.max(0, now - request.viewTime)),
    };
    if (ability.windup > 0) this.pending.push(impact);
    else this.resolve(impact);
    return true;
  }

  update(): void {
    const { now } = this.zone;
    const due = this.pending.filter(({ at }) => at <= now);
    if (due.length > 0) {
      this.pending = this.pending.filter(({ at }) => at > now);
      for (const impact of due) this.resolve(impact);
    }
    this.sweeps = this.sweeps.filter((sweep) => this.advance(sweep));
  }

  private startSweep(
    { caster, ability, rewind }: Impact,
    reach: Sweep['reach'],
  ): void {
    const bornAt = this.zone.now;
    const touched = new Set<Actor>();
    this.sweeps.push({ caster, ability, bornAt, reach, rewind, touched });
  }

  /** Задевает тех, кого удар накрыл к этому мигу; false — он закончился. */
  private advance(sweep: Sweep): boolean {
    const { zone } = this;
    const { caster, ability, touched } = sweep;
    const { center, range, yaw, halfAngle, isOver } = sweep.reach(
      (zone.now - sweep.bornAt) / 1000,
    );
    for (const target of zone.near(center, range + REWIND_REACH)) {
      if (touched.has(target) || !target.isAlive) continue;
      if (!zone.isHostile(caster, target)) continue;
      const seenAt = target.history.at(
        zone.now - sweep.rewind,
        target.position,
      );
      if (!isInMeleeArc(center, yaw, seenAt, range, halfAngle)) continue;
      const path = [center, seenAt].map(getChestPosition);
      if (zone.map.trace(path[0], path[1]) !== null) continue;
      touched.add(target);
      this.effects.apply(ability.effects, target, caster);
    }
    return !isOver;
  }

  private resolve(impact: Impact): void {
    if (!impact.caster.isAlive) return;
    const { delivery } = impact.ability;
    const handler = this.deliver[delivery.type] as (
      delivery: Delivery,
      impact: Impact,
    ) => void;
    handler(delivery, impact);
  }
}
