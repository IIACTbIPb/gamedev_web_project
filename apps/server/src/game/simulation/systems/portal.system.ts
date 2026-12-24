import type { PortalDefinition } from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { System } from './system';

export type TransferHandler = (
  player: Player,
  to: PortalDefinition['to'],
) => void;

/** Замечает игроков в порталах. Сам переход выполняет World: зона знает только себя. */
export class PortalSystem implements System {
  constructor(
    private readonly zone: Zone,
    private readonly onTransfer: TransferHandler,
  ) {}

  update(): void {
    for (const player of [...this.zone.players.values()]) {
      if (!player.isAlive) continue;
      const portal = this.zone.definition.portals.find(
        ({ at: [x, z], radius }) =>
          Math.hypot(player.position.x - x, player.position.z - z) <= radius,
      );
      if (portal) this.onTransfer(player, portal.to);
    }
  }
}
