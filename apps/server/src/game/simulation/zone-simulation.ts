import type { ZoneDefinition, ZoneId } from '@game/shared';
import type { Player } from './actors/player';
import type { Outbox } from './outbox';
import { AbilitySystem } from './systems/ability.system';
import { CreatureAiSystem } from './systems/creature-ai.system';
import { EffectSystem } from './systems/effect.system';
import { EquipmentSystem } from './systems/equipment.system';
import { FishingSystem } from './systems/fishing.system';
import { InterestSystem } from './systems/interest.system';
import { InventorySystem } from './systems/inventory.system';
import { MovementSystem } from './systems/movement.system';
import { PortalSystem, type TransferHandler } from './systems/portal.system';
import { ProgressionSystem } from './systems/progression.system';
import { ProjectileSystem } from './systems/projectile.system';
import { QuestSystem } from './systems/quest.system';
import { RespawnSystem } from './systems/respawn.system';
import { SpawnSystem } from './systems/spawn.system';
import type { System } from './systems/system';
import { TradeSystem } from './systems/trade.system';
import { Zone } from './zone';
import type { ZoneMemory } from './zone-memory';

export interface ZoneDependencies {
  outbox: Outbox;
  memory: ZoneMemory;
  createId: () => string;
  onTransfer: TransferHandler;
  random: () => number;
  wallClock: () => number;
}

/**
 * Собирает зону из механик. Здесь видно всё, что в ней происходит и в каком порядке:
 * новая механика — новая система и строка в этом конструкторе.
 */
export class ZoneSimulation {
  readonly zone: Zone;
  readonly movement: MovementSystem;
  readonly abilities: AbilitySystem;
  readonly inventory: InventorySystem;
  readonly equipment: EquipmentSystem;
  readonly respawns: RespawnSystem;
  readonly trade: TradeSystem;
  readonly quests: QuestSystem;
  readonly fishing: FishingSystem;

  private readonly interest: InterestSystem;
  private readonly systems: readonly System[];

  constructor(
    id: ZoneId,
    definition: ZoneDefinition,
    dependencies: ZoneDependencies,
  ) {
    const { outbox, memory, createId, onTransfer, random, wallClock } =
      dependencies;
    const zone = new Zone(id, definition, random);
    const interest = new InterestSystem(zone, outbox);
    const effects = new EffectSystem(zone, interest);
    const projectiles = new ProjectileSystem(zone, effects, interest);
    const abilities = new AbilitySystem(zone, effects, projectiles, interest);
    const movement = new MovementSystem(zone, interest);

    this.zone = zone;
    this.interest = interest;
    this.abilities = abilities;
    this.movement = movement;
    this.inventory = new InventorySystem(zone, effects, interest);
    this.equipment = new EquipmentSystem(
      zone,
      this.inventory,
      effects,
      interest,
    );
    this.respawns = new RespawnSystem(zone, interest);
    const progression = new ProgressionSystem(zone, interest);
    this.trade = new TradeSystem(zone, this.inventory);
    this.quests = new QuestSystem(zone, this.inventory, progression, interest);
    this.fishing = new FishingSystem(
      zone,
      this.inventory,
      progression,
      interest,
    );

    this.systems = [
      new SpawnSystem(zone, memory, createId, wallClock),
      movement,
      new CreatureAiSystem(zone, abilities),
      abilities,
      projectiles,
      effects,
      this.fishing,
      new PortalSystem(zone, onTransfer),
      // Последним: игроки получают уже окончательное состояние тика.
      interest,
    ];
  }

  addPlayer(player: Player): void {
    this.interest.sendToSelf(player, 'zoneEntered', {
      zoneId: this.zone.id,
      time: this.zone.now,
      self: player.toInfo(this.zone.now),
      progress: { level: player.level, xp: player.xp },
      inventory: player.inventory.toSlots(),
      gold: player.gold,
      quests: { ...player.quests },
    });
    this.zone.add(player);
    this.interest.look(player);
  }

  tick(now: number): void {
    this.zone.now = now;
    for (const system of this.systems) system.update();
  }
}
