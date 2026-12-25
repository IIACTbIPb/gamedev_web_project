import {
  SWORD_ATTACK,
  computeStats,
  getStatusModifiers,
  type AbilityDefinition,
  type AbilitySlot,
  type Stats,
  type StatusId,
} from '../combat';
import { ranger } from './classes/ranger';
import { rogue } from './classes/rogue';
import { swordsman } from './classes/swordsman';
import { warrior } from './classes/warrior';
import { bandit } from './creatures/bandit';
import { banditChief } from './creatures/banditChief';
import {
  bear,
  boar,
  dogLeader,
  frostWolf,
  greyDog,
  hungryDog,
  iceBear,
  snowLeopard,
  tiger,
  wildDog,
  wolf,
} from './creatures/beasts';
import { getEquipmentModifiers, type Equipment } from '../items';
import type { ArchetypeDefinition, CreatureDefinition } from './types';

export * from './types';

/**
 * Реестры существ. Добавить или убрать класс либо моба — одна строка здесь и одна в
 * клиентском `content/registry.ts`; забытую вторую строку найдёт компилятор.
 *
 * Ключи хранятся в базе данных: переименование класса требует миграции.
 */
export const CLASSES = {
  Warrior: warrior,
} as const satisfies Record<string, ArchetypeDefinition>;

/**
 * Прежние тестовые классы. Игрокам недоступны: герой такого класса не показывается в
 * списке и не войдёт в игру. Их навыки пригодятся Ниндзя, Магу и мобам.
 */
export const RETIRED_CLASSES = {
  Swordsman: swordsman,
  Ranger: ranger,
  Rogue: rogue,
} as const satisfies Record<string, ArchetypeDefinition>;

export const CREATURES = {
  WildDog: wildDog,
  HungryDog: hungryDog,
  GreyDog: greyDog,
  DogLeader: dogLeader,
  Boar: boar,
  Wolf: wolf,
  FrostWolf: frostWolf,
  SnowLeopard: snowLeopard,
  IceBear: iceBear,
  Bear: bear,
  Tiger: tiger,
  Bandit: bandit,
  BanditChief: banditChief,
} as const satisfies Record<string, CreatureDefinition>;

export type ClassId = keyof typeof CLASSES;
/** Кем может управлять симуляция как игроком: прежние классы остались для тестов. */
export type HeroId = ClassId | keyof typeof RETIRED_CLASSES;
export type CreatureId = keyof typeof CREATURES;
export type ArchetypeId = HeroId | CreatureId;

export const ARCHETYPES = { ...CLASSES, ...RETIRED_CLASSES, ...CREATURES };

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

/** Те, кого можно встретить в игре. */
export const LIVE_ARCHETYPE_IDS: readonly ArchetypeId[] = [
  ...CLASS_IDS,
  ...(Object.keys(CREATURES) as CreatureId[]),
];

export const isClassId = (id: string): id is ClassId => Object.hasOwn(CLASSES, id);

export const getArchetype = (id: ArchetypeId): ArchetypeDefinition => ARCHETYPES[id];

export const getCreature = (id: CreatureId): CreatureDefinition => CREATURES[id];

export const getAbility = (id: ArchetypeId, slot: AbilitySlot): AbilityDefinition | undefined =>
  getArchetype(id).abilities[slot];

/**
 * Навык с учётом того, что в руке: с оружием вместо основной атаки класса — связка взмахов,
 * общая для всех, а навыки с мечом без него недоступны. `step` — номер взмаха.
 */
export const resolveAbility = (
  id: ArchetypeId,
  slot: AbilitySlot,
  equipment: Equipment = {},
  step = 0,
): AbilityDefinition | undefined => {
  if (slot === 'primary' && equipment.weapon) return SWORD_ATTACK[step];
  const ability = getAbility(id, slot);
  return ability?.needsWeapon && !equipment.weapon ? undefined : ability;
};

/** Одна формула и для сервера, и для предсказания на клиенте. */
export const getStats = (
  id: ArchetypeId,
  level: number,
  statuses: Iterable<StatusId>,
  equipment: Equipment = {},
): Stats => {
  const { stats, growth } = getArchetype(id);
  return computeStats(stats, growth, level, [
    ...getStatusModifiers(statuses),
    ...getEquipmentModifiers(equipment),
  ]);
};
