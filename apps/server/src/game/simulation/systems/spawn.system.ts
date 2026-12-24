import type { Point, SpawnerDefinition } from '@game/shared';
import { Creature } from '../actors/creature';
import type { Zone } from '../zone';
import type { ZoneMemory } from '../zone-memory';
import type { System } from './system';

/** Сколько лежит тело, прежде чем исчезнуть. */
const CORPSE_MS = 5000;
/** На сколько метров члены группы стоят друг от друга. */
const PACK_SPREAD = 4;

/** Место, где живёт одна группа. */
interface Den {
  spawner: SpawnerDefinition;
  memoryKey: string;
  pack: Creature[];
  removeAt: Map<Creature, number>;
  respawnAt: number;
}

/** Расселяет мобов группами и возрождает группу, когда убита вся. */
export class SpawnSystem implements System {
  private readonly dens: Den[];

  constructor(
    private readonly zone: Zone,
    private readonly memory: ZoneMemory,
    private readonly createId: () => string,
    /** Часы, которые идут и пока сервер выключен. */
    private readonly wallClock: () => number,
  ) {
    this.dens = zone.definition.spawners.flatMap((spawner) =>
      Array.from({ length: spawner.packs }, (_, index): Den => {
        const memoryKey = `spawner:${spawner.id}:${index}`;
        const respawnAt = spawner.persistent ? memory.get(memoryKey) : 0;
        return {
          spawner,
          memoryKey,
          pack: [],
          removeAt: new Map(),
          respawnAt: typeof respawnAt === 'number' ? respawnAt : 0,
        };
      }),
    );
    zone.events.on('died', ({ actor }) => {
      const creature = zone.creatures.get(actor.id);
      const den =
        creature && this.dens.find(({ pack }) => pack.includes(creature));
      if (den) this.onDeath(den, creature);
    });
  }

  update(): void {
    const time = this.wallClock();
    for (const den of this.dens) {
      for (const [creature, removeAt] of den.removeAt) {
        if (time < removeAt) continue;
        den.removeAt.delete(creature);
        this.zone.remove(creature);
      }
      const isEmpty = den.pack.every(({ isAlive }) => !isAlive);
      if (isEmpty && den.removeAt.size === 0 && time >= den.respawnAt)
        this.spawn(den);
    }
  }

  private spawn(den: Den): void {
    const { creatureId, level, at, radius, packSize } = den.spawner;
    const [min, max] = packSize;
    const size = min + Math.floor(this.zone.random() * (max - min + 1));
    const { x, z } = this.zone.randomPoint(at, radius);
    const center: Point = [x, z];

    den.pack = Array.from(
      { length: size },
      () =>
        new Creature(
          this.createId(),
          creatureId,
          level,
          this.zone.randomPoint(center, size > 1 ? PACK_SPREAD : 0),
          this.zone.random() * Math.PI * 2,
        ),
    );
    for (const creature of den.pack) {
      creature.pack = den.pack;
      this.zone.add(creature);
    }
  }

  private onDeath(den: Den, creature: Creature): void {
    const time = this.wallClock();
    den.removeAt.set(creature, time + CORPSE_MS);
    if (den.pack.some(({ isAlive }) => isAlive)) return;
    den.respawnAt = time + den.spawner.respawnSeconds * 1000;
    if (den.spawner.persistent) this.memory.set(den.memoryKey, den.respawnAt);
  }
}
