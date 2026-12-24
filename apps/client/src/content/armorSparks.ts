import type { EquipItemId } from '@game/shared';
import { Color } from 'three';
import type { TrailDefinition } from '@/engine/vfx/types';
import { ARMOR_VIEWS } from './armor';

/** Редкие искры, всплывающие вокруг доспеха предельной заточки. */
const createSparks = (colors: readonly Color[]): TrailDefinition => ({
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
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 0.9 + Math.random() * 0.8,
      size: 0.025 + Math.random() * 0.035,
      drag: 0.6,
    });
  },
});

/** Искры в цветах каждого доспеха. */
export const ARMOR_SPARKS = Object.fromEntries(
  Object.entries(ARMOR_VIEWS).map(([id, { sparks }]) => [
    id,
    createSparks(sparks.map((color) => new Color(color))),
  ]),
) as Record<EquipItemId, TrailDefinition>;
