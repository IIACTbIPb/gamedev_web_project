import {
  getCreature,
  type CreatureDefinition,
  type CreatureId,
  type Vec3,
} from '@game/shared';
import { Actor } from './actor';

export class Creature extends Actor {
  readonly kind = 'creature';
  readonly definition: CreatureDefinition;
  /** Куда возвращается, потеряв цель. */
  readonly home: Vec3;

  /** Группа, включая его самого: за своих вступаются все. */
  pack: readonly Creature[] = [this];
  target: Actor | null = null;
  isReturning = false;
  /** Куда лениво бредёт, пока никто не трогает. */
  strollTo: Vec3 | null = null;
  strollAt = 0;

  constructor(
    id: string,
    readonly creatureId: CreatureId,
    level: number,
    position: Vec3,
    yaw: number,
  ) {
    super({ id, archetypeId: creatureId, level, position, yaw });
    this.definition = getCreature(creatureId);
    this.home = position;
  }
}
