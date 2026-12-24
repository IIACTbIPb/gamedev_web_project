import { Matrix4, Quaternion, Vector3 } from 'three';

/** Мелкие операции над скелетом glTF в мировых координатах. */
export const worldMatrix = (node) => new Matrix4().fromArray(node.getWorldMatrix());

export const worldPosition = (node) => new Vector3().setFromMatrixPosition(worldMatrix(node));

export const worldRotation = (node) => {
  const rotation = new Quaternion();
  worldMatrix(node).decompose(new Vector3(), rotation, new Vector3());
  return rotation;
};

/**
 * Высоты у шеи в сборке заданы для Воина. У героя другого сложения они сдвигаются вместе с
 * шеей: `getLevel(position)` — высота точки, как если бы её мерили на Воине.
 */
const WARRIOR_NECK = 0.8596384264178092;
export const createNeckLevel =
  (neck) =>
  ({ y }) =>
    y - neck.y + WARRIOR_NECK;

export const setWorldRotation = (node, rotation) =>
  node.setRotation(
    worldRotation(node.getParentNode()).invert().multiply(rotation).normalize().toArray(),
  );

const setWorldMatrix = (node, matrix) => {
  const local = worldMatrix(node.getParentNode()).invert().multiply(matrix);
  const [translation, rotation, scale] = [new Vector3(), new Quaternion(), new Vector3()];
  local.decompose(translation, rotation, scale);
  node
    .setTranslation(translation.toArray())
    .setRotation(rotation.toArray())
    .setScale(scale.toArray());
};

/**
 * Переставляет суставы скелета, не меняя модель в исходной позе.
 *
 * @param joints имя кости → новое место в осях исходника
 */
export const moveJoints = (skin, joints) => {
  const nodes = skin.listJoints();
  const inverseBind = skin.getInverseBindMatrices();
  const before = nodes.map(worldMatrix);
  const after = before.map((matrix, i) => {
    const position = joints[nodes[i].getName()];
    return position ? matrix.clone().setPosition(...position) : matrix;
  });

  // Родители в списке стоят раньше детей, поэтому дети встают уже относительно новых мест.
  nodes.forEach((node, i) => setWorldMatrix(node, after[i]));

  const values = nodes.flatMap((_, i) => {
    const skinning = before[i]
      .clone()
      .multiply(new Matrix4().fromArray(inverseBind.getElement(i, [])));
    return after[i].clone().invert().multiply(skinning).toArray();
  });
  inverseBind.setNormalized(false).setArray(new Float32Array(values));
};
