import type { AnimationSettings } from '@/engine/animation/Animator';
import type { AbilityView } from './types';

type SwordAnimation = 'Attack1' | 'Attack2' | 'Attack3' | 'Attack4';

const swing: AnimationSettings = { loop: false, speed: 1, fade: 0.06 };

/** Клипы взмахов: такие есть у каждого героя, их строит scripts/attack.mjs. */
export const SWORD_ANIMATIONS: Record<SwordAnimation, AnimationSettings> = {
  Attack1: swing,
  Attack2: swing,
  Attack3: swing,
  Attack4: swing,
};

const show = (animation: SwordAnimation): AbilityView => ({
  name: 'Атака мечом',
  animation,
  sounds: ['/sounds/attack_2.mp3'],
  hasTrail: true,
});

/** Как выглядят взмахи связки `SWORD_ATTACK`, по порядку. */
export const SWORD_ATTACK_VIEWS: readonly AbilityView[] = [
  show('Attack1'),
  show('Attack2'),
  show('Attack3'),
  show('Attack4'),
];
