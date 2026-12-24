import type {
  CastRequest,
  EquipSlot,
  ItemId,
  MoveRequest,
  NpcId,
  QuestId,
  RefineTarget,
} from '@game/shared';
import { audio } from '@/engine/audio/AudioEngine';
import { useGameStore, useSessionStore } from '@/state';
import { clearWorld } from '../world';
import { registerServerEvents } from './serverEvents';
import { socket } from './socket';

const ACK_TIMEOUT_MS = 5000;

/** Кем играем. Пока не null, после обрыва связи возвращаемся в мир сами. */
let activeCharacterId: string | null = null;

const closeSession = (notice?: string): void => {
  activeCharacterId = null;
  socket.disconnect();
  clearWorld();
  useGameStore.getState().leaveWorld(notice);
};

/** Сам мир придёт событием zoneEntered. */
const enterWorld = async (): Promise<void> => {
  const characterId = activeCharacterId;
  if (!characterId) return;
  try {
    const response = await socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck('enterWorld', { characterId });
    if (!response.ok && activeCharacterId === characterId)
      closeSession(response.error === 'notFound' ? 'Персонаж не найден' : 'Не удалось войти в мир');
  } catch {
    // Обрыв во время входа: сокет переподключится и попробует снова. Молчание — отказ.
    if (socket.connected && activeCharacterId === characterId) closeSession('Сервер не отвечает');
  }
};

registerServerEvents(socket);
socket.on('connect', () => void enterWorld());
socket.on('disconnect', clearWorld);
socket.on('sessionReplaced', () => closeSession('Вы вошли в игру с другого устройства'));
socket.on('connect_error', ({ message }) => {
  if (message !== 'unauthorized') {
    if (!useGameStore.getState().isInWorld) closeSession('Сервер недоступен');
    return;
  }
  closeSession('Нужно войти заново');
  useSessionStore.getState().signOut();
});

export const session = {
  enter(characterId: string): void {
    activeCharacterId = characterId;
    useGameStore.getState().setNotice(null);
    audio.unlock();
    if (socket.connected) void enterWorld();
    else socket.connect();
  },

  /** Ждёт сохранения, чтобы список персонажей сразу показал свежий прогресс. */
  async leave(): Promise<void> {
    activeCharacterId = null;
    try {
      if (socket.connected) await socket.timeout(ACK_TIMEOUT_MS).emitWithAck('leaveWorld');
    } catch {
      // Сервер сохранит персонажа и сам, когда соединение закроется.
    }
    closeSession();
  },

  /** volatile: без связи перемещения не копятся, чтобы не «прокрутиться» после реконнекта. */
  move(request: MoveRequest): void {
    socket.volatile.emit('move', request);
  },

  async cast(request: CastRequest): Promise<boolean> {
    try {
      const { accepted } = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck('cast', request);
      return accepted;
    } catch {
      return false;
    }
  },

  useItem(slot: number): void {
    socket.volatile.emit('useItem', { slot });
  },

  equipItem(slot: number): void {
    socket.volatile.emit('equipItem', { slot });
  },

  unequipItem(slot: EquipSlot): void {
    socket.volatile.emit('unequipItem', { slot });
  },

  refineItem(npcId: NpcId, target: RefineTarget): void {
    socket.volatile.emit('refineItem', { npcId, target });
  },

  buyItem(npcId: NpcId, itemId: ItemId, quantity: number): void {
    socket.volatile.emit('buyItem', { npcId, itemId, quantity });
  },

  sellItem(npcId: NpcId, slot: number): void {
    socket.volatile.emit('sellItem', { npcId, slot });
  },

  acceptQuest(questId: QuestId): void {
    socket.emit('acceptQuest', { questId });
  },

  completeQuest(questId: QuestId): void {
    socket.emit('completeQuest', { questId });
  },

  fish(): void {
    socket.volatile.emit('fish');
  },

  respawn(): void {
    socket.emit('respawn');
  },
};
