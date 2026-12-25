import type { ClientToServerEvents, QuestId, ServerToClientEvents, Vec3 } from '@game/shared';
import type { Entity } from 'koota';
import type { Socket } from 'socket.io-client';
import { ITEM_VIEWS, getItemName } from '@/content/items';
import { QUEST_VIEWS } from '@/content/npcs';
import { getActorView } from '@/content/registry';
import { UI_SOUNDS } from '@/content/uiSounds';
import { audio } from '@/engine/audio/AudioEngine';
import { useGameStore } from '@/state';
import { getActorName } from '../actorName';
import { presentCast } from '../presentCast';
import { gameNow } from '../time';
import { vfx } from '../vfx';
import {
  Action,
  Body,
  Health,
  Identity,
  IsLocal,
  Level,
  Motion,
  Outfit,
  Position,
  Projectile,
  Snapshots,
  clearWorld,
  despawnActor,
  getActor,
  getLocalPlayer,
  isBusy,
  setStatuses,
  spawnActor,
  world,
} from '../world';
import { serverClock } from './serverClock';

/** Секунды реакции на удар. Она не мешает ни двигаться, ни бить в ответ. */
const HIT_REACTION = 0.3;

const pickRandom = <T>(items: readonly T[]): T | undefined =>
  items[Math.floor(Math.random() * items.length)];

const reactToHit = (entity: Entity): void => {
  const now = gameNow();
  if (entity.get(Motion)!.aiming || isBusy(entity, now)) return;
  entity.set(Action, {
    animation: pickRandom(getActorView(entity.get(Identity)!.archetypeId).reactions.hit),
    startedAt: now,
    until: now + HIT_REACTION,
    isLocking: false,
    hasTrail: false,
  });
};

const moveLocalPlayerTo = (position: Vec3): void => {
  const body = getLocalPlayer()?.get(Body);
  body?.setTranslation(position, true);
  body?.setLinvel({ x: 0, y: 0, z: 0 }, true);
};

/** Единственное место, где сообщения сервера превращаются в изменения мира. */
export const registerServerEvents = (
  socket: Socket<ServerToClientEvents, ClientToServerEvents>,
): void => {
  const store = useGameStore.getState;

  // --- Кто рядом ---

  socket.on('zoneEntered', ({ zoneId, time, self, progress, inventory, gold, quests }) => {
    clearWorld();
    serverClock.reset();
    serverClock.sync(time);
    spawnActor(self, true);
    const { equipment = {} } = self;
    store().enterZone({ zoneId, progress, inventory, equipment, gold, quests });
  });

  socket.on('actorsEntered', (actors) => {
    for (const actor of actors) spawnActor(actor, false);
  });
  socket.on('actorsLeft', (ids) => ids.forEach(despawnActor));

  socket.on('snapshot', ({ time, actors }) => {
    serverClock.sync(time);
    for (const snapshot of actors) getActor(snapshot[0])?.get(Snapshots)?.push(time, snapshot);
  });

  // --- Бой ---

  socket.on('abilityCast', (event) => {
    const entity = getActor(event.actorId);
    if (entity) presentCast(entity, event);
  });

  socket.on('projectileHit', ({ projectileId, position, targetId }) => {
    const entity = world
      .query(Projectile)
      .find((candidate) => candidate.get(Projectile)?.id === projectileId);
    const projectile = entity?.get(Projectile);
    if (!entity || !projectile) return;
    if (targetId) {
      entity.destroy();
      return;
    }
    projectile.position = position;
    projectile.stuck = true;
  });

  socket.on('healthChanged', ({ id, hp, delta }) => {
    const entity = getActor(id);
    if (!entity) return;
    entity.set(Health, { hp });
    // Свой урон виден по полоске здоровья: числа над головой закрывали бы обзор.
    if (delta > 0 || !entity.has(IsLocal)) vfx.showHealthChange(entity.get(Position)!, delta);
    if (delta < 0 && hp > 0) reactToHit(entity);
  });

  socket.on('statusesChanged', ({ id, statuses }) => {
    const entity = getActor(id);
    if (entity) setStatuses(entity, statuses);
  });

  socket.on('actorDied', ({ id, killerId }) => {
    const entity = getActor(id);
    if (!entity) return;
    const { reactions } = getActorView(entity.get(Identity)!.archetypeId);
    audio.play(reactions.deathSounds, entity.get(Position)!);
    if (entity.has(IsLocal)) {
      const killer = getActor(killerId);
      store().showDeath(killer ? getActorName(killer) : 'Неизвестный');
      audio.playUi(UI_SOUNDS.gameOver);
    }
  });

  socket.on('actorRespawned', ({ id, position, hp }) => {
    const entity = getActor(id);
    if (!entity) return;
    entity.set(Health, { hp });
    entity.set(Action, {
      animation: undefined,
      startedAt: 0,
      until: 0,
      isLocking: false,
      hasTrail: false,
    });
    if (entity.has(IsLocal)) {
      moveLocalPlayerTo(position);
      store().hideDeath();
    }
  });

  socket.on('actorLeveledUp', ({ id, level, hp, maxHp }) => {
    const entity = getActor(id);
    entity?.set(Level, { value: level });
    entity?.set(Health, { hp, maxHp });
  });

  socket.on('equipmentChanged', ({ id, equipment, hp, maxHp }) => {
    const entity = getActor(id);
    entity?.set(Outfit, { equipment });
    entity?.set(Health, { hp, maxHp });
    if (entity?.has(IsLocal)) store().setEquipment(equipment);
  });

  // --- Личное ---

  socket.on('progressChanged', (progress) => store().setProgress(progress));
  socket.on('inventoryChanged', (inventory) => store().setInventory(inventory));
  socket.on('goldChanged', (gold) => {
    const earned = gold - store().gold;
    if (earned > 0) store().showNotice(`+${earned} монет`);
    store().setGold(gold);
  });
  socket.on('refineFinished', ({ item: { itemId, refine }, isSuccess }) =>
    store().showNotice(
      isSuccess
        ? `Заточка удалась: ${getItemName(itemId, refine)}`
        : `Не вышло. ${getItemName(itemId, refine)} цел, материалы пропали`,
    ),
  );
  socket.on('questsChanged', (quests) => {
    const before = store().quests;
    for (const [id, state] of Object.entries(quests))
      if (state.isDone && !before[id as QuestId]?.isDone)
        store().showNotice(`Задание выполнено: ${QUEST_VIEWS[id as QuestId].title}`);
    store().setQuests(quests);
  });
  socket.on('fishingChanged', (event) => {
    store().setFishing(event.phase === 'done' ? null : event.phase);
    if (event.phase === 'done')
      store().showNotice(event.caught ? `Поймано: ${ITEM_VIEWS[event.caught].name}` : 'Сорвалось…');
  });
  socket.on('positionCorrected', ({ position }) => moveLocalPlayerTo(position));
};
