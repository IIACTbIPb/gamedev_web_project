import type { AnimationSettings } from '@/engine/animation/Animator';

/** Клипы, которые есть у всех моделей этого набора. */
export const HUMANOID_ANIMATIONS = {
  Idle: { loop: true, speed: 3, fade: 0.2 },
  Walk: { loop: true, speed: 0.8, fade: 0.25 },
  Run: { loop: true, speed: 1, fade: 0.2 },
  Roll: { loop: false, speed: 1.5, fade: 0.05 },
  Death: { loop: false, speed: 1, fade: 0.2 },
  RecieveHit: { loop: false, speed: 1.5, fade: 0.05 },
} as const satisfies Record<string, AnimationSettings>;
