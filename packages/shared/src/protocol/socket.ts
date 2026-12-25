import type { ArchetypeId } from '../archetypes';
import type { AbilitySlot, StatusId } from '../combat';
import type { EquipSlot, Equipment, InventorySlots, ItemId, WornItem } from '../items';
import type { Vec3 } from '../math';
import type { FishingEvent, NpcId, QuestId, QuestLog } from '../npcs';
import type { Progress } from '../progression';
import type { ZoneId } from '../world';

export type Locomotion = 'idle' | 'walk' | 'run' | 'airborne';

export interface ActiveStatus {
  status: StatusId;
  /** Секунды до окончания. */
  remaining: number;
}

/** Любое существо в мире. Игрок и моб для сети и рендера устроены одинаково. */
export interface ActorInfo {
  id: string;
  kind: 'player' | 'creature';
  archetypeId: ArchetypeId;
  /** Есть только у игроков: имена мобов — часть представления на клиенте. */
  name?: string;
  level: number;
  position: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  statuses: ActiveStatus[];
  /** Что надето — есть только у игроков. */
  equipment?: Equipment;
}

/** Компактная строка снапшота. В ней только то, что меняется каждый тик. */
export type ActorSnapshot = [
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  locomotion: Locomotion,
  aiming: 0 | 1,
];

export interface WorldSnapshot {
  /** Время сервера, мс. */
  time: number;
  /** Только существа в поле зрения получателя. */
  actors: ActorSnapshot[];
}

// === Клиент → сервер: только намерения, никаких «я попал» ===

export type EnterWorldError = 'notFound' | 'failed';

export interface EnterWorldRequest {
  characterId: string;
}

export type EnterWorldResponse = { ok: true } | { ok: false; error: EnterWorldError };

export interface MoveRequest {
  position: Vec3;
  yaw: number;
  locomotion: Locomotion;
  aiming: boolean;
}

export interface CastRequest {
  /** Номер применения, уникальный в пределах сессии игрока. */
  castId: number;
  slot: AbilitySlot;
  /** Номер взмаха в связке, если навык состоит из нескольких. */
  step?: number;
  yaw: number;
  /** Единичный вектор прицела. */
  direction: Vec3;
  /** Момент времени сервера, который игрок видел на экране, — для компенсации лага. */
  viewTime: number;
}

export interface CastResponse {
  accepted: boolean;
}

/** Что точим: предмет в ячейке сумки или прямо на себе. */
export type RefineTarget = { bag: number } | { worn: EquipSlot };

export interface ClientToServerEvents {
  enterWorld: (request: EnterWorldRequest, ack: (response: EnterWorldResponse) => void) => void;
  /** Ответ приходит, когда персонаж уже сохранён. */
  leaveWorld: (ack: (isSaved: true) => void) => void;
  move: (request: MoveRequest) => void;
  cast: (request: CastRequest, ack: (response: CastResponse) => void) => void;
  useItem: (request: { slot: number }) => void;
  /** Надеть предмет из ячейки; то, что было надето, вернётся в неё же. */
  equipItem: (request: { slot: number }) => void;
  unequipItem: (request: { slot: EquipSlot }) => void;
  refineItem: (request: { npcId: NpcId; target: RefineTarget }) => void;
  buyItem: (request: { npcId: NpcId; itemId: ItemId; quantity: number }) => void;
  /** Продать всю стопку из ячейки. */
  sellItem: (request: { npcId: NpcId; slot: number }) => void;
  acceptQuest: (request: { questId: QuestId }) => void;
  completeQuest: (request: { questId: QuestId }) => void;
  /** Закинуть удочку, а при поклёвке — подсечь. */
  fish: () => void;
  respawn: () => void;
}

// === Сервер → клиент ===

/** Вход в мир или переход в другую зону: клиент строит сцену заново. */
export interface ZoneEnteredEvent {
  zoneId: ZoneId;
  time: number;
  self: ActorInfo;
  progress: Progress;
  inventory: InventorySlots;
  gold: number;
  quests: QuestLog;
}

export interface AbilityCastEvent {
  actorId: string;
  castId: number;
  slot: AbilitySlot;
  step?: number;
  position: Vec3;
  yaw: number;
  direction: Vec3;
}

export interface ServerToClientEvents {
  zoneEntered: (event: ZoneEnteredEvent) => void;
  /** Тем же аккаунтом вошли в другом месте. */
  sessionReplaced: () => void;

  snapshot: (snapshot: WorldSnapshot) => void;
  /** Попали в поле зрения. */
  actorsEntered: (actors: ActorInfo[]) => void;
  /** Ушли из поля зрения, из зоны или стали невидимыми. */
  actorsLeft: (ids: string[]) => void;

  abilityCast: (event: AbilityCastEvent) => void;
  projectileHit: (event: { projectileId: string; position: Vec3; targetId?: string }) => void;
  /** `delta` < 0 — урон, > 0 — лечение. */
  healthChanged: (event: { id: string; hp: number; delta: number }) => void;
  statusesChanged: (event: { id: string; statuses: ActiveStatus[] }) => void;
  actorDied: (event: { id: string; killerId: string }) => void;
  actorRespawned: (event: { id: string; position: Vec3; hp: number }) => void;
  /** Кто-то переоделся: меняются вид и запас здоровья. */
  equipmentChanged: (event: {
    id: string;
    equipment: Equipment;
    hp: number;
    maxHp: number;
  }) => void;
  actorLeveledUp: (event: { id: string; level: number; hp: number; maxHp: number }) => void;

  // Личное — приходит только самому игроку.
  progressChanged: (progress: Progress) => void;
  inventoryChanged: (slots: InventorySlots) => void;
  goldChanged: (gold: number) => void;
  /** Чем кончилась заточка; `item` — предмет после неё. */
  refineFinished: (event: { item: WornItem; isSuccess: boolean }) => void;
  questsChanged: (quests: QuestLog) => void;
  fishingChanged: (event: FishingEvent) => void;
  /** Сервер не принял перемещение: вернуться в эту точку. */
  positionCorrected: (event: { position: Vec3 }) => void;
}

export type ServerEvent = keyof ServerToClientEvents;
export type ServerEventArgs<E extends ServerEvent> = Parameters<ServerToClientEvents[E]>;

export const getProjectileId = (actorId: string, castId: number): string => `${actorId}:${castId}`;
