import { addXp } from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';

/** Опыт за мобов и повышение уровня. Опыт получает нанёсший последний удар. */
export class ProgressionSystem {
  constructor(
    zone: Zone,
    private readonly interest: InterestSystem,
  ) {
    zone.events.on('died', ({ actor, killer }) => {
      const creature = zone.creatures.get(actor.id);
      const player = zone.players.get(killer.id);
      if (creature && player)
        this.grantXp(player, creature.definition.xpReward * creature.level);
    });
  }

  grantXp(player: Player, amount: number): void {
    const { level, xp } = addXp(player, amount);
    const isLevelUp = level > player.level;
    player.xp = xp;
    if (isLevelUp) {
      player.setLevel(level);
      if (player.isAlive) player.hp = player.stats.maxHp;
      this.interest.sendAround(player, 'actorLeveledUp', {
        id: player.id,
        level,
        hp: player.hp,
        maxHp: player.stats.maxHp,
      });
    }
    this.interest.sendToSelf(player, 'progressChanged', { level, xp });
  }
}
