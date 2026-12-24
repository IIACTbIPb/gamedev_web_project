import type { ArchetypeDefinition } from '../types';

export const rogue = {
  stats: { maxHp: 120, moveSpeed: 7, power: 1, armor: 0 },
  growth: { maxHp: 14, power: 0.09 },
  abilities: {
    primary: {
      delivery: { type: 'melee', range: 2.5, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 15 }],
      cooldown: 0.4,
      castTime: 0.4,
      windup: 0.15,
    },
    skill1: {
      delivery: { type: 'melee', range: 3, halfAngle: Math.PI / 4 },
      effects: [{ type: 'damage', amount: 55 }],
      // Появляется в начале замаха: у жертвы есть треть секунды, чтобы среагировать.
      onCast: [{ type: 'removeStatus', status: 'stealth' }],
      cooldown: 15,
      castTime: 0.8,
      windup: 0.35,
    },
    skill2: {
      delivery: { type: 'self' },
      effects: [{ type: 'applyStatus', status: 'stealth', duration: 10 }],
      cooldown: 30,
      castTime: 0,
      windup: 0,
    },
  },
} as const satisfies ArchetypeDefinition;
