import type { CreatureDefinition } from '../types';

export const banditChief = {
  stats: { maxHp: 600, moveSpeed: 4.5, power: 1, armor: 20 },
  growth: { maxHp: 80, power: 0.15 },
  abilities: {
    primary: {
      delivery: { type: 'melee', range: 3.5, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 18 }],
      cooldown: 1.8,
      castTime: 0.7,
      windup: 0.35,
    },
    skill1: {
      delivery: { type: 'melee', range: 5, halfAngle: Math.PI / 2 },
      effects: [
        { type: 'damage', amount: 30 },
        { type: 'applyStatus', status: 'bleeding', duration: 5 },
      ],
      cooldown: 9,
      castTime: 1,
      windup: 0.5,
    },
  },
  aggroRadius: 14,
  leashRadius: 30,
  xpReward: 300,
  gold: [150, 260],
  loot: [
    { itemId: 'healthPotion', chance: 1, quantity: 3 },
    { itemId: 'banditBadge', chance: 1, quantity: 5 },
    { itemId: 'warriorArmor10', chance: 0.4, quantity: 1 },
    { itemId: 'crimsonSword10', chance: 0.4, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;
