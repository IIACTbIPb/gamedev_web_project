import type { Vec3 } from '@game/shared';

const CELL_SIZE = 16;

const toCell = (coordinate: number): number =>
  Math.floor(coordinate / CELL_SIZE);
const toKey = (cellX: number, cellZ: number): string => `${cellX}:${cellZ}`;

interface Positioned {
  readonly position: Vec3;
}

/** Делит зону на клетки, чтобы искать соседей, не перебирая всех существ. */
export class SpatialGrid<T extends Positioned> {
  private readonly cells = new Map<string, Set<T>>();
  private readonly cellOf = new Map<T, string>();

  /** Вызывать после каждого изменения позиции. */
  update(item: T): void {
    const key = toKey(toCell(item.position.x), toCell(item.position.z));
    if (this.cellOf.get(item) === key) return;
    this.remove(item);
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = new Set()));
    cell.add(item);
    this.cellOf.set(item, key);
  }

  remove(item: T): void {
    const key = this.cellOf.get(item);
    if (key === undefined) return;
    this.cellOf.delete(item);
    const cell = this.cells.get(key);
    cell?.delete(item);
    if (cell?.size === 0) this.cells.delete(key);
  }

  /** Все, кто не дальше `radius` по горизонтали. */
  near({ x, z }: Vec3, radius: number): T[] {
    const found: T[] = [];
    for (let cx = toCell(x - radius); cx <= toCell(x + radius); cx++) {
      for (let cz = toCell(z - radius); cz <= toCell(z + radius); cz++) {
        for (const item of this.cells.get(toKey(cx, cz)) ?? []) {
          const { position } = item;
          if (Math.hypot(position.x - x, position.z - z) <= radius)
            found.push(item);
        }
      }
    }
    return found;
  }
}
