import { ZONES, getLevelMap, type LevelMap } from '@game/shared';
import { useGameStore } from '@/state';

/** Карта зоны, в которой сейчас игрок: рельеф, препятствия, где можно стоять. */
export const getCurrentMap = (): LevelMap =>
  getLevelMap(ZONES[useGameStore.getState().zoneId].level);
