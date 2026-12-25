import type { AbilitySlot, ArchetypeId, ClassId } from '@game/shared';
import { rangerView } from './classes/ranger';
import { rogueView } from './classes/rogue';
import { swordsmanView } from './classes/swordsman';
import { warriorInfo, warriorView } from './classes/warrior';
import {
  bearView,
  boarView,
  frostWolfView,
  iceBearView,
  snowLeopardView,
  tigerView,
  wolfView,
} from './creatures/beasts';
import { dogLeaderView, greyDogView, hungryDogView, wildDogView } from './creatures/dogs';
import { banditView } from './creatures/bandit';
import { banditChiefView } from './creatures/banditChief';
import { SWORD_ATTACK_VIEWS } from './swordAttack';
import type { AbilityView, ActorView, ClassInfo } from './types';

type AnyActorView = Omit<ActorView, 'abilities'> & {
  abilities: Partial<ActorView['abilities']>;
};

/** Представления всех существ. Пропустить кого-то из правил не даст компилятор. */
export const ACTOR_VIEWS: Record<ArchetypeId, AnyActorView> = {
  Warrior: warriorView,
  // Прежние классы: в игре не встречаются, но пригодятся новым классам и мобам.
  Swordsman: swordsmanView,
  Ranger: rangerView,
  Rogue: rogueView,
  WildDog: wildDogView,
  HungryDog: hungryDogView,
  GreyDog: greyDogView,
  DogLeader: dogLeaderView,
  Boar: boarView,
  Wolf: wolfView,
  Bear: bearView,
  Tiger: tigerView,
  FrostWolf: frostWolfView,
  SnowLeopard: snowLeopardView,
  IceBear: iceBearView,
  Bandit: banditView,
  BanditChief: banditChiefView,
};

export const CLASS_INFO: Record<ClassId, ClassInfo> = {
  Warrior: warriorInfo,
};

export const getActorView = (id: ArchetypeId): AnyActorView => ACTOR_VIEWS[id];

/** Вид навыка с учётом того, что в руке; пара к `resolveAbility` из правил. */
export const getAbilityView = (
  id: ArchetypeId,
  slot: AbilitySlot,
  isArmed: boolean,
  step = 0,
): AbilityView | undefined => {
  if (isArmed && slot === 'primary') return SWORD_ATTACK_VIEWS[step];
  const view = getActorView(id).abilities[slot];
  return view && isArmed ? { ...view, ...view.armed } : view;
};
