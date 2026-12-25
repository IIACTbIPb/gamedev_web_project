import {
  countItems,
  getEquipProblem,
  getItem,
  getNpc,
  getRefineCost,
  getStatus,
  isEquipItemId,
  isNearNpc,
  putOn,
  type EquipSlot,
  type ItemStack,
  type NpcId,
  type RefineTarget,
  type WornItem,
} from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { EffectSystem } from './effect.system';
import type { InterestSystem } from './interest.system';
import type { InventorySystem } from './inventory.system';
import { TALK_SLACK } from './quest.system';

const toStack = ({ itemId, refine }: WornItem): ItemStack => ({
  itemId,
  quantity: 1,
  ...(refine > 0 && { refine }),
});

const toWorn = (stack: ItemStack | null): WornItem | null =>
  stack && isEquipItemId(stack.itemId)
    ? { itemId: stack.itemId, refine: stack.refine ?? 0 }
    : null;

/** Снаряжение и его заточка: класс, уровень, цену и удачу проверяет только сервер. */
export class EquipmentSystem {
  constructor(
    private readonly zone: Zone,
    private readonly inventory: InventorySystem,
    private readonly effects: EffectSystem,
    private readonly interest: InterestSystem,
  ) {}

  /** Надевает предмет из ячейки сумки, а прежний кладёт на его место. */
  equip(player: Player, index: number): void {
    const item = toWorn(player.inventory.at(index));
    if (!item || !player.isAlive) return;
    if (getEquipProblem(item.itemId, player.classId, player.level)) return;

    const { slot } = getItem(item.itemId).equip!;
    const previous = player.equipment[slot];
    player.inventory.replace(index, previous ? toStack(previous) : null);
    putOn(player.equipment, item);
    this.inventory.sync(player);
    this.showOutfit(player);
  }

  /** Если сумка полна, предмет остаётся надетым. */
  unequip(player: Player, slot: EquipSlot): void {
    const item = player.equipment[slot];
    if (!item || !player.isAlive) return;
    if (!player.inventory.put(toStack(item))) return;
    delete player.equipment[slot];
    this.inventory.sync(player);
    if (slot === 'weapon') this.dropWeaponStatuses(player);
    this.showOutfit(player);
  }

  /** Без оружия пропадает и то, что на нём держалось. */
  private dropWeaponStatuses(player: Player): void {
    for (const status of [...player.statuses.keys()])
      if (getStatus(status).needsWeapon)
        this.effects.apply([{ type: 'removeStatus', status }], player, player);
  }

  /** Попытка поднять заточку на уровень. Плата берётся в любом случае, предмет цел всегда. */
  refine(player: Player, npcId: NpcId, target: RefineTarget): void {
    if (!player.isAlive || !getNpc(npcId).refines) return;
    if (!isNearNpc(npcId, this.zone.id, player.position, TALK_SLACK)) return;

    const item =
      'bag' in target
        ? toWorn(player.inventory.at(target.bag))
        : player.equipment[target.worn];
    const cost = item && getRefineCost(item.itemId, item.refine);
    if (!cost || player.gold < cost.gold) return;
    const owned = countItems(player.inventory.toSlots(), cost.material);
    if (owned < cost.count) return;

    player.inventory.remove(cost.material, cost.count);
    const isSuccess = this.zone.random() < cost.chance;
    const result = isSuccess ? { ...item, refine: item.refine + 1 } : item;
    if ('bag' in target) player.inventory.replace(target.bag, toStack(result));
    else putOn(player.equipment, result);

    this.inventory.sync(player);
    this.inventory.addGold(player, -cost.gold);
    if ('worn' in target && isSuccess) this.showOutfit(player);
    this.interest.sendToSelf(player, 'refineFinished', {
      item: result,
      isSuccess,
    });
  }

  private showOutfit(player: Player): void {
    player.refreshStats();
    this.interest.sendAround(player, 'equipmentChanged', {
      id: player.id,
      equipment: { ...player.equipment },
      hp: player.hp,
      maxHp: player.stats.maxHp,
    });
  }
}
