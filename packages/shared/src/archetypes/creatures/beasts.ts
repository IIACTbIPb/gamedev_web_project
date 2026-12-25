import type { CreatureDefinition } from '../types';

// Звери мирные: первыми не нападают, но за своего вступается вся группа.

const bite = (amount: number, cooldown: number, range = 2.8) =>
  ({
    delivery: { type: 'melee', range, halfAngle: Math.PI / 3 },
    effects: [{ type: 'damage', amount }],
    cooldown,
    castTime: 0.6,
    windup: 0.3,
  }) as const;

export const wildDog = {
  stats: { maxHp: 60, moveSpeed: 5, power: 1, armor: 0 },
  growth: { maxHp: 16, power: 0.14 },
  abilities: { primary: bite(6, 1.5) },
  leashRadius: 28,
  xpReward: 16,
  gold: [2, 5],
  loot: [{ itemId: 'riceCake', chance: 0.12, quantity: 1 }],
} as const satisfies CreatureDefinition;

// Разновидности собак: модель у всех одна, отличаются окрасом и силой.

export const hungryDog = {
  stats: { maxHp: 66, moveSpeed: 5.4, power: 1, armor: 0 },
  growth: { maxHp: 17, power: 0.14 },
  abilities: { primary: bite(7, 1.4) },
  leashRadius: 28,
  xpReward: 19,
  gold: [2, 6],
  loot: [{ itemId: 'riceCake', chance: 0.15, quantity: 1 }],
} as const satisfies CreatureDefinition;

export const greyDog = {
  stats: { maxHp: 78, moveSpeed: 5.6, power: 1, armor: 5 },
  growth: { maxHp: 18, power: 0.14 },
  abilities: { primary: bite(8, 1.4) },
  leashRadius: 30,
  xpReward: 23,
  gold: [3, 8],
  loot: [{ itemId: 'riceCake', chance: 0.18, quantity: 1 }],
} as const satisfies CreatureDefinition;

export const dogLeader = {
  stats: { maxHp: 130, moveSpeed: 5.8, power: 1.1, armor: 10 },
  growth: { maxHp: 22, power: 0.15 },
  abilities: {
    primary: bite(10, 1.4, 3),
    skill1: {
      delivery: { type: 'melee', range: 3.2, halfAngle: Math.PI / 3 },
      effects: [{ type: 'damage', amount: 18 }],
      cooldown: 8,
      castTime: 0.8,
      windup: 0.4,
    },
  },
  leashRadius: 32,
  xpReward: 48,
  gold: [9, 18],
  loot: [
    { itemId: 'riceCake', chance: 0.4, quantity: 2 },
    { itemId: 'healthPotion', chance: 0.25, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

export const boar = {
  stats: { maxHp: 110, moveSpeed: 4.6, power: 1, armor: 15 },
  growth: { maxHp: 22, power: 0.14 },
  abilities: { primary: bite(9, 1.9) },
  leashRadius: 26,
  xpReward: 24,
  gold: [4, 9],
  loot: [{ itemId: 'boarTusk', chance: 0.4, quantity: 1 }],
} as const satisfies CreatureDefinition;

export const wolf = {
  stats: { maxHp: 90, moveSpeed: 5.8, power: 1, armor: 5 },
  growth: { maxHp: 20, power: 0.15 },
  abilities: {
    primary: bite(9, 1.4),
    skill1: {
      delivery: { type: 'melee', range: 3, halfAngle: Math.PI / 3 },
      effects: [
        { type: 'damage', amount: 8 },
        { type: 'applyStatus', status: 'bleeding', duration: 4 },
      ],
      cooldown: 9,
      castTime: 0.6,
      windup: 0.3,
    },
  },
  leashRadius: 34,
  xpReward: 28,
  gold: [5, 11],
  loot: [
    { itemId: 'wolfPelt', chance: 0.4, quantity: 1 },
    { itemId: 'healthPotion', chance: 0.08, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

export const bear = {
  stats: { maxHp: 210, moveSpeed: 4.8, power: 1, armor: 25 },
  growth: { maxHp: 34, power: 0.15 },
  abilities: { primary: bite(15, 2.1, 3.4) },
  leashRadius: 28,
  xpReward: 44,
  gold: [10, 20],
  loot: [
    { itemId: 'bearClaw', chance: 0.45, quantity: 1 },
    { itemId: 'healthPotion', chance: 0.15, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

export const tiger = {
  stats: { maxHp: 170, moveSpeed: 6.4, power: 1.1, armor: 15 },
  growth: { maxHp: 30, power: 0.16 },
  abilities: {
    primary: bite(14, 1.4, 3.2),
    skill1: {
      delivery: { type: 'melee', range: 3.6, halfAngle: Math.PI / 2 },
      effects: [{ type: 'damage', amount: 26 }],
      cooldown: 8,
      castTime: 0.8,
      windup: 0.4,
    },
  },
  leashRadius: 36,
  xpReward: 58,
  gold: [14, 28],
  loot: [
    { itemId: 'tigerPelt', chance: 0.35, quantity: 1 },
    { itemId: 'greaterPotion', chance: 0.12, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

// Звери зимнего края: крепче тигров

export const frostWolf = {
  stats: { maxHp: 180, moveSpeed: 6.2, power: 1.1, armor: 15 },
  growth: { maxHp: 28, power: 0.16 },
  abilities: { primary: bite(14, 1.4), skill1: wolf.abilities.skill1 },
  leashRadius: 36,
  xpReward: 64,
  gold: [16, 30],
  loot: [
    { itemId: 'frostPelt', chance: 0.35, quantity: 1 },
    { itemId: 'greaterPotion', chance: 0.1, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

export const snowLeopard = {
  stats: { maxHp: 210, moveSpeed: 6.8, power: 1.15, armor: 15 },
  growth: { maxHp: 31, power: 0.17 },
  abilities: tiger.abilities,
  leashRadius: 38,
  xpReward: 76,
  gold: [18, 36],
  loot: [
    { itemId: 'leopardPelt', chance: 0.35, quantity: 1 },
    { itemId: 'greaterPotion', chance: 0.12, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;

export const iceBear = {
  stats: { maxHp: 330, moveSpeed: 5, power: 1.15, armor: 30 },
  growth: { maxHp: 42, power: 0.16 },
  abilities: { primary: bite(20, 2.1, 3.8) },
  leashRadius: 30,
  xpReward: 104,
  gold: [26, 48],
  loot: [
    { itemId: 'iceClaw', chance: 0.4, quantity: 1 },
    { itemId: 'greaterPotion', chance: 0.18, quantity: 1 },
    { itemId: 'demonSword20', chance: 0.02, quantity: 1 },
  ],
} as const satisfies CreatureDefinition;
