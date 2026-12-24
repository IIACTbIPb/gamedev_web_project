import { BufferAttribute, BufferGeometry } from 'three';

export interface HeightGrid {
  /** Клеток вдоль x и z. */
  columns: number;
  rows: number;
  cellSize: number;
  /** Северо-западный угол, метры. */
  origin: readonly [x: number, z: number];
  /** (columns + 1) × (rows + 1) высот: сначала x, затем z. */
  heights: Float32Array;
}

/** Клеток по стороне куска: камера отбрасывает невидимые куски целиком. */
const CHUNK = 64;

const createChunk = (grid: HeightGrid, startColumn: number, startRow: number): BufferGeometry => {
  const { cellSize, origin, heights } = grid;
  const columns = Math.min(CHUNK, grid.columns - startColumn);
  const rows = Math.min(CHUNK, grid.rows - startRow);
  const side = columns + 1;
  const positions = new Float32Array(side * (rows + 1) * 3);
  const normals = new Float32Array(side * (rows + 1) * 3);
  const at = (column: number, row: number) =>
    heights[
      Math.min(grid.rows, Math.max(0, row)) * (grid.columns + 1) +
        Math.min(grid.columns, Math.max(0, column))
    ];

  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < side; i++) {
      const index = (j * side + i) * 3;
      const column = startColumn + i;
      const row = startRow + j;
      positions[index] = origin[0] + column * cellSize;
      positions[index + 1] = at(column, row);
      positions[index + 2] = origin[1] + row * cellSize;
      const dx = at(column - 1, row) - at(column + 1, row);
      const dz = at(column, row - 1) - at(column, row + 1);
      const length = Math.hypot(dx, 2 * cellSize, dz);
      normals[index] = dx / length;
      normals[index + 1] = (2 * cellSize) / length;
      normals[index + 2] = dz / length;
    }

  const indices = new Uint16Array(columns * rows * 6);
  let cursor = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const a = j * side + i;
      const b = a + side;
      indices.set([a, b, a + 1, a + 1, b, b + 1], cursor);
      cursor += 6;
    }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
};

export const createTerrainGeometries = (grid: HeightGrid): BufferGeometry[] => {
  const chunks: BufferGeometry[] = [];
  for (let row = 0; row < grid.rows; row += CHUNK)
    for (let column = 0; column < grid.columns; column += CHUNK)
      chunks.push(createChunk(grid, column, row));
  return chunks;
};

/** Поверхность воды — только там, где земля ниже уровня; глубина хранится в вершинах. */
export const createWaterGeometry = (
  { columns, rows, cellSize, origin, heights }: HeightGrid,
  level: number,
): BufferGeometry | null => {
  const side = columns + 1;
  const vertexIds = new Map<number, number>();
  const positions: number[] = [];
  const depths: number[] = [];
  const indices: number[] = [];

  const vertex = (column: number, row: number): number => {
    const key = row * side + column;
    let id = vertexIds.get(key);
    if (id === undefined) {
      id = vertexIds.size;
      vertexIds.set(key, id);
      positions.push(origin[0] + column * cellSize, level, origin[1] + row * cellSize);
      depths.push(Math.max(0, level - heights[key]));
    }
    return id;
  };

  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const key = row * side + column;
      const lowest = Math.min(
        heights[key],
        heights[key + 1],
        heights[key + side],
        heights[key + side + 1],
      );
      if (lowest >= level) continue;
      const [a, b, c, d] = [
        vertex(column, row),
        vertex(column, row + 1),
        vertex(column + 1, row),
        vertex(column + 1, row + 1),
      ];
      indices.push(a, b, c, c, b, d);
    }
  if (indices.length === 0) return null;

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('depth', new BufferAttribute(new Float32Array(depths), 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};
