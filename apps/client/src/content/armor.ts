import type { ItemIdInSlot } from '@game/shared';

export interface ArmorView {
  /**
   * Модель, где есть только тело: голова, кисти, скелет и движения остаются от героя,
   * поэтому кости должны называться так же. Собирает её `assets:optimize`.
   */
  url: string;
  /** Цвет свечения высокой заточки. */
  glow: string;
  /** Цвета искр предельной заточки. */
  sparks: readonly string[];
  /**
   * Из чего сделан доспех. Заточка превращает сталь в полированный металл; у `cloth` стали
   * мало, поэтому там переливается ещё и сама ткань.
   */
  fabric: 'steel' | 'cloth';
}

export const ARMOR_VIEWS: Record<ItemIdInSlot<'armor'>, ArmorView> = {
  warriorArmor10: {
    url: '/heroes/armor/warrior-10.glb',
    glow: '#ff5a2a',
    sparks: ['#ffb347', '#ff7a2a', '#ffe2a8'],
    fabric: 'steel',
  },
};
