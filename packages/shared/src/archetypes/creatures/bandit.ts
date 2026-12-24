import type { CreatureDefinition } from '../types';

export const bandit = {
  stats: { maxHp: 90, moveSpeed: 4, power: 1, armor: 0 },
  growth: { maxHp: 20, power: 0.15 },
  abilities: {
    primary: {
      delivery: { type: 'melee', range: 2.5, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 8 }],
      cooldown: 1.6,
      castTime: 0.6,
      windup: 0.3,
    },
  },
  leashRadius: 25,
  xpReward: 34,
  gold: [8, 16],
  loot: [
    { itemId: 'healthPotion', chance: 0.35, quantity: 1 },
    { itemId: 'banditBadge', chance: 0.6, quantity: 1 },
    { itemId: 'warriorArmor10', chance: 0.02, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;
