import { Color } from 'three';
import type { TrailDefinition } from '@/engine/vfx/types';
import { ARMOR_VIEWS } from './armor';
import { WEAPON_VIEWS } from './weapons';

const pick = (colors: readonly Color[]): Color => colors[Math.floor(Math.random() * colors.length)];

/** Редкие искры, всплывающие вокруг доспеха предельной заточки. Точка — ноги героя. */
const createArmorSparks = (colors: readonly Color[]): TrailDefinition => ({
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
      color: pick(colors),
      life: 0.9 + Math.random() * 0.8,
      size: 0.025 + Math.random() * 0.035,
      drag: 0.6,
    });
  },
});

/** Искры, срывающиеся с клинка предельной заточки. Точка — место на клинке. */
const createWeaponSparks = (colors: readonly Color[]): TrailDefinition => ({
  interval: 0.09,
  emit(particles, { x, y, z }) {
    const scatter = () => (Math.random() - 0.5) * 0.16;
    particles.emit({
      x: x + scatter(),
      y: y + scatter(),
      z: z + scatter(),
      velocityX: (Math.random() - 0.5) * 0.25,
      velocityY: 0.2 + Math.random() * 0.45,
      velocityZ: (Math.random() - 0.5) * 0.25,
      color: pick(colors),
      life: 0.5 + Math.random() * 0.6,
      size: 0.02 + Math.random() * 0.03,
      drag: 0.6,
    });
  },
});

/** Искры в цветах каждого предмета. */
const createAll = <Id extends string>(
  views: Record<Id, { sparks: readonly string[] }>,
  create: (colors: readonly Color[]) => TrailDefinition,
): Record<Id, TrailDefinition> => {
  const entries = Object.entries<{ sparks: readonly string[] }>(views);
  return Object.fromEntries(
    entries.map(([id, { sparks }]) => [id, create(sparks.map((color) => new Color(color)))]),
  ) as Record<Id, TrailDefinition>;
};

export const ARMOR_SPARKS = createAll(ARMOR_VIEWS, createArmorSparks);
export const WEAPON_SPARKS = createAll(WEAPON_VIEWS, createWeaponSparks);
