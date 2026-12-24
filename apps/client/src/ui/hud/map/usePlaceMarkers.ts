import { useMemo } from 'react';
import { getPlaceMarkers, type MapMarker } from '@/game/map/markers';
import { useGameStore } from '@/state';

/** Жители, переходы и места для рыбалки текущей зоны. */
export const usePlaceMarkers = (): readonly MapMarker[] => {
  const zoneId = useGameStore((state) => state.zoneId);
  const quests = useGameStore((state) => state.quests);
  const inventory = useGameStore((state) => state.inventory);
  return useMemo(() => getPlaceMarkers(zoneId, quests, inventory), [zoneId, quests, inventory]);
};
