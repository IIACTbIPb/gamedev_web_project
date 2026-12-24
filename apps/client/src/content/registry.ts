import type { ArchetypeId, ClassId } from '@game/shared';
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
  wildDogView,
  wolfView,
} from './creatures/beasts';
import { banditView } from './creatures/bandit';
import { banditChiefView } from './creatures/banditChief';
import type { ActorView, ClassInfo } from './types';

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
