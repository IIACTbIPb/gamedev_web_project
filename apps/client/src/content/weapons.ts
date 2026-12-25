import type { ItemIdInSlot } from '@game/shared';

export interface WeaponView {
  /** Модель без скелета, рукоятью в начале координат. Собирает её `assets:optimize`. */
  url: string;
  /** Цвет ореола и накала высокой заточки. */
  glow: string;
  /** Цвета искр предельной заточки. */
  sparks: readonly string[];
  /** Цвет следа, который клинок оставляет при взмахе. */
  trail: string;
}

export const WEAPON_VIEWS: Record<ItemIdInSlot<'weapon'>, WeaponView> = {
  crimsonSword10: {
    url: '/weapons/crimson-sword.glb',
    glow: '#ff4a22',
    sparks: ['#ffb347', '#ff6a2a', '#ffe2a8'],
    trail: '#6fdcee',
  },
};
