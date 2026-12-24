import type { CreatureId } from '@game/shared';
import type { AnimationSettings } from '@/engine/animation/Animator';
import { defineActorView } from '../types';

/** Клипы, которые есть у всех зверей из `public/world/figures`. */
const BEAST_ANIMATIONS = {
  Idle: { loop: true, speed: 1, fade: 0.25 },
  Walk: { loop: true, speed: 1, fade: 0.25 },
  Run: { loop: true, speed: 1, fade: 0.15 },
  Attack: { loop: false, speed: 1, fade: 0.05 },
  Pounce: { loop: false, speed: 1, fade: 0.05 },
  Hit: { loop: false, speed: 1, fade: 0.05 },
  Death: { loop: false, speed: 1, fade: 0.1 },
} as const satisfies Record<string, AnimationSettings>;

interface BeastLook {
  name: string;
  file: string;
  /** Высота имени над землёй, метры. */
  height: number;
  scale?: number;
  biteSound?: string;
  /** Длина отпечатка лапы, метры. */
  paw?: number;
}

const beast = <Id extends CreatureId>(id: Id, look: BeastLook) => {
  const { name, file, height, scale, biteSound = '/sounds/attack.mp3', paw = 0.4 } = look;
  return {
    id,
    name,
    model: { url: `/world/figures/${file}.glb`, height, scale },
    // У четвероногого следы вдвое чаще и шире, чем у человека.
    footprint: { kind: 'paw', size: paw, stride: 0.75, spread: paw * 0.75 },
    animations: BEAST_ANIMATIONS,
    locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run', airborne: 'Run' },
    reactions: { hit: ['Hit'], death: 'Death' },
    bite: { name: 'Укус', animation: 'Attack', sounds: [biteSound] },
    pounce: { name: 'Прыжок', animation: 'Pounce', sounds: ['/sounds/attack_2.mp3'] },
  } as const;
};

const dog = beast('WildDog', { name: 'Одичавший пёс', file: 'wildDog', height: 2 });
export const wildDogView = defineActorView('WildDog', { ...dog, abilities: { primary: dog.bite } });

const boar = beast('Boar', { name: 'Кабан', file: 'boar', height: 2.2 });
export const boarView = defineActorView('Boar', { ...boar, abilities: { primary: boar.bite } });

const wolf = beast('Wolf', { name: 'Волк', file: 'wolf', height: 2.5 });
export const wolfView = defineActorView('Wolf', {
  ...wolf,
  abilities: { primary: wolf.bite, skill1: wolf.pounce },
});

const bear = beast('Bear', {
  name: 'Медведь',
  file: 'bear',
  height: 3.1,
  biteSound: '/sounds/attack_2.mp3',
});
export const bearView = defineActorView('Bear', {
  ...bear,
  abilities: { primary: { ...bear.pounce, name: 'Удар лапой' } },
});

const tiger = beast('Tiger', { name: 'Тигр', file: 'tiger', height: 2.8 });
export const tigerView = defineActorView('Tiger', {
  ...tiger,
  abilities: { primary: tiger.bite, skill1: tiger.pounce },
});

const frostWolf = beast('FrostWolf', {
  name: 'Ледяной волк',
  file: 'frostWolf',
  height: 2.5,
  scale: 1.15,
  paw: 0.46,
});
export const frostWolfView = defineActorView('FrostWolf', {
  ...frostWolf,
  abilities: { primary: frostWolf.bite, skill1: frostWolf.pounce },
});

const snowLeopard = beast('SnowLeopard', {
  name: 'Снежный барс',
  file: 'snowLeopard',
  height: 2.8,
  paw: 0.5,
});
export const snowLeopardView = defineActorView('SnowLeopard', {
  ...snowLeopard,
  abilities: { primary: snowLeopard.bite, skill1: snowLeopard.pounce },
});

const iceBear = beast('IceBear', {
  name: 'Белый медведь',
  file: 'iceBear',
  height: 3.1,
  scale: 1.2,
  biteSound: '/sounds/attack_2.mp3',
  paw: 0.75,
});
export const iceBearView = defineActorView('IceBear', {
  ...iceBear,
  abilities: { primary: { ...iceBear.pounce, name: 'Удар лапой' } },
});
