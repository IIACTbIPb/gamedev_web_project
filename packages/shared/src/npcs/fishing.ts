import type { ItemId } from '../items';
import type { Vec3 } from '../math';
import { ZONES, type FishingSpot, type ZoneId } from '../world';

/** Сколько ждать поклёвки, секунды. */
export const BITE_DELAY = { min: 3, max: 9 } as const;
/** Сколько секунд рыба держится на крючке. */
export const BITE_WINDOW = 1.6;
/** Шаг в сторону дальше этого срывает рыбалку, метры. */
export const FISHING_LEASH = 1.5;
export const FISHING_XP = 6;

/** Что попадается; вероятность пропорциональна весу. */
export const CATCHES: readonly { itemId: ItemId; weight: number }[] = [
  { itemId: 'carp', weight: 60 },
  { itemId: 'catfish', weight: 26 },
  { itemId: 'oldBoot', weight: 10 },
  { itemId: 'goldenKoi', weight: 4 },
];

export type FishingEvent =
  | { phase: 'waiting' }
  | { phase: 'bite' }
  /** `caught` нет — сорвалась или рано потянули. */
  | { phase: 'done'; caught?: ItemId };

export const findFishingSpot = (zoneId: ZoneId, { x, z }: Vec3): FishingSpot | undefined =>
  ZONES[zoneId].fishingSpots.find(({ at, radius }) => Math.hypot(at[0] - x, at[1] - z) <= radius);
