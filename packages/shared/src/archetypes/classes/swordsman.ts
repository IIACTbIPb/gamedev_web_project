import type { ArchetypeDefinition } from '../types';

export const swordsman = {
  stats: { maxHp: 250, moveSpeed: 5, power: 1, armor: 0 },
  growth: { maxHp: 25, power: 0.06, armor: 3 },
  abilities: {
    primary: {
      delivery: { type: 'melee', range: 3, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 35 }],
      cooldown: 0.6,
      castTime: 0.6,
      windup: 0.3,
    },
    skill1: {
      delivery: { type: 'melee', range: 5, halfAngle: Math.PI / 2 },
      effects: [{ type: 'damage', amount: 60 }],
      cooldown: 8,
      castTime: 1,
      windup: 0.4,
    },
  },
} as const satisfies ArchetypeDefinition;
