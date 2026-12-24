import { Color } from 'three';
import type { TrailDefinition } from '@/engine/vfx/types';

const COLORS = ['#33ccff', '#33ffcc', '#cc33ff', '#ff33cc'].map((color) => new Color(color));

/** Спектральный шлейф у ног; стоя на месте едва тлеет. */
export const sprintTrail: TrailDefinition = {
  interval: 0.01,
  emit(particles, { x, y, z }, isMoving) {
    if (!isMoving && Math.random() > 0.2) return;
    particles.emit({
      x: x + (Math.random() - 0.5) * 0.8,
      y: y + 0.1,
      z: z + (Math.random() - 0.5) * 0.8,
      velocityX: (Math.random() - 0.5) * 1.5,
      velocityY: 1 + Math.random() * 2.5,
      velocityZ: (Math.random() - 0.5) * 1.5,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      life: 0.8,
      size: 0.2,
      drag: 3.7,
    });
  },
};
