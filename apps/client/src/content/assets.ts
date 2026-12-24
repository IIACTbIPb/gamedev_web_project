import { LIVE_ARCHETYPE_IDS } from '@game/shared';
import type { EffectDefinition } from '@/engine/vfx/types';
import { getActorView } from './registry';
import { UI_SOUNDS } from './uiSounds';

// Полный список того, что нужно загрузить заранее, собирается из описаний сам:
// новый звук или эффект достаточно указать у существа.

const views = LIVE_ARCHETYPE_IDS.map(getActorView);
const abilities = views.flatMap((view) => Object.values(view.abilities));

export const EFFECTS: ReadonlySet<EffectDefinition> = new Set(
  abilities.flatMap(({ effect }) => effect ?? []),
);

export const SOUNDS: ReadonlySet<string> = new Set([
  ...views.flatMap(({ reactions }) => reactions.deathSounds ?? []),
  ...abilities.flatMap(({ sounds = [], aim }) => [...sounds, ...(aim?.sounds ?? [])]),
  ...Object.values(UI_SOUNDS),
]);
