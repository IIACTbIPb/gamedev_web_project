import { lerpVec3, type Vec3 } from '@game/shared';

const HISTORY_MS = 1000;

/** Недавние позиции существа, чтобы проверять удары по тому, что видел атакующий. */
export class PositionHistory {
  private samples: { time: number; position: Vec3 }[] = [];

  record(time: number, position: Vec3): void {
    this.samples.push({ time, position });
    while (this.samples[0].time < time - HISTORY_MS) this.samples.shift();
  }

  reset(): void {
    this.samples = [];
  }

  /** Позиция в момент `time`; если истории не хватает — `fallback`. */
  at(time: number, fallback: Vec3): Vec3 {
    for (let i = this.samples.length - 1; i >= 0; i--) {
      const older = this.samples[i];
      if (older.time > time) continue;
      const newer = this.samples[i + 1];
      if (!newer) return fallback;
      return lerpVec3(
        older.position,
        newer.position,
        (time - older.time) / (newer.time - older.time),
      );
    }
    return this.samples[0]?.position ?? fallback;
  }
}
