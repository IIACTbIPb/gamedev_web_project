import { HUMANOID_ANIMATIONS } from '../../animationPresets';
import { defineActorView, type ClassInfo } from '../../types';
import { daggerBurst } from './daggerBurst';

export const rogueView = defineActorView('Rogue', {
  name: 'Разбойник',
  model: { url: '/Rogue.gltf' },
  animations: {
    ...HUMANOID_ANIMATIONS,
    RecieveHit_2: { loop: false, speed: 1.5, fade: 0.05 },
    Dagger_Attack: { loop: false, speed: 1.5, fade: 0.05 },
    Dagger_Attack2: { loop: false, speed: 1, fade: 0.05 },
  },
  locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run', airborne: 'Roll' },
  reactions: {
    hit: ['RecieveHit', 'RecieveHit_2'],
    death: 'Death',
    deathSounds: ['/sounds/death.mp3'],
  },
  abilities: {
    primary: {
      name: 'Быстрый удар',
      animation: 'Dagger_Attack',
      sounds: ['/sounds/attack.mp3'],
    },
    skill1: {
      name: 'Удар кинжалом',
      icon: '/rogue_skill.png',
      animation: 'Dagger_Attack2',
      sounds: ['/sounds/rogue_skill_1.mp3'],
      effect: daggerBurst,
    },
    skill2: {
      name: 'Невидимость',
      icon: '/rogue_skill2.png',
      sounds: ['/sounds/rogue_skill_2.mp3'],
    },
  },
});

export const rogueInfo: ClassInfo = {
  description:
    'Мастер скрытности и неожиданных атак. Быстрый и смертоносный. Наносит критический урон из тени.',
  color: '#bb21cc',
  difficulty: 5,
};
