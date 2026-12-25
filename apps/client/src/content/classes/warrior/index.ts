import { CLASS_NAMES } from '../../classNames';
import { SWORD_ANIMATIONS } from '../../swordAttack';
import { defineActorView, type ClassInfo } from '../../types';
import { fistShockwave } from './fistShockwave';
import { swordAura } from './swordAura';
import { swordCharge } from './swordCharge';
import { swordSpin } from './swordSpin';
import { swordWave } from './swordWave';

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
    ...SWORD_ANIMATIONS,
    SwordWave: { loop: false, speed: 1, fade: 0.08 },
    SwordSpin: { loop: false, speed: 1, fade: 0.08 },
    SwordAura: { loop: false, speed: 1, fade: 0.12 },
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
    },
    skill1: {
      name: 'Сокрушительный удар',
      icon: '/warrior_kick.svg',
      animation: 'Kick',
      sounds: ['/sounds/heavy_strike.wav'],
      effect: fistShockwave,
      armed: { animation: 'KickArmed' },
    },
    skill2: {
      name: 'Волна клинка',
      icon: '/warrior_sword_wave.svg',
      animation: 'SwordWave',
      sounds: ['/sounds/sword_wave.wav'],
      charge: swordCharge,
      effect: swordWave,
      hasTrail: true,
    },
    skill3: {
      name: 'Вихрь меча',
      icon: '/warrior_sword_spin.svg',
      animation: 'SwordSpin',
      sounds: ['/sounds/sword_spin.wav'],
      effect: swordSpin,
      hasTrail: true,
    },
    skill4: {
      name: 'Аура меча',
      icon: '/warrior_sword_aura.svg',
      animation: 'SwordAura',
      sounds: ['/sounds/sword_aura.wav'],
      effect: swordAura,
    },
  },
});

export const warriorInfo: ClassInfo = {
  description:
    'Мастер ближнего боя. Рубит мечом и выпускает с клинка волну энергии, а без него берётся за дело кулаками и сокрушительным ударом ногой.',
  color: '#e67e22',
  difficulty: 2,
};
