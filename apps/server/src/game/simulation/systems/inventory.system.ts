import { getItem } from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { EffectSystem } from './effect.system';
import type { InterestSystem } from './interest.system';

/** Сумка и кошелёк: добыча с мобов и использование предметов. */
export class InventorySystem {
  constructor(
    private readonly zone: Zone,
    private readonly effects: EffectSystem,
    private readonly interest: InterestSystem,
  ) {
    zone.events.on('died', ({ actor, killer }) => {
      const creature = zone.creatures.get(actor.id);
      const player = zone.players.get(killer.id);
      if (!creature || !player) return;

      const [min, max] = creature.definition.gold;
      const gold = Math.round(min + zone.random() * (max - min));
      this.addGold(player, gold);

      const drops = creature.definition.loot.filter(
        ({ chance }) => zone.random() < chance,
      );
      if (drops.length === 0) return;
      // Что не поместилось в сумку, пропадает: добычи на земле пока нет.
      for (const { itemId, quantity } of drops)
        player.inventory.add(itemId, quantity);
      this.sync(player);
    });
  }

  use(player: Player, slot: number): void {
    const stack = player.inventory.at(slot);
    const use = stack && getItem(stack.itemId).use;
    if (!use || !player.isAlive || this.zone.now < player.itemsReadyAt) return;

    player.itemsReadyAt = this.zone.now + use.cooldown * 1000;
    player.inventory.removeOne(slot);
    this.effects.apply(use.effects, player, player);
    this.sync(player);
  }

  addGold(player: Player, amount: number): void {
    player.gold += amount;
    this.interest.sendToSelf(player, 'goldChanged', player.gold);
  }

  sync(player: Player): void {
    this.interest.sendToSelf(
      player,
      'inventoryChanged',
      player.inventory.toSlots(),
    );
  }
}
