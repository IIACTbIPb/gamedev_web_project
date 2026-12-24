import { Matrix4, Quaternion } from 'three';
import { pitchTurn, yawTurn } from './body-rig.mjs';
import { moveJoints, setWorldRotation, worldMatrix, worldPosition } from './skeleton.mjs';

/**
 * Осанка: выпрямляет то, что генератор слепил криво, и то, что перекосили чужие движения.
 * Модель в осях исходника: смотрит на +x, левая сторона — −z.
 */

/** Какую долю поправки берёт кость: шея у основания гнётся наполовину, голова — целиком. */
export const getHeadShare = (name) => {
  if (name === 'NeckTwist01') return 0.5;
  return /^(NeckTwist02|Head)$|FacialBone|_Eye$/.test(name) ? 1 : 0;
};

/**
 * Поправка к посадке головы вокруг основания шеи: по доле от 0 до 1 даёт её матрицу.
 *
 * @param back  на сколько градусов откинуть голову назад
 * @param left  на сколько градусов повернуть её влево
 * @param right сдвиг вправо в долях роста
 */
export const createHeadTurn = (pivot, { back = 0, left = 0, right = 0 } = {}) => {
  const turn = pitchTurn(back).multiply(yawTurn(left));
  return (share) =>
    new Matrix4()
      .makeTranslation(pivot.x, pivot.y, pivot.z + right * share)
      .multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().slerp(turn, share)))
      .multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
};

/**
 * Ставит голову прямо в самой модели. Повороты костей остаются прежними, поэтому поправка
 * действует сразу во всех движениях.
 *
 * @param head углы и сдвиг, см. createHeadTurn
 */
export const straightenHead = (head) => (document) => {
  const [skin] = document.getRoot().listSkins();
  const nodes = skin.listJoints();
  const neck = nodes.find((node) => node.getName() === 'NeckTwist01');
  const getCorrection = createHeadTurn(worldPosition(neck), head);
  const corrections = nodes.map((node) => getCorrection(getHeadShare(node.getName())));

  const places = nodes.flatMap((node, i) =>
    getHeadShare(node.getName()) > 0
      ? [[node.getName(), worldPosition(node).applyMatrix4(corrections[i]).toArray()]]
      : [],
  );
  moveJoints(skin, Object.fromEntries(places));

  const inverseBind = skin.getInverseBindMatrices();
  const values = nodes.flatMap((node, i) => {
    const bind = worldMatrix(node);
    return bind
      .clone()
      .invert()
      .multiply(corrections[i])
      .multiply(bind)
      .multiply(new Matrix4().fromArray(inverseBind.getElement(i, [])))
      .toArray();
  });
  inverseBind.setArray(new Float32Array(values));
};

const getRotation = (node) => new Quaternion(...node.getRotation()).normalize();

const average = (rotations) => {
  const [first] = rotations;
  const sum = rotations.reduce(
    (total, { x, y, z, w }) => {
      const sign = first.x * x + first.y * y + first.z * z + first.w * w < 0 ? -1 : 1;
      return total.map((value, i) => value + sign * [x, y, z, w][i]);
    },
    [0, 0, 0, 0],
  );
  return new Quaternion(...sum).normalize();
};

/**
 * Убирает из клипа постоянный перекос: кость качается вокруг ровного положения, а не вокруг
 * того, куда её увело чужое движение. Создавать, пока скелет стоит в исходной позе.
 *
 * @param bones     какие кости выравнивать
 * @param chestLeft на сколько градусов довернуть грудь влево, чтобы она смотрела вперёд
 * @param sway      какая доля исходного покачивания остаётся
 * @param samplePoses ставит по очереди все кадры клипа и после каждого вызывает переданное
 * @returns функция, которая правит текущую позу
 */
export const createLeveling = (nodes, { bones, chestLeft = 0, sway = 1 }, samplePoses) => {
  const leveled = nodes.filter((node) => bones.test(node.getName()));
  const rest = leveled.map(getRotation);
  const bind = new Map(nodes.map((node) => [node.getName(), worldMatrix(node)]));
  const chestTurns = Object.entries({
    Waist: 1 / 3,
    Spine01: 2 / 3,
    Spine02: 1,
    NeckTwist01: 0.5,
    NeckTwist02: 0,
  });
  for (const [name, share] of chestTurns) {
    const node = nodes.find((candidate) => candidate.getName() === name);
    const rotation = new Quaternion().setFromRotationMatrix(bind.get(name));
    setWorldRotation(node, yawTurn(chestLeft * share).multiply(rotation));
  }
  const target = leveled.map((node, i) => (chestLeft === 0 ? rest[i] : getRotation(node)));

  const samples = leveled.map(() => []);
  samplePoses(() => leveled.forEach((node, i) => samples[i].push(getRotation(node))));
  const fromMean = samples.map((rotations) => average(rotations).invert());

  return () =>
    leveled.forEach((node, i) => {
      const swing = fromMean[i].clone().multiply(getRotation(node));
      const eased = new Quaternion().slerp(swing, sway);
      node.setRotation(target[i].clone().multiply(eased).normalize().toArray());
    });
};
