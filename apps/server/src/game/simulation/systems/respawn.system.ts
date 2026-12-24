import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';

export class RespawnSystem {
  constructor(
    private readonly zone: Zone,
    private readonly interest: InterestSystem,
  ) {}

  respawn(player: Player): void {
    if (player.isAlive) return;
    player.hp = player.stats.maxHp;
    player.busyUntil = 0;
    this.zone.teleport(player, this.zone.randomSpawnPoint());
    this.interest.sendAround(player, 'actorRespawned', {
      id: player.id,
      position: player.position,
      hp: player.hp,
    });
  }
}
