import {
  getStatus,
  type ActiveStatus,
  type ActorInfo,
  type ArchetypeId,
  type Equipment,
  type Locomotion,
  type StatusId,
  type Vec3,
} from '@game/shared';
import type { RapierRigidBody } from '@react-three/rapier';
import { createWorld, trait, type Entity } from 'koota';
import { Vector3, type Object3D } from 'three';
import type { EffectDefinition } from '@/engine/vfx/types';
import { SnapshotBuffer } from './network/SnapshotBuffer';
import { gameNow } from './time';

export const world = createWorld();

// === Компоненты (traits). Игрок и моб отличаются только их набором ===

export const Identity = trait(() => ({
  id: '',
  kind: 'player' as ActorInfo['kind'],
  archetypeId: 'Warrior' as ArchetypeId,
  /** Пусто у мобов: их имя берётся из представления. */
  name: '',
}));
/** Персонаж, которым управляет этот клиент. */
export const IsLocal = trait();
export const Level = trait({ value: 1 });
/** Что надето: от этого зависят вид и характеристики. */
export const Outfit = trait(() => ({ equipment: {} as Equipment }));
export const Health = trait({ hp: 0, maxHp: 0 });
/** Позиция ног на экране: у локального игрока — из физики, у остальных — из снапшотов. */
export const Position = trait(() => new Vector3());
export const Motion = trait(() => ({
  yaw: 0,
  locomotion: 'idle' as Locomotion,
  aiming: false,
}));
/** Действующие статусы и время их окончания, секунды игрового времени. */
export const Statuses = trait(() => new Map<StatusId, number>());
/** Текущее действие: анимация навыка или реакция на удар. */
export const Action = trait(() => ({
  animation: undefined as string | undefined,
  startedAt: 0,
  until: 0,
  /** Навык не даёт двигаться и начать другой; реакция на удар — даёт. */
  isLocking: false,
  /** За клинком тянется след. */
  hasTrail: false,
}));
/** Эффекты начатого навыка: накопление — сразу, удар — в момент контакта, а не нажатия. */
export const PendingEffects = trait(() => ({
  queue: [] as { at: number; effect: EffectDefinition }[],
  /** Заточка оружия в начале каста. */
  refine: 0,
}));
/** Где оставлен прошлый след и какой ногой: 1 или −1. */
export const Steps = trait(() => ({ x: 0, z: 0, side: 1 }));
export const Snapshots = trait(() => new SnapshotBuffer());
export const Body = trait(() => null as unknown as RapierRigidBody);
export const Avatar = trait(() => null as unknown as Object3D);

export const Projectile = trait(() => ({
  id: '',
  origin: { x: 0, y: 0, z: 0 } as Vec3,
  velocity: { x: 0, y: 0, z: 0 } as Vec3,
  position: { x: 0, y: 0, z: 0 } as Vec3,
  bornAt: 0,
  expiresAt: 0,
  heading: new Vector3(0, 0, 1),
  /** Воткнулся и больше не летит. */
  stuck: false,
}));

// === Чтение состояния ===

export const isBusy = (entity: Entity, now: number): boolean => {
  const { until, isLocking } = entity.get(Action)!;
  return isLocking && until > now;
};

export const getActiveStatuses = (entity: Entity, now: number): StatusId[] =>
  [...entity.get(Statuses)!].filter(([, until]) => until > now).map(([status]) => status);

export const isHidden = (entity: Entity, now: number): boolean =>
  getActiveStatuses(entity, now).some((status) => getStatus(status).hidden);

export const setStatuses = (entity: Entity, statuses: readonly ActiveStatus[]): void => {
  const now = gameNow();
  entity.set(Statuses, new Map(statuses.map(({ status, remaining }) => [status, now + remaining])));
};

// === Жизненный цикл ===

const actorsById = new Map<string, Entity>();

export const getActor = (id: string): Entity | undefined => actorsById.get(id);

export const getLocalPlayer = (): Entity | undefined => world.queryFirst(IsLocal);

export const despawnActor = (id: string): void => {
  actorsById.get(id)?.destroy();
  actorsById.delete(id);
};

export const spawnActor = (info: ActorInfo, isLocal: boolean): void => {
  const {
    id,
    kind,
    archetypeId,
    name = '',
    level,
    position,
    yaw,
    hp,
    maxHp,
    statuses,
    equipment = {},
  } = info;
  despawnActor(id);
  const entity = world.spawn(
    Identity({ id, kind, archetypeId, name }),
    Level({ value: level }),
    Health({ hp, maxHp }),
    Outfit({ equipment }),
    Position(new Vector3(position.x, position.y, position.z)),
    Motion({ yaw, locomotion: 'idle', aiming: false }),
    Statuses,
    Action,
    Steps({ x: position.x, z: position.z, side: 1 }),
  );
  setStatuses(entity, statuses);
  entity.add(isLocal ? IsLocal : Snapshots);
  actorsById.set(id, entity);
};

export const clearWorld = (): void => {
  for (const id of [...actorsById.keys()]) despawnActor(id);
  for (const entity of world.query(Projectile)) entity.destroy();
};
