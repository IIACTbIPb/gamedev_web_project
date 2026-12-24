import {
  QUESTS,
  canAcceptQuest,
  findQuestGiver,
  getQuestProgress,
  isNearNpc,
  type QuestId,
} from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';
import type { InventorySystem } from './inventory.system';
import type { ProgressionSystem } from './progression.system';

/** Запас на задержку сети: игрок уже отошёл, а нажатие ещё летит. */
export const TALK_SLACK = 3;

/** Задания: взять у NPC, выполнить, сдать ему же. */
export class QuestSystem {
  constructor(
    private readonly zone: Zone,
    private readonly inventory: InventorySystem,
    private readonly progression: ProgressionSystem,
    private readonly interest: InterestSystem,
  ) {
    zone.events.on('died', ({ actor, killer }) => {
      const creature = zone.creatures.get(actor.id);
      const player = zone.players.get(killer.id);
      if (creature && player) this.countKill(player, creature.creatureId);
    });
  }

  accept(player: Player, questId: QuestId): void {
    if (!this.isNearGiver(player, questId)) return;
    if (!canAcceptQuest(questId, player.quests)) return;
    player.quests[questId] = { progress: 0, isDone: false };
    this.sync(player);
  }

  complete(player: Player, questId: QuestId): void {
    const state = player.quests[questId];
    if (!state || state.isDone || !this.isNearGiver(player, questId)) return;
    const { objective, reward } = QUESTS[questId];
    const progress = getQuestProgress(
      questId,
      player.quests,
      player.inventory.toSlots(),
    );
    if (progress < objective.count) return;

    if (objective.type === 'collect')
      player.inventory.remove(objective.itemId, objective.count);
    for (const { itemId, quantity } of reward.items ?? [])
      player.inventory.add(itemId, quantity);
    player.quests[questId] = { progress: objective.count, isDone: true };
    this.inventory.sync(player);
    this.inventory.addGold(player, reward.gold);
    this.progression.grantXp(player, reward.xp);
    this.sync(player);
  }

  private countKill(player: Player, creatureId: string): void {
    let hasChanged = false;
    for (const [id, state] of Object.entries(player.quests)) {
      const { objective } = QUESTS[id as QuestId];
      if (state.isDone || objective.type !== 'kill') continue;
      if (objective.creatureId !== creatureId) continue;
      if (state.progress >= objective.count) continue;
      state.progress++;
      hasChanged = true;
    }
    if (hasChanged) this.sync(player);
  }

  private isNearGiver(player: Player, questId: QuestId): boolean {
    const npcId = findQuestGiver(questId);
    return (
      npcId !== undefined &&
      isNearNpc(npcId, this.zone.id, player.position, TALK_SLACK)
    );
  }

  private sync(player: Player): void {
    this.interest.sendToSelf(player, 'questsChanged', { ...player.quests });
  }
}
