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
    // Накопление энергии и взмах мечом от себя. Сектор, радианы, — по видимому краю волны; время и
    // сдвиг сняты с движения, см. scripts/sword-wave.mjs в клиенте.
    skill2: {
      delivery: { type: 'wave', range: 8, halfAngle: 0.96, speed: 18 },
      needsWeapon: true,
      effects: [{ type: 'damage', amount: 50 }],
      cooldown: 12,
      castTime: 1.75,
      windup: 1,
      travel: 0.4,
    },
    // Прыжок с полным оборотом. Время и сдвиг сняты с движения, см. scripts/sword-spin.mjs.
    skill3: {
      delivery: { type: 'whirl', range: 3.8, duration: 0.5 },
      needsWeapon: true,
      effects: [{ type: 'damage', amount: 45 }],
      cooldown: 9,
      castTime: 1.3,
      windup: 0.36,
      travel: 2.6,
    },
    // Аура загорается в конце жеста. Время снято с движения, см. scripts/sword-aura.mjs.
    skill4: {
      delivery: { type: 'self' },
      needsWeapon: true,
      effects: [{ type: 'applyStatus', status: 'swordAura', duration: 40 }],
      cooldown: 60,
      castTime: 1.3,
      windup: 0.6,
    },
  },
} as const satisfies ArchetypeDefinition;
