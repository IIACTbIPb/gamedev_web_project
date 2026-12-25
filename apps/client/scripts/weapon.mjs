import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { readBody } from './skinned-body.mjs';
import { paintMetal } from './weapon-metal.mjs';
import { worldMatrix, worldRotation } from './skeleton.mjs';

/**
 * Оружие. У него своя модель без скелета, а место в руке отмечено на герое, поэтому один меч
 * годится любому классу.
 *
 * Оси готового оружия: начало — середина рукояти, +y — к острию, +z — куда смотрит лезвие.
 */
const FORWARD = new Vector3(0, 0, 1);
const DEGREES = Math.PI / 180;
/** Имя места под оружие; по нему меч находит руку в игре, см. holdWeapon.ts. */
const SOCKET = 'WeaponSocket';
/** Отражения в игре приглушены, и чистый металл выглядел бы почти чёрным. */
const METALLIC = 0.35;

/** Матрица, которая ставит +y вдоль `blade`, а +z — как можно ближе к `edge`. */
const holdBasis = (blade, edge) => {
  const y = blade.clone().normalize();
  const x = y.clone().cross(edge).normalize();
  return new Matrix4().makeBasis(x, y, x.clone().cross(y));
};

const average = (points) =>
  points.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(points.length);

/**
 * Ставит оружие из генератора рукоятью в начало координат. Обычно генератор отдаёт его стоймя,
 * остриём вверх и плашмя к +x; если нет — помогает `stand`. Если у модели нет карты металла,
 * рисует её по цвету, см. weapon-metal.mjs.
 *
 * @param length  длина целиком, метры
 * @param handle  нижний и верхний концы рукояти по её середине: [высота, z] в долях высоты
 * @param edge    куда в исходнике смотрит лезвие: 1 — на +z, −1 — на −z
 * @param stand   как поставить лежачий исходник: сначала `roll` вокруг z, потом `yaw` вокруг y,
 *   градусы. Остальные размеры — уже в вертикальном положении
 * @param thickness во сколько раз изменить толщину: генератор лепит клинки пухлыми
 */
export const forgeWeapon =
  ({ length, handle, edge = 1, thickness = 1, stand: { roll = 0, yaw = 0 } = {} }) =>
  async (document) => {
    const root = document.getRoot();
    const [scene] = root.listScenes();
    const node = root.listNodes().find((candidate) => candidate.getMesh());
    const mesh = node.getMesh();
    const world = new Matrix4()
      .makeRotationY(yaw * DEGREES)
      .multiply(new Matrix4().makeRotationZ(roll * DEGREES))
      .multiply(worldMatrix(node));
    const primitives = mesh.listPrimitives();
    const points = primitives.flatMap((primitive) => {
      const position = primitive.getAttribute('POSITION');
      return Array.from({ length: position.getCount() }, (_, i) =>
        new Vector3(...position.getElement(i, [])).applyMatrix4(world),
      );
    });

    const { min, max } = new Box3().setFromPoints(points);
    const height = max.y - min.y;
    // Рукоять бывает под углом к клинку, а кулак держит именно её.
    const [low, high] = handle.map(([y, z]) => new Vector3(0, min.y + y * height, z * height));
    const axis = high.clone().sub(low);

    const size = length / height;
    const turn = holdBasis(axis, new Vector3(0, 0, edge)).invert();
    const place = new Matrix4()
      .makeScale(size * thickness, size, size)
      .multiply(turn)
      .multiply(new Matrix4().setPosition(low.add(high).divideScalar(-2)))
      .multiply(world);
    const normalTurn = place.clone().invert().transpose();
    for (const primitive of primitives) {
      for (const [name, apply] of [
        ['POSITION', (v) => v.applyMatrix4(place)],
        ['NORMAL', (v) => v.transformDirection(normalTurn)],
      ]) {
        const attribute = primitive.getAttribute(name);
        const values = Array.from({ length: attribute.getCount() }, (_, i) =>
          apply(new Vector3(...attribute.getElement(i, []))).toArray(),
        );
        attribute.setNormalized(false).setArray(new Float32Array(values.flat()));
      }
      primitive.setAttribute('TANGENT', null);
    }
    for (const material of root.listMaterials()) {
      if (!material.getMetallicRoughnessTexture()) await paintMetal(document, material);
      material.setMetallicFactor(METALLIC);
    }

    for (const child of scene.listChildren()) scene.removeChild(child);
    scene.addChild(document.createNode('WeaponMesh').setMesh(mesh));
  };

/**
 * Как правый кулак держит рукоять. Вызывать, пока скелет стоит в исходной позе: рука опущена,
 * ладонь к бедру, рукоять лежит в кулаке спереди назад, клинок выходит со стороны большого
 * пальца, лезвие смотрит туда же, куда костяшки.
 *
 * @param hand    кость кисти
 * @param fist    куда развёрнут сам кулак: больше нуля — от тела, градусы. Смотреть по сетке:
 *   рукоять выходит между большим и указательным пальцами
 * @param forward куда смотрит герой в нынешних осях
 */
export const createGrip = (document, { hand = 'R_Hand', fist = 0 } = {}, forward) => {
  const { root, vertices, weightOf, jointAt } = readBody(document);
  const prefix = hand.slice(0, 2);
  const fingers = new RegExp(`^${prefix}(Hand|Thumb|Index|Mid|Ring|Pinky)`);
  const held = vertices.filter((vertex) => weightOf(vertex, fingers) > 0.6);
  const center = average(held.map(({ position }) => position.clone()));
  const bone = root.listNodes().find((node) => node.getName() === hand);

  // Куда уходит рука: по ней и по взгляду героя строится всё остальное.
  const arm = center
    .clone()
    .sub(jointAt(`${prefix}Forearm`))
    .normalize();
  const blade = forward
    .clone()
    .addScaledVector(arm, -forward.dot(arm))
    .normalize()
    .applyAxisAngle(arm, fist * DEGREES);
  const palm = blade.clone().cross(arm).normalize();
  const [forearm, rest] = [bone.getParentNode(), bone].map(worldRotation);
  return {
    bone,
    center,
    arm,
    blade,
    palm,
    /**
     * Поворот кости кисти, при котором запястье поднимает клинок на `raise` градусов и отводит
     * его от тела на `turn`.
     */
    bendWrist({ raise = 0, turn = 0 }) {
      const wrist = new Quaternion()
        .setFromAxisAngle(arm, turn * DEGREES)
        .multiply(new Quaternion().setFromAxisAngle(palm, -raise * DEGREES));
      return forearm.clone().invert().multiply(wrist).multiply(rest).normalize().toArray();
    },
  };
};

/**
 * Отмечает место под оружие в правом кулаке. Вызывать для готового героя: он уже в метрах,
 * смотрит на +z и стоит в исходной позе.
 *
 * Куда направлен клинок, решает поворот кисти, а не меча в ней: иначе рукоять проткнула бы
 * ладонь. Обычные движения кисть не трогают, поэтому игра поворачивает её один раз, вместе с
 * оружием; стойка и атака с оружием ведут её сами.
 *
 * @param grip   `hand` и `fist` — см. createGrip; `shift` — поправка места: к острию, к костяшкам
 *   и к ладони, метры; `raise` и `turn` — как запястье согнуто в обычных движениях
 */
export const addWeaponSocket =
  (grip = {}) =>
  (document) => {
    const { bone, center, arm, blade, palm, bendWrist } = createGrip(document, grip, FORWARD);
    const { shift = [0, 0, 0] } = grip;
    const place = holdBasis(blade, arm);
    place.setPosition(
      center
        .addScaledVector(blade, shift[0])
        .addScaledVector(arm, shift[1])
        .addScaledVector(palm, shift[2]),
    );
    const local = worldMatrix(bone).invert().multiply(place);
    const [translation, rotation, scale] = [new Vector3(), new Quaternion(), new Vector3()];
    local.decompose(translation, rotation, scale);
    bone.addChild(
      document
        .createNode(SOCKET)
        .setTranslation(translation.toArray())
        .setRotation(rotation.toArray())
        // Оружие уже в метрах, а кости унаследовали масштаб героя.
        .setScale(scale.toArray())
        .setExtras({ hand: bendWrist(grip) }),
    );
  };
