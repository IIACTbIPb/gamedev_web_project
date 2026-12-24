import { ZONES, getLevelMap } from '@game/shared';
import { useGameStore } from '@/state';
import { Grass } from './Grass';
import { LevelObjects } from './LevelObjects';
import { Portals } from './Portals';
import { Snow } from './Snow';
import { Terrain } from './Terrain';
import { Water } from './Water';

/** Сцена текущей зоны. Строится по той же карте, по которой сервер считает столкновения. */
export const Level = () => {
  const zoneId = useGameStore((state) => state.zoneId);
  const { level, portals, regions } = ZONES[zoneId];
  const map = getLevelMap(level);
  return (
    <group key={zoneId}>
      <Terrain map={map} regions={regions} />
      <LevelObjects map={map} />
      {map.terrain && <Water terrain={map.terrain} />}
      {map.terrain && <Grass map={map} terrain={map.terrain} regions={regions} />}
      {map.terrain?.isSnowy && <Snow map={map} terrain={map.terrain} />}
      <Portals portals={portals} map={map} />
    </group>
  );
};
