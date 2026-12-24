import { HUMANOID_ANIMATIONS } from '../../animationPresets';
import { defineActorView, type ClassInfo } from '../../types';

export const rangerView = defineActorView('Ranger', {
  name: 'Рейнджер',
  model: { url: '/Ranger.gltf' },
  animations: {
    ...HUMANOID_ANIMATIONS,
    RecieveHit_2: { loop: false, speed: 1.5, fade: 0.05 },
    Run_Holding: { loop: true, speed: 1, fade: 0.2 },
    Idle_Attacking: { loop: true, speed: 1, fade: 0.2 },
    Bow_Draw: { loop: false, speed: 1.5, fade: 0.1 },
    Bow_Shoot: { loop: false, speed: 2, fade: 0.05 },
  },
  locomotion: { idle: 'Idle', walk: 'Walk', run: 'Run_Holding', airborne: 'Roll' },
  reactions: {
    hit: ['RecieveHit', 'RecieveHit_2'],
    death: 'Death',
    deathSounds: ['/sounds/death.mp3'],
  },
  abilities: {
    primary: {
      name: 'Выстрел',
      animation: 'Bow_Shoot',
      sounds: ['/sounds/bow_arrow_shoot.mp3'],
      aim: { animation: 'Bow_Draw', sounds: ['/sounds/bowstring.mp3'] },
    },
    skill1: { name: 'Спринт', icon: '/ranger_skill.png', animation: 'Idle_Attacking' },
  },
});

export const rangerInfo: ClassInfo = {
  description:
    'Специалист дальнего боя. Высокая мобильность и меткая стрельба. Поражает врагов еще до того, как они успеют приблизиться.',
  color: '#2ecc71',
  difficulty: 3,
};
