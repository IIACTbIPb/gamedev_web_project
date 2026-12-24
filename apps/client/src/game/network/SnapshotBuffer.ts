import { lerp, type Locomotion, type ActorSnapshot } from '@game/shared';
import { lerpAngle } from '@/engine/math';

interface Sample {
  time: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  locomotion: Locomotion;
  aiming: 0 | 1;
}

export interface InterpolatedState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  locomotion: Locomotion;
  aiming: boolean;
}

const MAX_SAMPLES = 20;
/** Скачок больше этого — телепорт (возрождение), его не сглаживаем. */
const TELEPORT_DISTANCE = 4;

/** Хранит последние снапшоты чужого существа и отдаёт плавное состояние между ними. */
export class SnapshotBuffer {
  private samples: Sample[] = [];

  push(time: number, [, x, y, z, yaw, locomotion, aiming]: ActorSnapshot): void {
    const last = this.samples.at(-1);
    if (last && time <= last.time) return;
    if (last && Math.hypot(x - last.x, y - last.y, z - last.z) > TELEPORT_DISTANCE) {
      this.samples = [];
    }
    this.samples.push({ time, x, y, z, yaw, locomotion, aiming });
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
  }

  sample(time: number): InterpolatedState | null {
    if (this.samples.length === 0) return null;

    let index = this.samples.length - 1;
    while (index > 0 && this.samples[index].time > time) index--;
    const from = this.samples[index];
    const to = this.samples[index + 1] ?? from;
    const span = to.time - from.time;
    const t = span > 0 ? Math.min(1, Math.max(0, (time - from.time) / span)) : 0;

    return {
      x: lerp(from.x, to.x, t),
      y: lerp(from.y, to.y, t),
      z: lerp(from.z, to.z, t),
      yaw: lerpAngle(from.yaw, to.yaw, t),
      locomotion: from.locomotion,
      aiming: from.aiming === 1,
    };
  }
}
