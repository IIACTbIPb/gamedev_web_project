import {
  VIEW_RADIUS,
  horizontalDistance,
  type ServerEvent,
  type ServerEventArgs,
} from '@game/shared';
import type { Actor } from '../actors/actor';
import type { Player } from '../actors/player';
import type { Outbox } from '../outbox';
import type { Zone } from '../zone';
import type { System } from './system';

/** Исчезает чуть дальше, чем появляется: на границе существо не мигает. */
const FORGET_RADIUS = VIEW_RADIUS + 8;

/**
 * Поле зрения. Каждый игрок получает только соседей, поэтому трафик зависит от
 * плотности толпы, а не от населения зоны. Невидимых сервер не присылает вовсе —
 * подсмотреть их не поможет даже изменённый клиент.
 */
export class InterestSystem implements System {
  private readonly visibleTo = new Map<Player, Set<Actor>>();
  private readonly observersOf = new Map<Actor, Set<Player>>();

  constructor(
    private readonly zone: Zone,
    private readonly outbox: Outbox,
  ) {
    zone.events.on('removed', ({ actor }) => this.forget(actor));
    // Не ждём тика: событие о том, что сделал появившийся, должно прийти после него самого.
    zone.events.on('visibilityChanged', () => this.refresh());
  }

  /** Всем, кто видит существо, включая его самого. */
  sendAround<E extends ServerEvent>(
    actor: Actor,
    event: E,
    ...args: ServerEventArgs<E>
  ): void {
    this.sendTo(this.observersOf.get(actor), undefined, event, args);
  }

  /** То же, но без самого существа: своё действие клиент уже показал сам. */
  sendToOthers<E extends ServerEvent>(
    actor: Actor,
    event: E,
    ...args: ServerEventArgs<E>
  ): void {
    this.sendTo(this.observersOf.get(actor), actor, event, args);
  }

  sendToSelf<E extends ServerEvent>(
    player: Player,
    event: E,
    ...args: ServerEventArgs<E>
  ): void {
    this.outbox.send([player.sessionId], event, ...args);
  }

  update(): void {
    this.refresh();
    const time = Math.round(this.zone.now);
    for (const [player, visible] of this.visibleTo) {
      this.outbox.send([player.sessionId], 'snapshot', {
        time,
        actors: [...visible].map((actor) => actor.toSnapshot()),
      });
    }
  }

  private refresh(): void {
    for (const player of this.zone.players.values()) this.look(player);
  }

  /** Сразу показывает вошедшему соседей, не дожидаясь тика. */
  look(player: Player): void {
    let visible = this.visibleTo.get(player);
    if (!visible) {
      visible = new Set();
      this.visibleTo.set(player, visible);
      // О себе игрок узнаёт из zoneEntered, но события о себе получать должен.
      this.link(player, player, visible);
    }

    const left: Actor[] = [];
    for (const actor of visible) {
      if (actor === player) continue;
      const isTooFar =
        horizontalDistance(player.position, actor.position) > FORGET_RADIUS;
      if (isTooFar || actor.isHidden) left.push(actor);
    }
    const entered = this.zone
      .near(player.position, VIEW_RADIUS)
      .filter((actor) => !visible.has(actor) && !actor.isHidden);

    for (const actor of left) this.unlink(player, actor, visible);
    for (const actor of entered) this.link(player, actor, visible);
    if (left.length > 0)
      this.sendToSelf(
        player,
        'actorsLeft',
        left.map(({ id }) => id),
      );
    if (entered.length > 0)
      this.sendToSelf(
        player,
        'actorsEntered',
        entered.map((actor) => actor.toInfo(this.zone.now)),
      );
  }

  private link(player: Player, actor: Actor, visible: Set<Actor>): void {
    visible.add(actor);
    let observers = this.observersOf.get(actor);
    if (!observers) this.observersOf.set(actor, (observers = new Set()));
    observers.add(player);
  }

  private unlink(player: Player, actor: Actor, visible: Set<Actor>): void {
    visible.delete(actor);
    this.observersOf.get(actor)?.delete(player);
  }

  private forget(actor: Actor): void {
    this.sendToOthers(actor, 'actorsLeft', [actor.id]);
    for (const player of this.observersOf.get(actor) ?? [])
      this.visibleTo.get(player)?.delete(actor);
    this.observersOf.delete(actor);

    const player = actor as Player;
    for (const seen of this.visibleTo.get(player) ?? [])
      this.observersOf.get(seen)?.delete(player);
    this.visibleTo.delete(player);
  }

  private sendTo<E extends ServerEvent>(
    observers: ReadonlySet<Player> | undefined,
    except: Actor | undefined,
    event: E,
    args: ServerEventArgs<E>,
  ): void {
    if (!observers) return;
    const sessionIds: string[] = [];
    for (const player of observers)
      if (player !== except) sessionIds.push(player.sessionId);
    if (sessionIds.length > 0) this.outbox.send(sessionIds, event, ...args);
  }
}
