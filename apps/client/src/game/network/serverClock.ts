import { INTERPOLATION_DELAY_MS } from '@game/shared';

/** Как быстро верим, что задержка сети выросла, а не просто дрогнула. */
const DRIFT_RATE = 0.02;

let offset: number | null = null;

/** Оценка часов сервера по времени снапшотов. */
export const serverClock = {
  sync(serverTime: number): void {
    const candidate = serverTime - performance.now();
    // Самый быстрый пакет точнее всего показывает разницу часов, медленные — только задержку.
    if (offset === null || candidate > offset) offset = candidate;
    else offset += (candidate - offset) * DRIFT_RATE;
  },
  reset(): void {
    offset = null;
  },
  /** Момент сервера, который сейчас показан на экране. */
  renderTime: (): number => performance.now() + (offset ?? 0) - INTERPOLATION_DELAY_MS,
};
