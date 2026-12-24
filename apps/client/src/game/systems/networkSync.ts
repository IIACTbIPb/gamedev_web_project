import { TICK_MS, type MoveRequest } from '@game/shared';
import { session } from '../network/session';
import type { System } from '../context';
import { Body, Health, Motion, getLocalPlayer } from '../world';

const POSITION_EPSILON = 0.01;
const YAW_EPSILON = 0.01;

let sinceLastSend = 0;
let lastSent: MoveRequest | null = null;

const hasChanged = (next: MoveRequest, previous: MoveRequest | null): boolean =>
  !previous ||
  Math.abs(next.position.x - previous.position.x) > POSITION_EPSILON ||
  Math.abs(next.position.y - previous.position.y) > POSITION_EPSILON ||
  Math.abs(next.position.z - previous.position.z) > POSITION_EPSILON ||
  Math.abs(next.yaw - previous.yaw) > YAW_EPSILON ||
  next.locomotion !== previous.locomotion ||
  next.aiming !== previous.aiming;

/** Отправляет серверу состояние своего персонажа с частотой его тиков. */
export const networkSyncSystem: System = ({ delta }) => {
  sinceLastSend += delta * 1000;
  if (sinceLastSend < TICK_MS) return;
  sinceLastSend %= TICK_MS;

  const entity = getLocalPlayer();
  const body = entity?.get(Body);
  if (!entity || !body || entity.get(Health)!.hp <= 0) {
    lastSent = null;
    return;
  }

  const { x, y, z } = body.translation();
  const { yaw, locomotion, aiming } = entity.get(Motion)!;
  const request: MoveRequest = { position: { x, y, z }, yaw, locomotion, aiming };
  if (!hasChanged(request, lastSent)) return;
  session.move(request);
  lastSent = request;
};
