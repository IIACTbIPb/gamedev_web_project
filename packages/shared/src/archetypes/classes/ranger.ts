import type { ArchetypeDefinition } from '../types';

export const ranger = {
  stats: { maxHp: 100, moveSpeed: 6, power: 1, armor: 0 },
  growth: { maxHp: 12, power: 0.1 },
  abilities: {
    primary: {
      delivery: { type: 'projectile', speed: 45, lifetime: 8 },
      effects: [{ type: 'damage', amount: 25 }],
      cooldown: 0.5,
      castTime: 0.5,
      windup: 0,
    },
    skill1: {
      delivery: { type: 'self' },
      effects: [{ type: 'applyStatus', status: 'sprint', duration: 10 }],
      cooldown: 15,
      castTime: 0.5,
      windup: 0,
      launchImpulse: 8,
    },
  },
} as const satisfies ArchetypeDefinition;
