import { Color } from 'three';
import type { TrailDefinition } from '@/engine/vfx/types';

const COLORS = ['#ffb347', '#ff7a2a', '#ffe2a8'].map((color) => new Color(color));

/** Редкие искры, всплывающие вокруг доспеха предельной заточки. */
export const armorSparks: TrailDefinition = {
  interval: 0.14,
  emit(particles, { x, y, z }) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.45 + Math.random() * 0.45;
    particles.emit({
      x: x + Math.sin(angle) * radius,
      y: y + 0.3 + Math.random() * 1.9,
      z: z + Math.cos(angle) * radius,
      velocityX: (Math.random() - 0.5) * 0.3,
      velocityY: 0.25 + Math.random() * 0.4,
      velocityZ: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      life: 0.9 + Math.random() * 0.8,
      size: 0.025 + Math.random() * 0.035,
      drag: 0.6,
    });
  },
};
