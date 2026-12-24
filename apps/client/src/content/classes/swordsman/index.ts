import { HUMANOID_ANIMATIONS } from '../../animationPresets';
import { defineActorView, type ClassInfo } from '../../types';
import { slashWave } from './slashWave';

export const swordsmanView = defineActorView('Swordsman', {
  name: 'Мечник',
  model: { url: '/Warrior.gltf' },
  animations: {
    ...HUMANOID_ANIMATIONS,
    Run_Weapon: { loop: true, speed: 1, fade: 0.2 },
    Sword_Attack: { loop: false, speed: 1, fade: 0.05 },
    Sword_Attack2: { loop: false, speed: 0.9, fade: 0.05 },
  },
  locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run_Weapon', airborne: 'Roll' },
  reactions: { hit: ['RecieveHit'], death: 'Death', deathSounds: ['/sounds/death.mp3'] },
  abilities: {
    primary: {
      name: 'Удар мечом',
      animation: 'Sword_Attack',
      sounds: ['/sounds/attack_2.mp3'],
    },
    skill1: {
      name: 'Мощный клич',
      icon: '/warrior_skill1.png',
      animation: 'Sword_Attack2',
      sounds: ['/sounds/warrior_skill.mp3'],
      effect: slashWave,
    },
  },
});

export const swordsmanInfo: ClassInfo = {
  description:
    'Мастер ближнего боя. Крепкая броня и мощные удары мечом. Идеален для тех, кто любит быть в центре сражения.',
  color: '#e74c3c',
  difficulty: 2,
};
