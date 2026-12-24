import { Color } from 'three';
import type { TrailDefinition } from '@/engine/vfx/types';

const COLOR = new Color('#b00000');

/** Редкие капли, пока существо истекает кровью. */
export const bloodDrops: TrailDefinition = {
  interval: 0.08,
  emit(particles, { x, y, z }) {
    particles.emit({
      x: x + (Math.random() - 0.5) * 0.5,
      y: y + 1 + Math.random() * 0.6,
      z: z + (Math.random() - 0.5) * 0.5,
      velocityX: (Math.random() - 0.5) * 0.6,
      velocityY: -1.5,
      velocityZ: (Math.random() - 0.5) * 0.6,
      color: COLOR,
      life: 0.6,
      size: 0.12,
      drag: 0.5,
    });
  },
};
