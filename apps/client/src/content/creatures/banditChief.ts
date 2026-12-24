import { HUMANOID_ANIMATIONS } from '../animationPresets';
import { slashWave } from '../classes/swordsman/slashWave';
import { defineActorView } from '../types';

export const banditChiefView = defineActorView('BanditChief', {
  name: 'Главарь бандитов',
  model: { url: '/Warrior.gltf', scale: 1.4 },
  animations: {
    ...HUMANOID_ANIMATIONS,
    Run_Weapon: { loop: true, speed: 0.9, fade: 0.2 },
    Sword_Attack: { loop: false, speed: 0.9, fade: 0.05 },
    Sword_Attack2: { loop: false, speed: 0.8, fade: 0.05 },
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
      name: 'Рассекающий удар',
      animation: 'Sword_Attack2',
      sounds: ['/sounds/warrior_skill.mp3'],
      effect: slashWave,
    },
  },
});
