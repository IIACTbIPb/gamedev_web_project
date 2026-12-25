import type { ARCHETYPES, AbilitySlot, ArchetypeId, Locomotion } from '@game/shared';
import type { AnimationSettings } from '@/engine/animation/Animator';
import type { EffectDefinition } from '@/engine/vfx/types';
import type { FootprintKind } from '@/engine/world/footprints';

export interface AbilityView<Animation extends string = string> {
  name: string;
  icon?: string;
  /** Проигрывается, пока существо занято навыком. */
  animation?: Animation;
  /** Варианты звука — каждый раз выбирается случайный. */
  sounds?: readonly string[];
  /** Для навыков с удержанием: поза и звук прицеливания. */
  aim?: { animation: Animation; sounds?: readonly string[] };
  /** Эффект с самого начала каста: накопление энергии перед ударом. */
  charge?: EffectDefinition;
  /** Разовый эффект в момент удара. */
  effect?: EffectDefinition;
  /** Клинок оставляет в воздухе светящийся след. */
  hasTrail?: boolean;
  /** Что меняется с оружием в руке; остальное берётся отсюда же. */
  armed?: Pick<AbilityView<Animation>, 'animation' | 'sounds' | 'effect'>;
}

export interface ModelView {
  url: string;
  scale?: number;
  /** На какой высоте имя над головой, метры. */
  height?: number;
  /** Другой окрас той же модели: текстура вместо своей. */
  coat?: string;
  /**
   * Файлы с анимациями отдельно от модели. Скелет должен совпадать по именам костей;
   * так один набор движений служит всем гуманоидам.
   */
  animationUrls?: readonly string[];
}

/** Следы на снегу. */
export interface FootprintView {
  kind: FootprintKind;
  /** Длина следа, метры. */
  size: number;
  /** Через сколько метров новый след и на сколько он в стороне от середины. */
  stride: number;
  spread: number;
}

/**
 * Всё, как существо выглядит и звучит. Правила (урон, перезарядка, здоровье) лежат
 * в `@game/shared`, а связывает их ArchetypeId.
 */
export interface ActorView<
  Animation extends string = string,
  Slot extends AbilitySlot = AbilitySlot,
> {
  name: string;
  model: ModelView;
  /** Без этого поля — следы сапог. */
  footprint?: FootprintView;
  /** Настройки клипов; ключ — имя клипа в файле. */
  animations: Record<Animation, AnimationSettings>;
  locomotion: Record<Locomotion, NoInfer<Animation>>;
  /** Что меняется в движениях с оружием в руке. */
  armedLocomotion?: Partial<Record<Locomotion, NoInfer<Animation>>>;
  reactions: {
    hit: readonly NoInfer<Animation>[];
    death: NoInfer<Animation>;
    deathSounds?: readonly string[];
  };
  abilities: Record<Slot, AbilityView<NoInfer<Animation>>>;
}

/** Описание класса на экране создания персонажа. */
export interface ClassInfo {
  description: string;
  color: string;
  /** Сложность освоения, 1–5. */
  difficulty: 1 | 2 | 3 | 4 | 5;
}

type SlotsOf<Id extends ArchetypeId> = keyof (typeof ARCHETYPES)[Id]['abilities'] & AbilitySlot;

/**
 * Проверяет описание на этапе компиляции: у каждого навыка из правил есть
 * представление, а все ссылки на анимации ведут на описанные клипы.
 */
export const defineActorView = <Id extends ArchetypeId, Animation extends string>(
  _id: Id,
  view: ActorView<Animation, SlotsOf<Id>>,
): ActorView<Animation, SlotsOf<Id>> => view;
