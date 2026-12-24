import {
  ACTOR_CAPSULE,
  MAX_IMPULSE_SPEED,
  VOID_Y,
  horizontalDistance,
  type MoveRequest,
  type Vec3,
} from '@game/shared';
import type { Player } from '../actors/player';
import type { Zone } from '../zone';
import type { InterestSystem } from './interest.system';
import type { System } from './system';

/** Запас на просадку связи: столько секунд движения может прийти одним пакетом. */
const MOVE_BUDGET_SECONDS = 1;
/** Клиент узнаёт об окончании ускорения чуть позже сервера. */
const SPEED_GRACE_MS = 300;

/** Настолько ноги могут уйти под землю из-за погрешности физики на склоне. */
const MAX_SINK = 1;

const toCapsuleCenter = ({ x, y, z }: Vec3): Vec3 => ({
  x,
  y: y + ACTOR_CAPSULE.centerY,
  z,
});

/**
 * Принимает перемещения игроков. Двигает героя клиент, а сервер проверяет, что так
 * можно было успеть, что по дороге не было стены и что там есть на чём стоять.
 */
export class MovementSystem implements System {
  /** Недавняя скорость: её прощаем ещё SPEED_GRACE_MS после окончания статуса. */
  private readonly recentSpeed = new WeakMap<
    Player,
    { speed: number; until: number }
  >();

  constructor(
    private readonly zone: Zone,
    private readonly interest: InterestSystem,
  ) {}

  /** Записывает, где кто стоял, — для компенсации лага. */
  update(): void {
    const { now, actors, players } = this.zone;
    for (const actor of actors.values())
      actor.history.record(now, actor.position);
    for (const player of players.values()) this.rememberSpeed(player);
  }

  move(player: Player, request: MoveRequest): void {
    if (!player.isAlive) return;
    const { position, yaw, locomotion, aiming } = request;

    if (position.y < VOID_Y) {
      this.teleport(player, this.zone.randomSpawnPoint());
      return;
    }
    if (
      !this.spendBudget(player, position) ||
      this.isBlocked(player, position)
    ) {
      this.interest.sendToSelf(player, 'positionCorrected', {
        position: player.position,
      });
      return;
    }
    this.zone.place(player, position);
    player.yaw = yaw;
    player.locomotion = locomotion;
    player.aiming = aiming;
  }

  teleport(player: Player, position: Vec3): void {
    this.zone.teleport(player, position);
    this.interest.sendToSelf(player, 'positionCorrected', { position });
  }

  private spendBudget(player: Player, next: Vec3): boolean {
    const { now } = this.zone;
    const maxSpeed = this.getAllowedSpeed(player) + MAX_IMPULSE_SPEED;
    const earned = (maxSpeed * (now - player.movedAt)) / 1000;
    player.movedAt = now;
    player.moveBudget = Math.min(
      maxSpeed * MOVE_BUDGET_SECONDS,
      player.moveBudget + earned,
    );
    const distance = horizontalDistance(player.position, next);
    if (distance > player.moveBudget) return false;
    player.moveBudget -= distance;
    return true;
  }

  /**
   * Центр капсулы честного игрока не подходит к стене ближе её радиуса, поэтому
   * пересечь препятствие он не может. Тех, кто уже внутри, выпускаем.
   */
  private isBlocked(player: Player, next: Vec3): boolean {
    const { map } = this.zone;
    const { x, z } = player.position;
    if (!map.canStand(next.x, next.z) && map.canStand(x, z)) return true;
    if (next.y < map.getGroundHeight(next.x, next.z, next.y) - MAX_SINK)
      return true;
    const hitAt = map.trace(
      toCapsuleCenter(player.position),
      toCapsuleCenter(next),
    );
    return hitAt !== null && hitAt > 0;
  }

  private rememberSpeed(player: Player): void {
    const { now } = this.zone;
    const { moveSpeed } = player.stats;
    const recent = this.recentSpeed.get(player);
    if (!recent || moveSpeed >= recent.speed || now > recent.until)
      this.recentSpeed.set(player, {
        speed: moveSpeed,
        until: now + SPEED_GRACE_MS,
      });
  }

  private getAllowedSpeed(player: Player): number {
    const recent = this.recentSpeed.get(player);
    const base = player.stats.moveSpeed;
    return recent && this.zone.now <= recent.until
      ? Math.max(base, recent.speed)
      : base;
  }
}
