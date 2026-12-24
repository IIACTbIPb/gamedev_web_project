import type { ArchetypeDefinition } from '../types';

export const warrior = {
  stats: { maxHp: 180, moveSpeed: 6, power: 1, armor: 0 },
  growth: { maxHp: 19, power: 0.08, armor: 1 },
  abilities: {
    primary: {
      delivery: { type: 'melee', range: 2.5, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 22 }],
      cooldown: 0.5,
      castTime: 0.5,
      windup: 0.2,
    },
    skill1: {
      delivery: { type: 'melee', range: 3.5, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 55 }],
      cooldown: 8,
      castTime: 0.9,
      windup: 0.4,
    },
  },
} as const satisfies ArchetypeDefinition;
