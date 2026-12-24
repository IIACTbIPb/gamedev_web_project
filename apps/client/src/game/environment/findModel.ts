import type { Object3D } from 'three';
import type { ObjectView } from '@/content/world';

/** Узел модели: из набора — по имени, из отдельного файла — вся сцена. */
export const findModel = (scene: Object3D, { url, node }: ObjectView): Object3D => {
  const model = node ? scene.getObjectByName(node) : scene;
  if (!model) throw new Error(`В ${url} нет модели «${node}»`);
  return model;
};
