import {
  getBuyPrice,
  getNpc,
  getSellPrice,
  isNearNpc,
  type ItemId,
  type NpcId,
} from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InventorySystem } from './inventory.system';
import { TALK_SLACK } from './quest.system';

/** Покупка и продажа у торговцев. Цены считает сервер. */
export class TradeSystem {
  constructor(
    private readonly zone: Zone,
    private readonly inventory: InventorySystem,
  ) {}

  buy(player: Player, npcId: NpcId, itemId: ItemId, quantity: number): void {
    if (!this.canTrade(player, npcId)) return;
    if (!getNpc(npcId).shop?.includes(itemId)) return;
    const price = getBuyPrice(itemId);
    const affordable = Math.min(quantity, Math.floor(player.gold / price));
    // Платим только за то, что поместилось в сумку.
    const bought = affordable - player.inventory.add(itemId, affordable);
    if (bought <= 0) return;
    this.inventory.sync(player);
    this.inventory.addGold(player, -bought * price);
  }

  sell(player: Player, npcId: NpcId, slot: number): void {
    const stack = player.inventory.at(slot);
    if (!stack || !this.canTrade(player, npcId)) return;
    player.inventory.clear(slot);
    this.inventory.sync(player);
    this.inventory.addGold(player, getSellPrice(stack));
  }

  private canTrade(player: Player, npcId: NpcId): boolean {
    return (
      player.isAlive &&
      getNpc(npcId).shop !== undefined &&
      isNearNpc(npcId, this.zone.id, player.position, TALK_SLACK)
    );
  }
}
