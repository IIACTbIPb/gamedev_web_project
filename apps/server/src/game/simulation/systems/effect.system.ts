import {
  computeDamage,
  getStatus,
  type Effect,
  type StatusId,
} from '@game/shared';
import type { Actor } from '../actors/actor';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';
import type { System } from './system';

type EffectHandlers = {
  [Type in Effect['type']]: (
    effect: Extract<Effect, { type: Type }>,
    target: Actor,
    source: Actor,
  ) => void;
};

/**
 * Единственное место, где меняются здоровье и статусы. Навыки, предметы, статусы и
 * будущие ловушки передают сюда списки эффектов. Новый вид эффекта — новый вариант
 * `Effect` в shared и обработчик здесь; забыть его не даст компилятор.
 */
export class EffectSystem implements System {
  private readonly handlers: EffectHandlers = {
    damage: ({ amount }, target, source) => {
      const damage = computeDamage(
        amount,
        source.stats.power,
        target.stats.armor,
      );
      this.changeHealth(target, -damage);
      this.zone.events.emit('damaged', { target, source, amount: damage });
      if (!target.isAlive) this.kill(target, source);
    },
    heal: ({ amount }, target) => this.changeHealth(target, amount),
    applyStatus: ({ status, duration }, target, source) => {
      const { periodic } = getStatus(status);
      target.statuses.set(status, {
        until: this.zone.now + duration * 1000,
        source,
        nextPeriodAt: this.zone.now + (periodic?.interval ?? 0) * 1000,
      });
      this.onStatusesChanged(target, [status]);
    },
    removeStatus: ({ status }, target) => {
      if (target.statuses.delete(status))
        this.onStatusesChanged(target, [status]);
    },
  };

  constructor(
    private readonly zone: Zone,
    private readonly interest: InterestSystem,
  ) {}

  apply(effects: readonly Effect[], target: Actor, source: Actor): void {
    if (source !== target && this.isProtected(target, source)) return;
    for (const effect of effects) {
      if (!target.isAlive) return;
      const handler = this.handlers[effect.type] as (
        effect: Effect,
        target: Actor,
        source: Actor,
      ) => void;
      handler(effect, target, source);
    }
  }

  /** Сроки статусов и их периодическое действие. */
  update(): void {
    for (const actor of this.zone.actors.values()) {
      if (actor.statuses.size === 0) continue;

      for (const [id, status] of [...actor.statuses]) {
        const { periodic } = getStatus(id);
        while (
          periodic &&
          actor.isAlive &&
          status.nextPeriodAt <= Math.min(this.zone.now, status.until)
        ) {
          status.nextPeriodAt += periodic.interval * 1000;
          this.apply(periodic.effects, actor, status.source);
        }
      }

      const expired = [...actor.statuses]
        .filter(([, { until }]) => until <= this.zone.now)
        .map(([id]) => id);
      if (expired.length === 0) continue;
      for (const id of expired) actor.statuses.delete(id);
      this.onStatusesChanged(actor, expired);
    }
  }

  /** В мирном месте никто никому не вредит — ни изнутри, ни снаружи, ни ядом. */
  private isProtected(target: Actor, source: Actor): boolean {
    return (
      this.zone.isHostile(source, target) &&
      (this.zone.isSafe(target.position) || this.zone.isSafe(source.position))
    );
  }

  private changeHealth(target: Actor, delta: number): void {
    const before = target.hp;
    target.hp = Math.min(target.stats.maxHp, Math.max(0, before + delta));
    if (target.hp === before) return;
    this.interest.sendAround(target, 'healthChanged', {
      id: target.id,
      hp: target.hp,
      // Для урона показываем полную силу удара, а не остаток здоровья.
      delta: delta < 0 ? delta : target.hp - before,
    });
  }

  private kill(actor: Actor, killer: Actor): void {
    const statuses = [...actor.statuses.keys()];
    actor.statuses.clear();
    actor.aiming = false;
    actor.locomotion = 'idle';
    if (statuses.length > 0) this.onStatusesChanged(actor, statuses);
    this.interest.sendAround(actor, 'actorDied', {
      id: actor.id,
      killerId: killer.id,
    });
    this.zone.events.emit('died', { actor, killer });
  }

  private onStatusesChanged(actor: Actor, changed: StatusId[]): void {
    actor.refreshStats();
    this.interest.sendAround(actor, 'statusesChanged', {
      id: actor.id,
      statuses: actor.toActiveStatuses(this.zone.now),
    });
    if (changed.some((status) => getStatus(status).hidden))
      this.zone.events.emit('visibilityChanged', { actor });
  }
}
