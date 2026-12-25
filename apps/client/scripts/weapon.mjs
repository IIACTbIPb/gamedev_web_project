import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { readBody } from './skinned-body.mjs';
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
 * Ставит оружие из генератора рукоятью в начало координат. Генератор отдаёт его стоймя,
 * остриём вверх и плашмя к +x.
 *
 * @param length  длина целиком, метры
 * @param handle  нижний и верхний концы рукояти по её середине: [высота, z] в долях высоты
 * @param edge    куда в исходнике смотрит лезвие: 1 — на +z, −1 — на −z
 * @param thickness во сколько раз изменить толщину: генератор лепит клинки пухлыми
 */
export const forgeWeapon =
  ({ length, handle, edge = 1, thickness = 1 }) =>
  (document) => {
    const root = document.getRoot();
    const [scene] = root.listScenes();
    const node = root.listNodes().find((candidate) => candidate.getMesh());
    const mesh = node.getMesh();
    const world = worldMatrix(node);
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
      primitive.getMaterial()?.setMetallicFactor(METALLIC);
    }

    for (const child of scene.listChildren()) scene.removeChild(child);
    scene.addChild(document.createNode('WeaponMesh').setMesh(mesh));
  };

/** Добавляет в клип дорожку, которая ведёт кость через повороты `keys`: [доля клипа, поворот]. */
const rotateThrough = (document, clip, bone, keys) => {
  const root = document.getRoot();
  const animation = root.listAnimations().find((candidate) => candidate.getName() === clip);
  if (!animation) throw new Error(`Нет клипа «${clip}» для поворота кисти`);
  const input = animation.listSamplers()[0].getInput();
  const [buffer] = root.listBuffers();
  const duration = input.getScalar(input.getCount() - 1);
  const values = Array.from({ length: input.getCount() }, (_, i) => {
    const at = input.getScalar(i) / duration;
    const next = keys.findIndex(([moment]) => moment > at);
    if (next <= 0) return keys.at(next).at(1).toArray();
    const [[start, from], [end, to]] = [keys[next - 1], keys[next]];
    const t = (at - start) / (end - start);
    return from
      .clone()
      .slerp(to, t * t * (3 - 2 * t))
      .toArray();
  }).flat();
  const output = document
    .createAccessor()
    .setType('VEC4')
    .setArray(new Float32Array(values))
    .setBuffer(buffer);
  const sampler = document.createAnimationSampler().setInput(input).setOutput(output);
  const channel = document
    .createAnimationChannel()
    .setTargetNode(bone)
    .setTargetPath('rotation')
    .setSampler(sampler);
  animation.addSampler(sampler).addChannel(channel);
};

/**
 * Отмечает место под оружие в правом кулаке. Вызывать для готового героя: он уже в метрах,
 * смотрит на +z и стоит в исходной позе. Рука опущена, ладонь к бедру: рукоять лежит в кулаке
 * спереди назад, клинок выходит со стороны большого пальца, лезвие смотрит туда же, куда
 * костяшки.
 *
 * Куда направлен клинок, решает поворот кисти, а не меча в ней: иначе рукоять проткнула бы
 * ладонь. Движения кисть не трогают, поэтому игра поворачивает её один раз, вместе с оружием;
 * исключения — в `poses`.
 *
 * @param hand   кость кисти
 * @param fist   куда развёрнут сам кулак: больше нуля — от тела, градусы. Смотреть по сетке:
 *   рукоять выходит между большим и указательным пальцами
 * @param shift  поправка места: к острию, к костяшкам и к ладони, метры
 * @param raise  на сколько градусов запястье поднимает клинок
 * @param turn   на сколько градусов запястье отводит его от тела
 * @param poses  свои `raise` и `turn` для отдельных движений: имя клипа → ключи
 *   [доля клипа, углы]; углы, которых в ключе нет, берутся общие
 */
export const addWeaponSocket =
  ({ hand = 'R_Hand', fist = 0, shift = [0, 0, 0], raise = 0, turn = 0, poses = {} } = {}) =>
  (document) => {
    const { root, vertices, weightOf, jointAt } = readBody(document);
    const prefix = hand.slice(0, 2);
    const fingers = new RegExp(`^${prefix}(Hand|Thumb|Index|Mid|Ring|Pinky)`);
    const held = vertices.filter((vertex) => weightOf(vertex, fingers) > 0.6);
    const center = average(held.map(({ position }) => position.clone()));

    // Куда уходит рука: по ней и по взгляду героя строится всё остальное.
    const arm = center
      .clone()
      .sub(jointAt(`${prefix}Forearm`))
      .normalize();
    const blade = FORWARD.clone()
      .addScaledVector(arm, -FORWARD.dot(arm))
      .normalize()
      .applyAxisAngle(arm, fist * DEGREES);
    const palm = blade.clone().cross(arm).normalize();
    const place = holdBasis(blade, arm);
    place.setPosition(
      center
        .addScaledVector(blade, shift[0])
        .addScaledVector(arm, shift[1])
        .addScaledVector(palm, shift[2]),
    );

    const bone = root.listNodes().find((node) => node.getName() === hand);
    const local = worldMatrix(bone).invert().multiply(place);
    const [translation, rotation, scale] = [new Vector3(), new Quaternion(), new Vector3()];
    local.decompose(translation, rotation, scale);

    const [forearm, rest] = [bone.getParentNode(), bone].map(worldRotation);
    /** Поворот кости кисти, при котором запястье согнуто на эти углы. */
    const bendWrist = (angles) => {
      const wrist = new Quaternion()
        .setFromAxisAngle(arm, angles.turn * DEGREES)
        .multiply(new Quaternion().setFromAxisAngle(palm, -angles.raise * DEGREES));
      return forearm.clone().invert().multiply(wrist).multiply(rest).normalize();
    };
    for (const [clip, keys] of Object.entries(poses)) {
      const turns = keys.map(([moment, angles]) => [moment, bendWrist({ raise, turn, ...angles })]);
      rotateThrough(document, clip, bone, turns);
    }
    bone.addChild(
      document
        .createNode(SOCKET)
        .setTranslation(translation.toArray())
        .setRotation(rotation.toArray())
        // Оружие уже в метрах, а кости унаследовали масштаб героя.
        .setScale(scale.toArray())
        .setExtras({ hand: bendWrist({ raise, turn }).toArray() }),
    );
  };
