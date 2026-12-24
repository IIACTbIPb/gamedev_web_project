import {
  BITE_DELAY,
  BITE_WINDOW,
  CATCHES,
  FISHING_LEASH,
  FISHING_XP,
  horizontalDistance,
  type FishingEvent,
  type ItemId,
  type Vec3,
} from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';
import type { InventorySystem } from './inventory.system';
import type { ProgressionSystem } from './progression.system';
import type { System } from './system';

interface Line {
  /** Где стоял рыбак, когда закинул. */
  from: Vec3;
  biteAt: number;
  hasBitten: boolean;
}

/**
 * Рыбалка: закинул — ждёшь поклёвки — подсекаешь, пока рыба на крючке. Когда клюнет
 * и что попадётся, знает только сервер.
 */
export class FishingSystem implements System {
  private readonly lines = new Map<Player, Line>();

  constructor(
    private readonly zone: Zone,
    private readonly inventory: InventorySystem,
    private readonly progression: ProgressionSystem,
    private readonly interest: InterestSystem,
  ) {
    zone.events.on('damaged', ({ target }) => {
      const player = zone.players.get(target.id);
      if (player && this.lines.has(player)) this.finish(player);
    });
    zone.events.on('removed', ({ actor }) => {
      this.lines.delete(actor as Player);
    });
  }

  /** Одно действие на обе фазы: закинуть или подсечь. */
  pull(player: Player): void {
    const line = this.lines.get(player);
    if (line) {
      this.finish(player, line.hasBitten ? this.pickCatch() : undefined);
      return;
    }
    if (!player.isAlive || !this.isAtWater(player)) return;
    const { min, max } = BITE_DELAY;
    const delay = min + this.zone.random() * (max - min);
    this.lines.set(player, {
      from: player.position,
      biteAt: this.zone.now + delay * 1000,
      hasBitten: false,
    });
    this.send(player, { phase: 'waiting' });
  }

  update(): void {
    const { now } = this.zone;
    for (const [player, line] of this.lines) {
      const hasMoved =
        horizontalDistance(line.from, player.position) > FISHING_LEASH;
      const hasEscaped = now > line.biteAt + BITE_WINDOW * 1000;
      if (hasMoved || hasEscaped) {
        this.finish(player);
      } else if (!line.hasBitten && now >= line.biteAt) {
        line.hasBitten = true;
        this.send(player, { phase: 'bite' });
      }
    }
  }

  private finish(player: Player, caught?: ItemId): void {
    this.lines.delete(player);
    if (caught) {
      player.inventory.add(caught, 1);
      this.inventory.sync(player);
      this.progression.grantXp(player, FISHING_XP);
    }
    this.send(player, { phase: 'done', caught });
  }

  private pickCatch(): ItemId | undefined {
    const total = CATCHES.reduce((sum, { weight }) => sum + weight, 0);
    let roll = this.zone.random() * total;
    return CATCHES.find(({ weight }) => (roll -= weight) < 0)?.itemId;
  }

  private isAtWater({ position: { x, z } }: Player): boolean {
    return this.zone.definition.fishingSpots.some(
      ({ at, radius }) => Math.hypot(at[0] - x, at[1] - z) <= radius,
    );
  }

  private send(player: Player, event: FishingEvent): void {
    this.interest.sendToSelf(player, 'fishingChanged', event);
  }
}
