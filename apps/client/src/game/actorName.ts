import type { Entity } from 'koota';
import { getActorView } from '@/content/registry';
import { Identity } from './world';

/** У игрока имя своё, у моба — из представления. */
export const getActorName = (entity: Entity): string => {
  const { name, archetypeId } = entity.get(Identity)!;
  return name || getActorView(archetypeId).name;
};
