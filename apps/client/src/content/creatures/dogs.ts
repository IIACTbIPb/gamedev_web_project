import type { CreatureId } from '@game/shared';
import { defineActorView } from '../types';
import { beast } from './beasts';

/** Модель у всех собак одна, а окрасы лежат рядом с ней; как их рисуют — scripts/dog-coats.mjs. */
const dog = <Id extends CreatureId>(
  id: Id,
  { name, coat, scale }: { name: string; coat?: 'sandy' | 'grey' | 'black'; scale?: number },
) =>
  beast(id, {
    name,
    file: '/creatures/dog.glb',
    coat: coat && `/creatures/dog/${coat}.webp`,
    height: 2,
    scale,
    paw: 0.34,
  });

const wildDog = dog('WildDog', { name: 'Одичавший пёс' });
export const wildDogView = defineActorView('WildDog', {
  ...wildDog,
  abilities: { primary: wildDog.bite },
});

const hungryDog = dog('HungryDog', { name: 'Голодный пёс', coat: 'sandy' });
export const hungryDogView = defineActorView('HungryDog', {
  ...hungryDog,
  abilities: { primary: hungryDog.bite },
});

const greyDog = dog('GreyDog', { name: 'Серый пёс', coat: 'grey', scale: 1.05 });
export const greyDogView = defineActorView('GreyDog', {
  ...greyDog,
  abilities: { primary: greyDog.bite },
});

const dogLeader = dog('DogLeader', { name: 'Вожак псов', coat: 'black', scale: 1.25 });
export const dogLeaderView = defineActorView('DogLeader', {
  ...dogLeader,
  abilities: { primary: dogLeader.bite, skill1: dogLeader.pounce },
});
