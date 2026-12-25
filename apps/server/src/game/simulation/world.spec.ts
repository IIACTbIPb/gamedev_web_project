import {
  INTERPOLATION_DELAY_MS,
  INVENTORY_SIZE,
  TICK_MS,
  VIEW_RADIUS,
  ZONES,
  getCreature,
  getLevelMap,
  getNpc,
  isZoneId,
  xpToNextLevel,
  SWORD_ATTACK,
  type AbilitySlot,
  type CastRequest,
  type HeroId,
  type LevelDefinition,
  type NpcId,
  type ServerEvent,
  type ServerEventArgs,
  type SpawnerDefinition,
  type Vec3,
  type ZoneDefinition,
  MAX_REFINE,
  getBuyPrice,
  getRefineCost,
  getSellPrice,
  getStats,
  type RefineTarget,
} from '@game/shared';
import type { PlayerState } from './actors/player';
import type { Outbox } from './outbox';
import { World } from './world';
import { ZoneMemory } from './zone-memory';

const EMPTY_LEVEL: LevelDefinition = {
  bounds: { min: [-200, -200], max: [200, 200] },
  objects: [],
};

const ARENA: ZoneDefinition = {
  level: EMPTY_LEVEL,
  pvp: true,
  spawnPoint: { at: [0, 0], radius: 0 },
  spawners: [],
  portals: [],
  regions: [],
  fishingSpots: [],
};

const BANDIT: SpawnerDefinition = {
  id: 'bandit',
  creatureId: 'Bandit',
  level: 1,
  at: [0, 0],
  radius: 0,
  packs: 1,
  packSize: [1, 1],
  respawnSeconds: 10,
};

class RecordingOutbox implements Outbox {
  events: { to: string; event: ServerEvent; payload: unknown }[] = [];

  send<E extends ServerEvent>(
    sessionIds: readonly string[],
    event: E,
    ...[payload]: ServerEventArgs<E>
  ) {
    for (const to of sessionIds) this.events.push({ to, event, payload });
  }

  of<E extends ServerEvent>(to: string, event: E) {
    return this.events
      .filter((entry) => entry.to === to && entry.event === event)
      .map((entry) => entry.payload as ServerEventArgs<E>[0]);
  }
}

interface GameOptions {
  village?: Partial<ZoneDefinition>;
  camp?: Partial<ZoneDefinition>;
  memory?: ZoneMemory;
  /** Что выдаёт генератор случайностей: 0 — всегда удача. */
  luck?: number;
}

const createGame = ({ village, camp, memory, luck = 0 }: GameOptions = {}) => {
  const outbox = new RecordingOutbox();
  let now = 0;
  let castId = 0;
  const world = new World({
    outbox,
    zones: {
      village: { ...ARENA, ...village },
      banditCamp: { ...ARENA, ...camp },
    },
    memories: memory && { village: memory },
    random: () => luck,
    wallClock: () => now,
  });

  const advance = (ms: number) => {
    const end = now + ms;
    while (now < end) {
      now = Math.min(end, now + TICK_MS);
      world.tick(now);
    }
  };

  return {
    outbox,
    world,
    advance,
    now: () => now,
    enter: (
      id: string,
      classId: HeroId,
      position: Vec3 = { x: 0, y: 0, z: 0 },
      overrides: Partial<PlayerState> = {},
    ) => {
      world.enter(
        id,
        {
          characterId: id,
          name: id,
          classId,
          level: 1,
          xp: 0,
          hp: 1000,
          zoneId: 'village',
          position,
          yaw: 0,
          inventory: [],
          equipment: {},
          gold: 0,
          quests: {},
          ...overrides,
        },
        now,
      );
      return outbox.of(id, 'zoneEntered').at(-1)!.self.id;
    },
    move: (id: string, position: Vec3) =>
      world.move(
        id,
        { position, yaw: 0, locomotion: 'run', aiming: false },
        now,
      ),
    cast: (
      id: string,
      slot: AbilitySlot,
      {
        direction = { x: 0, y: 0, z: 1 },
        yaw = 0,
        viewTime = now,
        step,
      }: Partial<CastRequest> = {},
    ) =>
      world.cast(
        id,
        { castId: ++castId, slot, step, yaw, direction, viewTime },
        now,
      ),
  };
};

const at = (z: number, x = 0): Vec3 => ({ x, y: 0, z });

describe('World', () => {
  describe('ближний бой', () => {
    it('наносит урон цели перед атакующим в момент контакта, а не нажатия', () => {
      const game = createGame();
      game.enter('w', 'Swordsman');
      const rogue = game.enter('r', 'Rogue', at(2));
      game.advance(TICK_MS);

      expect(game.cast('w', 'primary')).toBe(true);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
      game.advance(350);
      expect(game.outbox.of('w', 'healthChanged')).toEqual([
        { id: rogue, hp: 85, delta: -35 },
      ]);
    });

    it('не достаёт цель за спиной и вне радиуса', () => {
      const game = createGame();
      game.enter('w', 'Swordsman');
      game.enter('behind', 'Rogue', at(-2));
      game.enter('far', 'Rogue', at(5));
      game.advance(TICK_MS);
      game.cast('w', 'primary');
      game.advance(500);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
    });

    it('попадает туда, где атакующий видел цель (компенсация лага)', () => {
      const hitsAfterEscape = (lag: number) => {
        const game = createGame();
        game.enter('w', 'Swordsman');
        game.enter('r', 'Rogue', at(2.5));
        game.advance(2000);
        game.cast('w', 'primary', { viewTime: game.now() - lag });
        game.advance(200);
        game.move('r', at(6));
        game.advance(150);
        return game.outbox.of('w', 'healthChanged').length;
      };
      expect(hitsAfterEscape(0)).toBe(0);
      expect(hitsAfterEscape(INTERPOLATION_DELAY_MS + 100)).toBe(1);
    });

    it('в мирной зоне игроки не ранят друг друга', () => {
      const game = createGame({ village: { pvp: false } });
      game.enter('w', 'Swordsman');
      game.enter('r', 'Rogue', at(2));
      game.cast('w', 'primary');
      game.advance(500);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
    });
  });

  describe('стрелы', () => {
    it('долетают до цели и сообщают о попадании', () => {
      const game = createGame();
      game.enter('a', 'Ranger');
      const warrior = game.enter('w', 'Swordsman', at(9));
      game.advance(TICK_MS);
      game.cast('a', 'primary');
      game.advance(500);
      expect(game.outbox.of('a', 'projectileHit')).toMatchObject([
        { targetId: warrior },
      ]);
      expect(game.outbox.of('w', 'healthChanged')).toMatchObject([
        { id: warrior, delta: -25 },
      ]);
    });

    it('останавливаются о стену между стрелком и целью', () => {
      const game = createGame({
        village: {
          level: {
            ...EMPTY_LEVEL,
            objects: [{ model: 'wall', at: [0, 6] }],
          },
        },
      });
      game.enter('a', 'Ranger');
      game.enter('w', 'Swordsman', at(10));
      game.advance(TICK_MS);
      game.cast('a', 'primary');
      game.advance(1000);
      expect(game.outbox.of('a', 'projectileHit')).toHaveLength(1);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
    });

    it('попадают в цель вплотную, хотя вылетают из точки за её спиной', () => {
      const game = createGame();
      game.enter('a', 'Ranger');
      game.enter('w', 'Swordsman', at(1));
      game.advance(TICK_MS);
      game.cast('a', 'primary');
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(1);
    });
  });

  describe('защита от читов', () => {
    it('не даёт применить навык на кулдауне или чужого класса', () => {
      const game = createGame();
      game.enter('w', 'Swordsman');
      expect(game.cast('w', 'skill2')).toBe(false);
      expect(game.cast('w', 'skill1')).toBe(true);
      game.advance(2000);
      expect(game.cast('w', 'skill1')).toBe(false);
      game.advance(6000);
      expect(game.cast('w', 'skill1')).toBe(true);
    });

    it('возвращает телепортировавшегося игрока назад', () => {
      const game = createGame();
      game.enter('w', 'Swordsman');
      game.advance(1000);
      game.move('w', at(40, 40));
      expect(game.outbox.of('w', 'positionCorrected')).toEqual([
        { position: at(0) },
      ]);
    });

    it('не пропускает сквозь стену', () => {
      const game = createGame({
        village: {
          level: {
            ...EMPTY_LEVEL,
            objects: [{ model: 'wall', at: [0, 3] }],
          },
        },
      });
      game.enter('w', 'Swordsman');
      game.advance(1000);
      game.move('w', at(6));
      expect(game.outbox.of('w', 'positionCorrected')).toHaveLength(1);
      game.move('w', at(0, 4));
      expect(game.outbox.of('w', 'positionCorrected')).toHaveLength(1);
    });

    it('допускает скорость ускорения, только пока оно действует', () => {
      const game = createGame();
      game.enter('a', 'Ranger');
      game.advance(1000);
      game.cast('a', 'skill1');
      let z = 0;
      const run = (seconds: number, speed: number) => {
        for (let i = 0; i < seconds * 20; i++) {
          game.advance(TICK_MS);
          z += speed / 20;
          game.move('a', at(z));
        }
      };
      run(9, 16);
      expect(game.outbox.of('a', 'positionCorrected')).toHaveLength(0);
      game.advance(3000);
      run(9, 16);
      expect(game.outbox.of('a', 'positionCorrected').length).toBeGreaterThan(
        0,
      );
    });
  });

  describe('поле зрения', () => {
    it('присылает только соседей и сообщает об их появлении и уходе', () => {
      const game = createGame();
      const a = game.enter('a', 'Ranger');
      const far = game.enter('far', 'Rogue', at(VIEW_RADIUS + 5));
      game.advance(TICK_MS);
      expect(game.outbox.of('a', 'actorsEntered')).toHaveLength(0);
      const seen = () =>
        game.outbox
          .of('a', 'snapshot')
          .at(-1)!
          .actors.map(([id]) => id);
      expect(seen()).toEqual([a]);

      game.advance(1000);
      game.move('far', at(VIEW_RADIUS - 2));
      game.advance(TICK_MS);
      expect(game.outbox.of('a', 'actorsEntered')).toMatchObject([
        [{ id: far, name: 'far' }],
      ]);
      expect(seen().sort()).toEqual([a, far].sort());

      game.world.leave('far');
      expect(game.outbox.of('a', 'actorsLeft')).toEqual([[far]]);
    });

    it('скрывает невидимку и показывает её до сообщения об ударе', () => {
      const game = createGame();
      game.enter('w', 'Swordsman', at(2));
      const rogue = game.enter('r', 'Rogue');
      game.advance(TICK_MS);
      game.cast('r', 'skill2');
      expect(game.outbox.of('w', 'actorsLeft')).toEqual([[rogue]]);
      game.outbox.events = [];

      game.cast('r', 'skill1');
      expect(
        game.outbox.events.filter(({ to }) => to === 'w').map((e) => e.event),
      ).toEqual(['actorsEntered', 'abilityCast']);
    });
  });

  describe('статусы', () => {
    it('кровотечение наносит урон раз в секунду и заканчивается', () => {
      const game = createGame({
        village: { spawners: [{ ...BANDIT, creatureId: 'BanditChief' }] },
      });
      const warrior = game.enter('w', 'Swordsman', at(2));
      game.advance(8000);
      const ticks = game.outbox
        .of('w', 'healthChanged')
        .filter(({ delta }) => delta === -4);
      expect(ticks).toHaveLength(5);
      expect(game.outbox.of('w', 'statusesChanged')).toMatchObject([
        { id: warrior, statuses: [{ status: 'bleeding', remaining: 5 }] },
        { id: warrior, statuses: [] },
      ]);
    });
  });

  describe('мобы', () => {
    it('мирные не нападают первыми, но вступаются за своих всей группой', () => {
      const game = createGame({
        village: {
          spawners: [{ ...BANDIT, creatureId: 'Wolf', packSize: [3, 3] }],
        },
      });
      const warrior = game.enter('w', 'Swordsman', at(2));
      game.advance(5000);
      const hitsOnWarrior = () =>
        game.outbox
          .of('w', 'healthChanged')
          .filter(({ id, delta }) => id === warrior && delta < 0);
      expect(hitsOnWarrior()).toHaveLength(0);

      // Бьём, пока не заденем хотя бы одного, и отходим от остальных.
      game.cast('w', 'primary', { yaw: Math.PI });
      game.advance(2000);
      const attackers = new Set(
        game.outbox
          .of('w', 'abilityCast')
          .filter(({ actorId }) => actorId !== warrior)
          .map(({ actorId }) => actorId),
      );
      expect(hitsOnWarrior().length).toBeGreaterThan(0);
      expect(attackers.size).toBe(3);
    });

    it('агрессивные нападают сами, а потеряв цель, возвращаются домой', () => {
      const game = createGame({
        village: { spawners: [{ ...BANDIT, creatureId: 'BanditChief' }] },
      });
      game.advance(TICK_MS);
      const warrior = game.enter('w', 'Swordsman', at(7));
      game.advance(3000);
      const hits = game.outbox
        .of('w', 'healthChanged')
        .filter(({ id }) => id === warrior);
      expect(hits.length).toBeGreaterThan(0);

      for (let z = 7; z < 46; z += 1.5) {
        game.move('w', at(z));
        game.advance(200);
      }
      game.advance(10_000);
      const bandit = game.outbox
        .of('w', 'snapshot')
        .at(-1)!
        .actors.find(([id]) => id !== warrior)!;
      expect(Math.hypot(bandit[1], bandit[3])).toBeLessThan(1);
    });

    const killBandit = (game: ReturnType<typeof createGame>) => {
      for (let i = 0; i < 4; i++) {
        game.cast('w', 'primary', { yaw: Math.PI });
        game.advance(700);
      }
    };

    it('дают опыт и добычу, а потом возрождаются', () => {
      const game = createGame({ village: { spawners: [BANDIT] } });
      const nearLevelUp = xpToNextLevel(1) - 10;
      const warrior = game.enter('w', 'Swordsman', at(2), { xp: nearLevelUp });
      game.advance(TICK_MS);
      killBandit(game);

      expect(game.outbox.of('w', 'actorDied')).toHaveLength(1);
      expect(game.outbox.of('w', 'progressChanged')).toEqual([
        { level: 2, xp: 24 },
      ]);
      expect(game.outbox.of('w', 'actorLeveledUp')).toEqual([
        { id: warrior, level: 2, hp: 275, maxHp: 275 },
      ]);
      expect(game.world.getState('w')!.inventory.slice(0, 2)).toEqual([
        { itemId: 'healthPotion', quantity: 1 },
        { itemId: 'banditBadge', quantity: 1 },
      ]);

      game.advance(10_000);
      expect(game.outbox.of('w', 'actorsEntered').flat()).toHaveLength(2);
    });

    it('босс помнит время возрождения после перезапуска сервера', () => {
      const memory = new ZoneMemory();
      const spawners = [{ ...BANDIT, persistent: true, respawnSeconds: 60 }];
      const before = createGame({ village: { spawners }, memory });
      before.enter('w', 'Swordsman', at(2));
      before.advance(TICK_MS);
      killBandit(before);
      const saved = Object.fromEntries(memory.takeChanges());
      expect(memory.takeChanges()).toEqual([]);

      const after = createGame({
        village: { spawners },
        memory: new ZoneMemory(saved),
      });
      after.enter('w', 'Swordsman', at(2));
      after.advance(30_000);
      expect(after.outbox.of('w', 'actorsEntered')).toHaveLength(0);
      after.advance(33_000);
      expect(after.outbox.of('w', 'actorsEntered')).toHaveLength(1);
    });
  });

  describe('мирное место', () => {
    const regions = [
      { id: 'village', isSafe: true, area: { center: [0, 0], radius: 5 } },
    ] as const;

    it('урона нет ни внутри, ни через границу', () => {
      const game = createGame({ village: { regions } });
      game.enter('w', 'Swordsman', at(4));
      game.enter('r', 'Rogue', at(6));
      game.advance(TICK_MS);
      game.cast('w', 'primary');
      game.cast('r', 'primary', { yaw: Math.PI });
      game.advance(1000);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
      expect(game.outbox.of('r', 'healthChanged')).toHaveLength(0);
    });

    it('мобы бросают погоню за тем, кто в нём укрылся', () => {
      const game = createGame({
        village: {
          regions,
          spawners: [{ ...BANDIT, creatureId: 'BanditChief', at: [0, 12] }],
        },
      });
      game.enter('w', 'Swordsman', at(4));
      game.advance(4000);
      expect(game.outbox.of('w', 'healthChanged')).toHaveLength(0);
    });
  });

  describe('NPC', () => {
    const near = (id: NpcId): Vec3 => {
      const [x, z] = getNpc(id).at;
      return { x: x + 1, y: 0, z };
    };

    it('торговец продаёт и покупает, но только рядом и по средствам', () => {
      const game = createGame();
      const state = () => game.world.getState('w')!;
      game.enter('w', 'Swordsman', near('apothecary'), {
        gold: 40,
        inventory: [{ itemId: 'wolfPelt', quantity: 2 }],
      });
      const buy = () =>
        game.world.buy('w', 'apothecary', 'healthPotion', 5, game.now());
      buy();
      // Зелье стоит 18: на пять монет не хватает, продаёт два.
      expect(state()).toMatchObject({ gold: 4 });
      expect(state().inventory[1]).toEqual({
        itemId: 'healthPotion',
        quantity: 2,
      });
      game.world.sell('w', 'apothecary', 0, game.now());
      expect(state()).toMatchObject({ gold: 30 });
      expect(state().inventory[0]).toBeNull();

      game.world.buy('w', 'apothecary', 'carp', 1, game.now());
      game.advance(1000);
      game.enter('w', 'Swordsman', at(0), { gold: 500 });
      buy();
      expect(state().gold).toBe(500);
    });

    it('задание: взять, набить счёт, сдать и получить награду один раз', () => {
      const game = createGame({
        village: {
          spawners: [
            { ...BANDIT, creatureId: 'WildDog', at: [...getNpc('elder').at] },
          ],
        },
      });
      const { x, z } = near('elder');
      game.enter('w', 'Swordsman', { x: x - 1, y: 0, z: z + 2 });
      const state = () => game.world.getState('w')!;
      game.world.acceptQuest('w', 'boarTusks', game.now());
      expect(state().quests).toEqual({});
      game.world.acceptQuest('w', 'strayDogs', game.now());

      for (let i = 0; i < 160 && state().quests.strayDogs!.progress < 6; i++) {
        game.cast('w', 'primary', { yaw: Math.PI });
        game.advance(700);
      }
      expect(state().quests.strayDogs).toEqual({ progress: 6, isDone: false });

      const { gold } = state();
      game.world.completeQuest('w', 'strayDogs', game.now());
      game.world.completeQuest('w', 'strayDogs', game.now());
      expect(state().quests.strayDogs!.isDone).toBe(true);
      expect(state().gold).toBe(gold + 40);
    });
  });

  describe('рыбалка', () => {
    const fishingSpots = [
      { at: [0, 0], radius: 3, water: [0, -8] },
    ] as const satisfies ZoneDefinition['fishingSpots'];

    it('подсечка во время поклёвки приносит рыбу, раньше — ничего', () => {
      const game = createGame({ village: { fishingSpots } });
      game.enter('w', 'Swordsman');
      const fish = () => game.world.fish('w', game.now());

      fish();
      game.advance(1000);
      fish();
      fish();
      game.advance(3100);
      fish();
      expect(game.outbox.of('w', 'fishingChanged')).toEqual([
        { phase: 'waiting' },
        { phase: 'done' },
        { phase: 'waiting' },
        { phase: 'bite' },
        { phase: 'done', caught: 'carp' },
      ]);
      expect(game.world.getState('w')!.inventory[0]).toEqual({
        itemId: 'carp',
        quantity: 1,
      });
    });

    it('срывается, если отойти, и невозможна вдали от воды', () => {
      const game = createGame({ village: { fishingSpots } });
      game.enter('w', 'Swordsman');
      game.world.fish('w', game.now());
      game.advance(500);
      game.move('w', at(2));
      game.advance(TICK_MS);
      expect(game.outbox.of('w', 'fishingChanged').at(-1)).toEqual({
        phase: 'done',
      });
      game.advance(1000);
      game.move('w', at(6));
      game.world.fish('w', game.now());
      expect(game.outbox.of('w', 'fishingChanged')).toHaveLength(2);
    });
  });

  describe('предметы', () => {
    it('зелье лечит, тратится и уходит на перезарядку', () => {
      const game = createGame();
      const warrior = game.enter('w', 'Swordsman', at(0), {
        hp: 100,
        inventory: [{ itemId: 'healthPotion', quantity: 3 }],
      });
      game.world.useItem('w', 0, game.now());
      game.world.useItem('w', 0, game.now());
      game.world.useItem('w', 5, game.now());
      expect(game.outbox.of('w', 'healthChanged')).toEqual([
        { id: warrior, hp: 160, delta: 60 },
      ]);
      expect(game.world.getState('w')!.inventory[0]).toEqual({
        itemId: 'healthPotion',
        quantity: 2,
      });
    });
  });

  describe('зоны', () => {
    it('портал переносит в другую зону, не сбрасывая перезарядку', () => {
      const game = createGame({
        village: {
          portals: [
            {
              id: 'p',
              at: [0, 5],
              radius: 1,
              to: { zoneId: 'banditCamp', at: [0, -3] },
            },
          ],
        },
      });
      const warrior = game.enter('w', 'Swordsman', at(1));
      const rogue = game.enter('r', 'Rogue');
      game.advance(1000);
      game.cast('w', 'skill1');
      game.advance(1000);
      game.move('w', at(5));
      game.advance(TICK_MS);

      expect(game.outbox.of('w', 'zoneEntered').at(-1)).toMatchObject({
        zoneId: 'banditCamp',
        self: { id: warrior, position: at(-3) },
      });
      expect(game.outbox.of('r', 'actorsLeft')).toEqual([[warrior]]);
      expect(rogue).not.toBe(warrior);
      expect(game.cast('w', 'skill1')).toBe(false);
      expect(game.world.getState('w')!.zoneId).toBe('banditCamp');
    });

    it('в описании мира порталы ведут внутрь карты и не зацикливают', () => {
      for (const { portals } of Object.values(ZONES)) {
        for (const { to } of portals) {
          expect(isZoneId(to.zoneId)).toBe(true);
          const target = ZONES[to.zoneId];
          const map = getLevelMap(target.level);
          expect(map.isOpen(map.onGround(to.at))).toBe(true);
          for (const portal of target.portals) {
            const distance = Math.hypot(
              portal.at[0] - to.at[0],
              portal.at[1] - to.at[1],
            );
            expect(distance).toBeGreaterThan(portal.radius + 1);
          }
        }
      }
    });
  });

  describe('смерть и возрождение', () => {
    it('возрождает только мёртвых', () => {
      const game = createGame();
      const warrior = game.enter('w', 'Swordsman');
      const rogue = game.enter('r', 'Rogue', at(2));
      game.advance(TICK_MS);

      game.world.respawn('r', game.now());
      expect(game.outbox.of('r', 'actorRespawned')).toHaveLength(0);

      for (let i = 0; i < 4; i++) {
        game.cast('w', 'primary');
        game.advance(700);
      }
      expect(game.outbox.of('r', 'actorDied')).toEqual([
        { id: rogue, killerId: warrior },
      ]);
      expect(game.cast('r', 'primary')).toBe(false);

      game.world.respawn('r', game.now());
      expect(game.outbox.of('r', 'actorRespawned')).toMatchObject([
        { id: rogue, hp: 120 },
      ]);
    });

    it('вышедший мёртвым возвращается живым, выживший — с тем же здоровьем', () => {
      const game = createGame();
      game.enter('dead', 'Rogue', at(0), { hp: 0 });
      game.enter('hurt', 'Rogue', at(0), { hp: 7 });
      expect(game.world.getState('dead')!.hp).toBe(120);
      expect(game.world.leave('hurt')!.hp).toBe(7);
      expect(game.world.leave('hurt')).toBeNull();
    });

    it('возвращает на карту провалившегося под неё', () => {
      const game = createGame();
      game.enter('w', 'Swordsman');
      game.move('w', { x: 0, y: -20, z: 0 });
      expect(game.outbox.of('w', 'positionCorrected')).toHaveLength(1);
    });
  });

  describe('снаряжение', () => {
    const armor = { itemId: 'warriorArmor10' as const, quantity: 1 };

    it('надевает доспех, меняет характеристики и показывает соседям', () => {
      const game = createGame();
      const warrior = game.enter('w', 'Warrior', at(0), {
        level: 10,
        inventory: [null, armor],
      });
      game.enter('other', 'Warrior', at(3));
      const before = game.outbox.of('w', 'zoneEntered')[0].self.maxHp;

      game.world.equip('w', 1, game.now());

      const [seen] = game.outbox.of('other', 'equipmentChanged');
      expect(seen).toMatchObject({
        id: warrior,
        equipment: { armor: { itemId: 'warriorArmor10', refine: 0 } },
        maxHp: before + 80,
      });
      expect(game.world.getState('w')).toMatchObject({
        equipment: { armor: { itemId: 'warriorArmor10', refine: 0 } },
      });
      expect(game.world.getState('w')!.inventory[1]).toBeNull();

      // Кто подошёл позже, видит доспех сразу.
      game.enter('late', 'Warrior', at(4));
      const infos = game.outbox.of('late', 'actorsEntered').flat();
      expect(infos.find(({ id }) => id === warrior)?.equipment).toEqual({
        armor: { itemId: 'warriorArmor10', refine: 0 },
      });
    });

    it('не даёт надеть раньше уровня, чужому классу и не снаряжение', () => {
      const game = createGame();
      const inventory = [armor, { itemId: 'carp' as const, quantity: 1 }];
      game.enter('young', 'Warrior', at(0), { level: 9, inventory });
      game.enter('stranger', 'Rogue', at(3), { level: 30, inventory });
      for (const id of ['young', 'stranger'])
        for (const slot of [0, 1, 5]) game.world.equip(id, slot, game.now());

      for (const id of ['young', 'stranger']) {
        expect(game.world.getState(id)!.equipment).toEqual({});
        expect(game.world.getState(id)!.inventory[0]).toEqual(armor);
      }
    });

    it('уменьшает урон, а снятый доспех возвращает в сумку', () => {
      const hit = (equipment: PlayerState['equipment']) => {
        const game = createGame();
        game.enter('w', 'Warrior', at(0), { level: 10, equipment });
        game.enter('s', 'Swordsman', at(2));
        game.cast('s', 'primary', { yaw: Math.PI });
        game.advance(1000);
        return game.outbox.of('w', 'healthChanged')[0].delta;
      };
      expect(
        hit({ armor: { itemId: 'warriorArmor10', refine: 0 } }),
      ).toBeGreaterThan(hit({}));

      const game = createGame();
      game.enter('w', 'Warrior', at(0), {
        level: 10,
        equipment: { armor: { itemId: 'warriorArmor10', refine: 0 } },
      });
      game.world.unequip('w', 'armor', game.now());
      const state = game.world.getState('w')!;
      expect(state.equipment).toEqual({});
      expect(state.inventory[0]).toEqual(armor);
    });

    describe('оружие', () => {
      const sword = { itemId: 'crimsonSword10' as const, quantity: 1 };

      it('подходит любому классу, но не раньше уровня', () => {
        const game = createGame();
        const inventory = [sword];
        game.enter('warrior', 'Warrior', at(0), { level: 10, inventory });
        game.enter('stranger', 'Rogue', at(3), { level: 10, inventory });
        game.enter('young', 'Warrior', at(6), { level: 9, inventory });
        for (const id of ['warrior', 'stranger', 'young'])
          game.world.equip(id, 0, game.now());

        const weapon = { itemId: 'crimsonSword10', refine: 0 };
        for (const id of ['warrior', 'stranger'])
          expect(game.world.getState(id)!.equipment).toEqual({ weapon });
        expect(game.world.getState('young')!.equipment).toEqual({});
      });

      it('следующий меч бьёт сильнее, но ждёт своего уровня', () => {
        const game = createGame();
        const inventory = [{ itemId: 'demonSword20' as const, quantity: 1 }];
        game.enter('young', 'Warrior', at(0), { level: 19, inventory });
        game.enter('grown', 'Warrior', at(3), { level: 20, inventory });
        for (const id of ['young', 'grown'])
          game.world.equip(id, 0, game.now());

        const weapon = { itemId: 'demonSword20' as const, refine: 0 };
        expect(game.world.getState('young')!.equipment).toEqual({});
        expect(game.world.getState('grown')!.equipment).toEqual({ weapon });
        const previous = { itemId: 'crimsonSword10' as const, refine: 0 };
        const power = (worn: PlayerState['equipment']['weapon']) =>
          getStats('Warrior', 20, [], { weapon: worn }).power;
        expect(power(weapon)).toBeGreaterThan(power(previous));
      });

      it('занимает своё место: доспех остаётся надетым', () => {
        const game = createGame();
        game.enter('w', 'Warrior', at(0), {
          level: 10,
          inventory: [armor, { ...sword, refine: 3 }],
        });
        game.world.equip('w', 0, game.now());
        game.world.equip('w', 1, game.now());
        expect(game.world.getState('w')!.equipment).toEqual({
          armor: { itemId: 'warriorArmor10', refine: 0 },
          weapon: { itemId: 'crimsonSword10', refine: 3 },
        });

        game.world.unequip('w', 'weapon', game.now());
        const state = game.world.getState('w')!;
        expect(state.equipment.weapon).toBeUndefined();
        expect(state.inventory[0]).toEqual({ ...sword, refine: 3 });
      });

      it('увеличивает урон, а заточенное — ещё сильнее', () => {
        const hit = (equipment: PlayerState['equipment']) => {
          const game = createGame();
          game.enter('w', 'Warrior', at(0), { level: 10, equipment });
          game.enter('s', 'Swordsman', at(2));
          game.cast('w', 'skill1');
          game.advance(1000);
          return -game.outbox.of('s', 'healthChanged')[0].delta;
        };
        const bare = hit({});
        const plain = hit({ weapon: { itemId: 'crimsonSword10', refine: 0 } });
        const best = hit({
          weapon: { itemId: 'crimsonSword10', refine: MAX_REFINE },
        });
        expect(plain / bare).toBeCloseTo(1.3, 1);
        expect(best / bare).toBeCloseTo(1.57, 1);
      });

      describe('связка взмахов', () => {
        const weapon = { itemId: 'crimsonSword10' as const, refine: 0 };
        const duel = (classId: HeroId = 'Warrior') => {
          const game = createGame();
          const overrides = { level: 10, equipment: { weapon } };
          game.enter('w', classId, at(0), overrides);
          const target = game.enter('s', 'Swordsman', at(2.5), { level: 30 });
          const hits = () => game.outbox.of('s', 'healthChanged').length;
          return { game, target, hits };
        };
        const swing = (game: ReturnType<typeof createGame>, step: number) => {
          const isAccepted = game.cast('w', 'primary', { step });
          game.advance(SWORD_ATTACK[step].castTime * 1000);
          return isAccepted;
        };

        it('проходит целиком и повторяется, каждый взмах ранит один раз', () => {
          const { game, hits } = duel();
          for (const round of [1, 2])
            SWORD_ATTACK.forEach((_, step) => {
              expect(swing(game, step)).toBe(true);
              expect(hits()).toBe((round - 1) * SWORD_ATTACK.length + step + 1);
            });
        });

        it('одинакова у всех классов, а соседи видят номер взмаха', () => {
          const { game } = duel('Rogue');
          SWORD_ATTACK.forEach((_, step) =>
            expect(swing(game, step)).toBe(true),
          );
          expect(
            game.outbox.of('s', 'abilityCast').map(({ step }) => step),
          ).toEqual([0, 1, 2, 3]);
        });

        it('не даёт перескочить к сильному взмаху или бить раньше времени', () => {
          const { game } = duel();
          expect(game.cast('w', 'primary', { step: 3 })).toBe(false);
          expect(game.cast('w', 'primary', { step: 0 })).toBe(true);
          expect(game.cast('w', 'primary', { step: 1 })).toBe(false);
          game.advance(SWORD_ATTACK[0].castTime * 1000);
          expect(game.cast('w', 'primary', { step: 3 })).toBe(false);
          expect(game.cast('w', 'primary', { step: 1 })).toBe(true);
        });

        it('после паузы начинается сначала', () => {
          const { game } = duel();
          swing(game, 0);
          game.advance(1000);
          expect(game.cast('w', 'primary', { step: 1 })).toBe(false);
          expect(game.cast('w', 'primary', { step: 0 })).toBe(true);
        });

        it('без оружия остаётся удар класса', () => {
          const game = createGame();
          game.enter('w', 'Warrior');
          expect(game.cast('w', 'primary')).toBe(true);
          game.advance(1000);
          expect(game.cast('w', 'primary', { step: 0 })).toBe(true);
        });
      });

      describe('волна клинка', () => {
        const weapon = { itemId: 'crimsonSword10' as const, refine: 0 };
        const enter = (options?: GameOptions) => {
          const game = createGame(options);
          game.enter('w', 'Warrior', at(0), {
            level: 10,
            equipment: { weapon },
          });
          return game;
        };
        const hurt = (game: ReturnType<typeof createGame>) =>
          game.outbox.of('w', 'healthChanged').map(({ id }) => id);

        it('без меча недоступна', () => {
          const game = enter();
          expect(game.cast('w', 'skill2')).toBe(true);
          game.enter('bare', 'Warrior', at(20), { level: 10 });
          expect(game.cast('bare', 'skill2')).toBe(false);
        });

        it('ранит всех перед героем по разу: ближних раньше дальних', () => {
          const game = enter();
          const near = game.enter('near', 'Swordsman', at(2), { level: 30 });
          const far = game.enter('far', 'Swordsman', at(7), { level: 30 });
          game.enter('behind', 'Swordsman', at(-2), { level: 30 });
          game.enter('beyond', 'Swordsman', at(9), { level: 30 });
          game.enter('aside', 'Swordsman', at(1, 5), { level: 30 });
          game.advance(TICK_MS);
          game.cast('w', 'skill2');
          // Пока герой копит энергию, никто не ранен.
          game.advance(950);
          expect(hurt(game)).toEqual([]);
          game.advance(50 + 170);
          expect(hurt(game)).toEqual([near]);
          game.advance(1000);
          expect(hurt(game)).toEqual([near, far]);
        });

        it('не проходит сквозь стену', () => {
          const game = enter({
            village: {
              level: {
                ...EMPTY_LEVEL,
                objects: [{ model: 'wall', at: [0, 3] }],
              },
            },
          });
          game.enter('s', 'Swordsman', at(6), { level: 30 });
          game.advance(TICK_MS);
          game.cast('w', 'skill2');
          game.advance(2500);
          expect(hurt(game)).toEqual([]);
        });
      });

      it('вихрь меча ранит всех вокруг по разу и едет вместе с героем', () => {
        const game = createGame();
        const weapon = { itemId: 'crimsonSword10' as const, refine: 0 };
        const level = 30;
        game.enter('w', 'Warrior', at(0), { level: 10, equipment: { weapon } });
        const front = game.enter('front', 'Swordsman', at(3), { level });
        const behind = game.enter('behind', 'Swordsman', at(-3), { level });
        const ahead = game.enter('ahead', 'Swordsman', at(5), { level });
        game.enter('far', 'Swordsman', at(8), { level });
        game.enter('bare', 'Warrior', at(40), { level: 10 });
        game.advance(2000);
        expect(game.cast('bare', 'skill3')).toBe(false);

        const hurt = () =>
          game.outbox.of('w', 'healthChanged').map(({ id }) => id);
        expect(game.cast('w', 'skill3')).toBe(true);
        game.advance(300);
        expect(hurt()).toEqual([]);
        game.advance(150);
        expect(hurt().sort()).toEqual([front, behind].sort());
        game.move('w', at(1.5));
        game.advance(1000);
        expect(hurt().sort()).toEqual([front, behind, ahead].sort());
      });

      describe('аура меча', () => {
        const weapon = { itemId: 'crimsonSword10' as const, refine: 0 };
        const enter = () => {
          const game = createGame();
          const overrides = { level: 10, equipment: { weapon } };
          game.enter('w', 'Warrior', at(0), overrides);
          game.enter('s', 'Swordsman', at(2.5), { level: 30 });
          const swing = () => {
            const before = game.outbox.of('s', 'healthChanged').length;
            game.cast('w', 'primary', { step: 0 });
            game.advance(1500);
            return -game.outbox.of('s', 'healthChanged')[before].delta;
          };
          const statuses = () =>
            game.outbox
              .of('w', 'statusesChanged')
              .at(-1)
              ?.statuses.map(({ status }) => status);
          return { game, swing, statuses };
        };

        it('усиливает удары на время, а потом гаснет', () => {
          const { game, swing, statuses } = enter();
          const plain = swing();
          expect(game.cast('w', 'skill4')).toBe(true);
          game.advance(1500);
          expect(statuses()).toEqual(['swordAura']);
          expect(swing() / plain).toBeCloseTo(1.3, 1);
          game.advance(40_000);
          expect(statuses()).toEqual([]);
          expect(swing()).toBe(plain);
        });

        it('пропадает вместе со снятым мечом, а без меча не включается', () => {
          const { game, statuses } = enter();
          game.cast('w', 'skill4');
          game.advance(1500);
          game.world.unequip('w', 'weapon', game.now());
          expect(statuses()).toEqual([]);
          game.advance(60_000);
          expect(game.cast('w', 'skill4')).toBe(false);
        });
      });

      it('продаётся у кузнеца', () => {
        const game = createGame();
        const [x, z] = getNpc('blacksmith').at;
        const gold = getBuyPrice('crimsonSword10');
        game.enter('buyer', 'Warrior', { x, y: 0, z }, { gold });
        game.world.buy('buyer', 'blacksmith', 'crimsonSword10', 1, game.now());
        const state = game.world.getState('buyer')!;
        expect(state.gold).toBe(0);
        expect(state.inventory[0]).toEqual(sword);
      });
    });

    it('продаётся у скупщика и выпадает с главаря бандитов', () => {
      const game = createGame({
        village: { spawners: [{ ...BANDIT, creatureId: 'BanditChief' }] },
      });
      const [x, z] = getNpc('furTrader').at;
      game.enter('buyer', 'Warrior', { x, y: 0, z }, { gold: 900 });
      const buy = () =>
        game.world.buy('buyer', 'furTrader', 'warriorArmor10', 1, game.now());
      buy();
      buy();
      const state = game.world.getState('buyer')!;
      expect(state.gold).toBe(0);
      expect(state.inventory.filter(Boolean)).toEqual([armor]);

      const { loot } = getCreature('BanditChief');
      expect(loot.map(({ itemId }) => itemId)).toContain('warriorArmor10');
    });

    it('не снимает доспех, если сумка полна', () => {
      const game = createGame();
      game.enter('w', 'Warrior', at(0), {
        level: 10,
        equipment: { armor: { itemId: 'warriorArmor10', refine: 0 } },
        inventory: Array.from({ length: INVENTORY_SIZE }, () => ({
          itemId: 'oldBoot' as const,
          quantity: 1,
        })),
      });
      game.world.unequip('w', 'armor', game.now());
      expect(game.world.getState('w')!.equipment).toEqual({
        armor: { itemId: 'warriorArmor10', refine: 0 },
      });
    });

    describe('заточка', () => {
      const [x, z] = getNpc('blacksmith').at;
      const smithy = { x, y: 0, z };
      const visit = (overrides: Partial<PlayerState>, luck = 0) => {
        const game = createGame({ luck });
        game.enter('w', 'Warrior', smithy, {
          level: 10,
          gold: 5000,
          ...overrides,
        });
        const refine = (target: RefineTarget) =>
          game.world.refine('w', 'blacksmith', target, game.now());
        return { game, refine, state: () => game.world.getState('w')! };
      };

      it('берёт плату, поднимает уровень и усиливает надетое', () => {
        const { game, refine, state } = visit({
          equipment: { armor: { itemId: 'warriorArmor10', refine: 0 } },
          inventory: [{ itemId: 'boarTusk', quantity: 4 }],
        });
        const before = game.outbox.of('w', 'zoneEntered')[0].self.maxHp;
        const cost = getRefineCost('warriorArmor10', 0)!;
        refine({ worn: 'armor' });

        expect(state().equipment.armor).toEqual({
          itemId: 'warriorArmor10',
          refine: 1,
        });
        expect(state().gold).toBe(5000 - cost.gold);
        expect(state().inventory[0]).toEqual({
          itemId: 'boarTusk',
          quantity: 1,
        });
        const [{ maxHp }] = game.outbox.of('w', 'equipmentChanged');
        expect(maxHp).toBe(before + 8);
        expect(game.outbox.of('w', 'refineFinished')).toEqual([
          { item: state().equipment.armor, isSuccess: true },
        ]);

        // На второй раз клыков уже не хватает.
        refine({ worn: 'armor' });
        expect(state().equipment.armor?.refine).toBe(1);
      });

      it('при неудаче забирает плату, но предмет и его уровень целы', () => {
        const { refine, state } = visit(
          {
            inventory: [
              { ...armor, refine: 8 },
              { itemId: 'tigerPelt', quantity: 10 },
            ],
          },
          0.99,
        );
        refine({ bag: 0 });
        expect(state().inventory[0]).toEqual({ ...armor, refine: 8 });
        expect(state().inventory[1]).toBeNull();
        expect(state().gold).toBeLessThan(5000);
      });

      it('не точит выше предела, вдали от кузнеца и не снаряжение', () => {
        const inventory = [
          { ...armor, refine: MAX_REFINE },
          { itemId: 'boarTusk' as const, quantity: 50 },
          armor,
        ];
        const near = visit({ inventory });
        near.refine({ bag: 0 });
        near.refine({ bag: 1 });
        near.refine({ bag: 7 });
        near.refine({ worn: 'armor' });
        expect(near.state().gold).toBe(5000);
        expect(near.state().inventory.slice(0, 3)).toEqual(inventory);

        const far = visit({ inventory, position: { x: x + 30, y: 0, z } });
        far.refine({ bag: 2 });
        expect(far.state().gold).toBe(5000);
        expect(far.state().inventory.slice(0, 3)).toEqual(inventory);
      });

      it('заточка не теряется, когда предмет снимают и надевают', () => {
        const { game, state } = visit({
          equipment: { armor: { itemId: 'warriorArmor10', refine: 7 } },
        });
        game.world.unequip('w', 'armor', game.now());
        expect(state().inventory[0]).toEqual({ ...armor, refine: 7 });
        game.world.equip('w', 0, game.now());
        expect(state().equipment.armor?.refine).toBe(7);
      });

      it('на перепродаже заточенного не заработать', () => {
        let spent = getBuyPrice('warriorArmor10');
        for (let refine = 0; refine < MAX_REFINE; refine++) {
          spent += getRefineCost('warriorArmor10', refine)!.gold;
          expect(getSellPrice({ ...armor, refine: refine + 1 })).toBeLessThan(
            spent,
          );
        }
      });
    });
  });
});
