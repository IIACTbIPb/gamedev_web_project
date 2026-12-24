import { HUMANOID_ANIMATIONS } from '../animationPresets';
import { defineActorView } from '../types';

export const banditView = defineActorView('Bandit', {
  name: 'Бандит',
  model: { url: '/Rogue.gltf' },
  animations: {
    ...HUMANOID_ANIMATIONS,
    Dagger_Attack: { loop: false, speed: 1.2, fade: 0.05 },
  },
  locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run', airborne: 'Roll' },
  reactions: { hit: ['RecieveHit'], death: 'Death', deathSounds: ['/sounds/death.mp3'] },
  abilities: {
    primary: {
      name: 'Удар ножом',
      animation: 'Dagger_Attack',
      sounds: ['/sounds/attack.mp3'],
    },
  },
});
