import type { Point } from '../types';

const { max, min, sqrt } = Math;

/** Плавная кривая через точки (Кэтмулл — Ром), разбитая на короткие отрезки. */
export const smoothPolyline = (points: readonly Point[], steps = 6): Point[] => {
  const result: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p0 = points[i - 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const at = (axis: 0 | 1): number =>
        0.5 *
        (2 * p1[axis] +
          (p2[axis] - p0[axis]) * t +
          (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t +
          (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
      result.push([at(0), at(1)]);
    }
  }
  result.push(points[points.length - 1]!);
  return result;
};

interface Piece {
  points: readonly Point[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Столько отрезков в куске: далёкие куски отбрасываем целиком. */
const PIECE = 5;

const createPiece = (points: readonly Point[]): Piece => {
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  return {
    points,
    minX: min(...xs),
    maxX: max(...xs),
    minZ: min(...zs),
    maxZ: max(...zs),
  };
};

/** Ломаная с быстрым вопросом «далеко ли до неё». */
export class Polyline {
  private readonly pieces: Piece[] = [];

  constructor(points: readonly Point[]) {
    const smooth = smoothPolyline(points);
    for (let start = 0; start < smooth.length - 1; start += PIECE)
      this.pieces.push(createPiece(smooth.slice(start, start + PIECE + 1)));
  }

  /** Расстояние до линии; дальше `limit` не считаем и возвращаем Infinity. */
  distance(x: number, z: number, limit: number): number {
    let nearestSq = limit * limit;
    let isNear = false;
    for (const { points, minX, maxX, minZ, maxZ } of this.pieces) {
      const outX = max(minX - x, 0, x - maxX);
      const outZ = max(minZ - z, 0, z - maxZ);
      if (outX * outX + outZ * outZ > nearestSq) continue;
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1]!;
        const [bx, bz] = points[i]!;
        const dx = bx - ax;
        const dz = bz - az;
        const lengthSq = dx * dx + dz * dz;
        const along = lengthSq > 0 ? ((x - ax) * dx + (z - az) * dz) / lengthSq : 0;
        const t = min(1, max(0, along));
        const distanceSq = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
        if (distanceSq > nearestSq) continue;
        nearestSq = distanceSq;
        isNear = true;
      }
    }
    return isNear ? sqrt(nearestSq) : Infinity;
  }
}
