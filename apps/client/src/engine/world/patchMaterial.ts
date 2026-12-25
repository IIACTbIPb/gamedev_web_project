import type { Material, WebGLProgramParametersWithUniforms } from 'three';

type Patch = (shader: WebGLProgramParametersWithUniforms) => void;

const patches = new WeakMap<Material, Map<string, Patch>>();

/**
 * Дополняет шейдер материала. Дополнения складываются — ветер и снег на одной листве, —
 * а повторное с тем же именем ничего не делает.
 */
export const patchMaterial = (material: Material, name: string, patch: Patch): void => {
  let applied = patches.get(material);
  if (!applied) patches.set(material, (applied = new Map()));
  if (applied.has(name)) return;
  applied.set(name, patch);

  const all = applied;
  material.onBeforeCompile = (shader) => {
    for (const apply of all.values()) apply(shader);
  };
  // Без этого three.js счёл бы материалы с разным набором дополнений одинаковыми.
  material.customProgramCacheKey = () => [...all.keys()].join();
  material.needsUpdate = true;
};

/** Копия материала вместе с дополнениями: обычная `clone` их теряет. */
export const clonePatched = (source: Material): Material => {
  const copy = source.clone();
  for (const [name, patch] of patches.get(source) ?? []) patchMaterial(copy, name, patch);
  return copy;
};
