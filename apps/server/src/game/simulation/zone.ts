import {
  findRegion,
  getLevelMap,
  type LevelMap,
  type Point,
  type Vec3,
  type ZoneDefinition,
  type ZoneId,
} from '@game/shared';
import type { Actor } from './actors/actor';
import { Creature } from './actors/creature';
import { Player } from './actors/player';
import { EventBus } from './event-bus';
import { SpatialGrid } from './spatial-grid';

/** Что произошло в зоне. Механики подписываются на это вместо вызова друг друга. */
export interface ZoneEvents {
  damaged: { target: Actor; source: Actor; amount: number };
  died: { actor: Actor; killer: Actor };
  /** Существо стало невидимым или снова появилось. */
  visibilityChanged: { actor: Actor };
  removed: { actor: Actor };
}

const SPAWN_ATTEMPTS = 10;

/** Состояние одной зоны: кто где находится. Правил здесь нет, они в системах. */
export class Zone {
  readonly events = new EventBus<ZoneEvents>();
  readonly map: LevelMap;
  /** Время текущего тика, мс. */
  now = 0;

  private readonly actorsById = new Map<string, Actor>();
  private readonly playersById = new Map<string, Player>();
  private readonly creaturesById = new Map<string, Creature>();
  private readonly grid = new SpatialGrid<Actor>();

  constructor(
    readonly id: ZoneId,
    readonly definition: ZoneDefinition,
    readonly random: () => number,
  ) {
    this.map = getLevelMap(definition.level);
  }

  get actors(): ReadonlyMap<string, Actor> {
    return this.actorsById;
  }

  get players(): ReadonlyMap<string, Player> {
    return this.playersById;
  }

  get creatures(): ReadonlyMap<string, Creature> {
    return this.creaturesById;
  }

  add(actor: Actor): void {
    this.actorsById.set(actor.id, actor);
    if (actor instanceof Player) this.playersById.set(actor.id, actor);
    if (actor instanceof Creature) this.creaturesById.set(actor.id, actor);
    this.grid.update(actor);
  }

  remove(actor: Actor): void {
    if (!this.actorsById.delete(actor.id)) return;
    this.playersById.delete(actor.id);
    this.creaturesById.delete(actor.id);
    this.grid.remove(actor);
    this.events.emit('removed', { actor });
  }

  place(actor: Actor, position: Vec3): void {
    actor.position = position;
    this.grid.update(actor);
  }

  /** Мгновенное перемещение: прошлые позиции больше не годятся для проверки попаданий. */
  teleport(actor: Actor, position: Vec3): void {
    this.place(actor, position);
    actor.history.reset();
  }

  near(position: Vec3, radius: number): Actor[] {
    return this.grid.near(position, radius);
  }

  /** Мирное место: урона нет, мобы сюда не заходят. */
  isSafe({ x, z }: Vec3): boolean {
    return findRegion(this.definition.regions, x, z)?.isSafe === true;
  }

  isHostile(a: Actor, b: Actor): boolean {
    if (a === b) return false;
    if (a.kind !== b.kind) return true;
    return a.kind === 'player' && this.definition.pvp;
  }

  /** Случайная свободная точка в круге: не в дереве, не в реке. */
  randomPoint([x, z]: Point, radius: number): Vec3 {
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const angle = this.random() * Math.PI * 2;
      const distance = Math.sqrt(this.random()) * radius;
      const point = this.map.onGround([
        x + Math.cos(angle) * distance,
        z + Math.sin(angle) * distance,
      ]);
      if (this.map.isOpen(point)) return point;
    }
    return this.map.onGround([x, z]);
  }

  randomSpawnPoint(): Vec3 {
    const { at, radius } = this.definition.spawnPoint;
    return this.randomPoint(at, radius);
  }
}
