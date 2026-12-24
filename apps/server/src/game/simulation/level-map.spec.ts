import {
  NPC_IDS,
  ZONES,
  ZONE_IDS,
  findRegion,
  getLevelMap,
  getNpc,
  type LevelMap,
  type Point,
} from '@game/shared';

const village = getLevelMap(ZONES.village.level);

/** Шаг проверки: реже ширины самого узкого прохода нельзя. */
const STEP = 1.5;
const toKey = (column: number, row: number) =>
  (column + 1000) * 4096 + row + 1000;

/** Куда можно дойти пешком от точки входа; ответ — есть ли путь почти до самой точки. */
const createWalker = (map: LevelMap, [startX, startZ]: Point) => {
  const isFree = (column: number, row: number) => {
    const x = column * STEP;
    const z = row * STEP;
    return (
      map.canStand(x, z) && map.isOpen({ x, y: map.getGroundHeight(x, z), z })
    );
  };
  const start = [Math.round(startX / STEP), Math.round(startZ / STEP)] as const;
  const visited = new Set([toKey(...start)]);
  const queue: (readonly [number, number])[] = [start];
  for (let i = 0; i < queue.length; i++) {
    const [column, row] = queue[i];
    for (const next of [
      [column + 1, row],
      [column - 1, row],
      [column, row + 1],
      [column, row - 1],
    ] as const) {
      const key = toKey(...next);
      if (visited.has(key) || !isFree(...next)) continue;
      visited.add(key);
      queue.push(next);
    }
  }
  return ([x, z]: Point): boolean =>
    [-1, 0, 1].some((dx) =>
      [-1, 0, 1].some((dz) =>
        visited.has(
          toKey(Math.round(x / STEP) + dx, Math.round(z / STEP) + dz),
        ),
      ),
    );
};

const walkers = Object.fromEntries(
  ZONE_IDS.map((id) => {
    const { level, spawnPoint } = ZONES[id];
    return [id, createWalker(getLevelMap(level), spawnPoint.at)];
  }),
);

describe('Карты', () => {
  it.each(ZONE_IDS)('%s: пешком доступны порталы и все мобы', (id) => {
    const { portals, spawners } = ZONES[id];
    for (const { id: place, at } of [...portals, ...spawners])
      expect([place, walkers[id](at)]).toEqual([place, true]);
  });

  it('у каждого портала стоят врата, а выход из них — на свободном месте', () => {
    for (const { level, portals } of Object.values(ZONES)) {
      const map = getLevelMap(level);
      for (const { id, at, to } of portals) {
        const gate = level.objects.find(
          (object) =>
            object.model === 'portalArch' &&
            object.at[0] === at[0] &&
            object.at[1] === at[1],
        );
        expect([id, gate !== undefined]).toEqual([id, true]);
        expect([id, map.isOpen(map.onGround(at))]).toEqual([id, true]);
        expect([id, walkers[to.zoneId](to.at)]).toEqual([id, true]);
      }
    }
  });

  it('долина: доступны жители, места рыбалки и главные места', () => {
    const places: Point[] = [
      [5, 0],
      [-42, -68],
      [-64, 62],
      [42, -115],
      [0, 150],
      ...NPC_IDS.map((id) => getNpc(id).at),
      ...ZONES.village.fishingSpots.map(({ at }) => at),
    ];
    for (const place of places)
      expect([place, walkers.village(place)]).toEqual([place, true]);
  });

  it('в реку и на скалы не зайти, а по мосту над той же рекой — можно', () => {
    expect(village.canStand(30, 110)).toBe(false);
    expect(village.canStand(0, 110)).toBe(true);
    expect(village.canStand(102, 82)).toBe(false);
    expect(village.canStand(-185, 0)).toBe(false);
  });

  it('жители и точка входа — в мирном месте, логова мобов — вне его', () => {
    const { regions, spawners, spawnPoint } = ZONES.village;
    const isSafe = ([x, z]: Point) =>
      findRegion(regions, x, z)?.isSafe === true;
    expect(isSafe(spawnPoint.at)).toBe(true);
    for (const id of NPC_IDS)
      expect([id, isSafe(getNpc(id).at)]).toEqual([id, true]);
    for (const { id, at, radius } of spawners)
      for (let angle = 0; angle < 6.3; angle += 0.2)
        expect([
          id,
          isSafe([
            at[0] + Math.cos(angle) * radius,
            at[1] + Math.sin(angle) * radius,
          ]),
        ]).toEqual([id, false]);
  });

  it('под мостом земля — дно, а на мосту — настил', () => {
    const deck = village.getGroundHeight(0, 110);
    expect(village.getGroundHeight(0, 110, deck - 4)).toBeLessThan(deck - 3);
  });

  it('стрела втыкается в холм, хотя цель за ним на той же высоте', () => {
    const from = village.onGround([80, 66]);
    const to = { x: 135, y: from.y + 1.4, z: 96 };
    const hitAt = village.trace({ ...from, y: from.y + 1.4 }, to);
    expect(hitAt).not.toBeNull();
    expect(hitAt!).toBeLessThan(1);
  });
});
