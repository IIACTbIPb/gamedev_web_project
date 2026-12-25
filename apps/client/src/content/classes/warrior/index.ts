import { CLASS_NAMES } from '../../classNames';
import { defineActorView, type ClassInfo } from '../../types';
import { fistShockwave } from './fistShockwave';

export const warriorView = defineActorView('Warrior', {
  name: CLASS_NAMES.Warrior,
  model: { url: '/heroes/warrior.glb' },
  // Скорости бега и ударов подобраны под moveSpeed и windup из правил класса.
  animations: {
    Idle: { loop: true, speed: 1, fade: 0.2 },
    IdleArmed: { loop: true, speed: 1, fade: 0.25 },
    Walk: { loop: true, speed: 1, fade: 0.25 },
    Run: { loop: true, speed: 1, fade: 0.2 },
    Jump: { loop: false, speed: 1, fade: 0.1 },
    Punch: { loop: false, speed: 1.6, fade: 0.05 },
    Slash: { loop: false, speed: 1, fade: 0.05 },
    Kick: { loop: false, speed: 1.28, fade: 0.05 },
    KickArmed: { loop: false, speed: 1.28, fade: 0.05 },
    Hit: { loop: false, speed: 1.3, fade: 0.05 },
    Death: { loop: false, speed: 1, fade: 0.2 },
  },
  locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run', airborne: 'Jump' },
  armedLocomotion: { idle: 'IdleArmed' },
  reactions: { hit: ['Hit'], death: 'Death', deathSounds: ['/sounds/death.mp3'] },
  abilities: {
    primary: {
      name: 'Удар кулаком',
      animation: 'Punch',
      sounds: ['/sounds/attack.mp3'],
      armed: { animation: 'Slash', sounds: ['/sounds/attack_2.mp3'] },
    },
    skill1: {
      name: 'Сокрушительный удар',
      icon: '/warrior_kick.svg',
      animation: 'Kick',
      sounds: ['/sounds/warrior_skill.mp3'],
      effect: fistShockwave,
      armed: { animation: 'KickArmed' },
    },
  },
});

export const warriorInfo: ClassInfo = {
  description:
    'Мастер ближнего боя. Рубит мечом, а без него берётся за дело кулаками и сокрушительным ударом ногой.',
  color: '#e67e22',
  difficulty: 2,
};
