import { Matrix4, Quaternion, Vector3 } from 'three';
import sharp from 'sharp';
import { BIND_TURN, pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';
import { straightenHead } from './posture.mjs';
import { moveJoints, worldMatrix } from './skeleton.mjs';

/**
 * Одежда героя. Скелет, анимации и голова у героя одни на все наряды, а доспех — это
 * только тело. Генератор выдаёт доспех вместе с чужой головой, в своей позе и с чуть
 * другими пропорциями; здесь он пересаживается на скелет героя.
 *
 * Всё в осях исходника: модель смотрит на +x, левая сторона — −z, рост — единица.
 */
const SIDES = [
  { prefix: 'L_', outward: 1 },
  { prefix: 'R_', outward: -1 },
];
const DEGREES = Math.PI / 180;
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(1, 0, 0);
/** Отражения в игре приглушены, и чистый металл выглядел бы почти чёрным. */
const METALLIC = 0.35;
const HEAD_BONES = /Head|Eye|Facial/;
/** Просвет воротника: шея под ним не шире, а у доспеха выше него ничего не остаётся. */
const COLLAR = { radius: 0.038, top: 0.897 };

/** Меш в исходной позе: вершины в мировых координатах и кости, которые их держат. */
const readBody = (document) => {
  const root = document.getRoot();
  const [skin] = root.listSkins();
  const [mesh] = root.listMeshes();
  const [primitive] = mesh.listPrimitives();
  const joints = skin.listJoints();
  const names = joints.map((joint) => joint.getName());
  const inverseBind = skin.getInverseBindMatrices();
  const binds = joints.map(worldMatrix);
  const skinning = binds.map((bind, i) =>
    bind.clone().multiply(new Matrix4().fromArray(inverseBind.getElement(i, []))),
  );
  const read = (name, i) => primitive.getAttribute(name).getElement(i, []);
  const count = primitive.getAttribute('POSITION').getCount();
  const vertices = Array.from({ length: count }, (_, i) => {
    const bones = read('JOINTS_0', i);
    const weights = read('WEIGHTS_0', i);
    const [source, sourceNormal] = [read('POSITION', i), read('NORMAL', i)];
    const position = new Vector3();
    const normal = new Vector3();
    bones.forEach((bone, k) => {
      if (weights[k] === 0) return;
      const matrix = skinning[bone];
      position.addScaledVector(new Vector3(...source).applyMatrix4(matrix), weights[k]);
      normal.addScaledVector(new Vector3(...sourceNormal).transformDirection(matrix), weights[k]);
    });
    return { position, normal: normal.normalize(), uv: read('TEXCOORD_0', i), bones, weights };
  });
  /** Доля веса, приходящаяся на кости с такими именами. */
  const weightOf = (vertex, pattern) =>
    vertex.bones.reduce((sum, b, k) => sum + (pattern.test(names[b]) ? vertex.weights[k] : 0), 0);
  const jointAt = (name) => new Vector3().setFromMatrixPosition(binds[names.indexOf(name)]);
  const indices = [...primitive.getIndices().getArray()];
  return { root, skin, mesh, primitive, names, binds, vertices, indices, weightOf, jointAt };
};

const filterTriangles = (indices, keep) => {
  const kept = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = indices.slice(i, i + 3);
    if (keep(triangle)) kept.push(...triangle);
  }
  return kept;
};

/** Собирает меш из вершин в мировых координатах и вешает его на скин. */
const addSkinnedMesh = (document, { name, skin, vertices, indices, material, toSource }) => {
  const [buffer] = document.getRoot().listBuffers();
  const accessor = (type, array) =>
    document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const used = [...new Set(indices)];
  const order = new Map(used.map((old, i) => [old, i]));
  const list = used.map((i) => vertices[i]);
  const primitive = document
    .createPrimitive()
    .setMaterial(material)
    .setIndices(accessor('SCALAR', new Uint32Array(indices.map((i) => order.get(i)))));
  const attributes = [
    ['POSITION', 'VEC3', Float32Array, (v) => v.position.clone().applyMatrix4(toSource).toArray()],
    [
      'NORMAL',
      'VEC3',
      Float32Array,
      (v) => v.normal.clone().transformDirection(toSource).toArray(),
    ],
    ['TEXCOORD_0', 'VEC2', Float32Array, (v) => v.uv],
    ['JOINTS_0', 'VEC4', Uint16Array, (v) => v.bones],
    ['WEIGHTS_0', 'VEC4', Float32Array, (v) => v.weights],
  ];
  for (const [semantic, type, ArrayType, get] of attributes)
    primitive.setAttribute(semantic, accessor(type, new ArrayType(list.flatMap(get))));
  const mesh = document.createMesh(name).addPrimitive(primitive);
  return document.createNode(name).setMesh(mesh).setSkin(skin);
};

const findMeshNode = (root, mesh) => root.listNodes().find((node) => node.getMesh() === mesh);

/**
 * Добавляет к герою отдельную голову с шеей — её показывают вместе с доспехом, а целое тело
 * в обычной одежде тогда прячут. Шея книзу сужена, чтобы не протыкать воротник.
 */
export const addHead = () => (document) => {
  const body = readBody(document);
  const { root, skin, vertices, indices, weightOf, jointAt } = body;
  const neck = jointAt('NeckTwist01');
  const radius = ({ position }) => Math.hypot(position.x - neck.x, position.z - neck.z);
  const isHead = (vertex) =>
    weightOf(vertex, HEAD_BONES) > 0.5 || (vertex.position.y > 0.808 && radius(vertex) < 0.075);
  const head = filterTriangles(indices, (triangle) => triangle.every((i) => isHead(vertices[i])));

  // Лицо закреплено за головой целиком, шея — отчасти: по этому и отличаем, что сужать.
  const getNeckShare = (vertex) => Math.min(1, (1 - weightOf(vertex, HEAD_BONES)) / 0.3);
  const shaped = vertices.map((vertex) => {
    const { position } = vertex;
    const share = getNeckShare(vertex);
    if (position.y > 0.9 || radius(vertex) > 0.075 || share < 0.01) return vertex;
    const taper =
      1 -
      0.26 * Math.min(1, (0.9 - position.y) / 0.03) -
      0.3 * Math.min(1, Math.max(0, 0.868 - position.y) / 0.036);
    const fitted = Math.min(taper, position.y < COLLAR.top ? COLLAR.radius / radius(vertex) : 1);
    const narrow = 1 - (1 - fitted) * share;
    return {
      ...vertex,
      position: new Vector3(
        neck.x + 0.006 * share + (position.x - neck.x) * narrow,
        position.y,
        neck.z + (position.z - neck.z) * narrow,
      ),
    };
  });

  const bodyNode = findMeshNode(root, body.mesh).setName('BodyMesh');
  // Вершины исходника сжаты: в мировые координаты их возвращает скин, одинаково для всех костей.
  const toSource = body.binds[0]
    .clone()
    .multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, [])))
    .invert();
  bodyNode.getParentNode().addChild(
    addSkinnedMesh(document, {
      name: 'HeadMesh',
      skin,
      vertices: shaped,
      indices: head,
      material: body.primitive.getMaterial(),
      toSource,
    }),
  );
};

/** Базис с осью `axis`, развёрнутый лицом к `front`. */
const basis = (axis, front) => {
  const side = axis.clone().cross(front).normalize();
  return new Matrix4().makeBasis(axis, side.clone().cross(axis), side);
};
const translation = ({ x, y, z }) => new Matrix4().makeTranslation(x, y, z);

/** Переносит часть тела: из точки `from` в `to`, с поворотом и растяжением вдоль кости. */
const place = (from, to, rotation, axis, stretch = 1) => {
  const matrix = translation(to).multiply(rotation);
  if (axis) {
    const along = basis(axis, Math.abs(axis.x) < 0.9 ? FORWARD : UP);
    matrix
      .multiply(along)
      .multiply(new Matrix4().makeScale(stretch, 1, 1))
      .multiply(along.clone().transpose());
  }
  return matrix.multiply(translation(from.clone().negate()));
};

/** Куда сустав `b` выступает из прямой между `a` и `c`: колено — вперёд, локоть — назад. */
const bulge = (a, b, c) => {
  const line = c.clone().sub(a).normalize();
  const arm = b.clone().sub(a);
  return arm.addScaledVector(line, -arm.dot(line)).normalize();
};

/** Разворот стопы — главная ось её отпечатка на земле. */
const footYaw = ({ vertices, weightOf }, prefix) => {
  const sole = vertices
    .filter((v) => v.position.y < 0.05 && weightOf(v, new RegExp(`^${prefix}(Foot|Toe)`)) > 0.5)
    .map((v) => v.position);
  const center = sole.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(sole.length);
  let [xx, zz, xz] = [0, 0, 0];
  for (const { x, z } of sole) {
    xx += (x - center.x) ** 2;
    zz += (z - center.z) ** 2;
    xz += (x - center.x) * (z - center.z);
  }
  const angle = Math.atan2(2 * xz, xx - zz) / 2;
  return Math.cos(angle) < 0 ? angle + Math.PI : angle;
};

/** Для каждой кости — матрица, переносящая её часть доспеха в исходную позу героя. */
const createTransfers = (hero, armor, wrists) => {
  const heroAt = hero.jointAt;
  const armorAt = (name) => (wrists[name] ? new Vector3(...wrists[name]) : armor.jointAt(name));
  const parts = new Map();
  const add = (name, rotation, axis, stretch) =>
    parts.set(name, {
      matrix: place(armorAt(name), heroAt(name), rotation, axis, stretch),
      rotation,
    });

  for (const { prefix, outward } of SIDES) {
    const limb = (name, next, heroFront, armorFront) => {
      const heroBone = heroAt(prefix + next).sub(heroAt(prefix + name));
      const armorBone = armorAt(prefix + next).sub(armorAt(prefix + name));
      const stretch = heroBone.length() / armorBone.length();
      const axis = armorBone.normalize();
      const rotation = basis(heroBone.normalize(), heroFront).multiply(
        basis(axis, armorFront).transpose(),
      );
      add(prefix + name, rotation, axis, stretch);
      return rotation;
    };
    const facing = (degrees) => FORWARD.clone().applyAxisAngle(UP, outward * degrees * DEGREES);
    const bend = (at, names) => bulge(...names.map((name) => at(prefix + name)));

    const legNames = ['Thigh', 'Calf', 'Foot'];
    const { knee, shin } = BIND_TURN[prefix];
    limb('Thigh', 'Calf', facing(knee), bend(armorAt, legNames));
    limb('Calf', 'Foot', facing(shin), bend(armorAt, legNames));

    const armNames = ['Upperarm', 'Forearm', 'Hand'];
    const fronts = [bend(heroAt, armNames).negate(), bend(armorAt, armNames).negate()];
    limb('Upperarm', 'Forearm', ...fronts);
    add(`${prefix}Hand`, limb('Forearm', 'Hand', ...fronts));

    // Стопу только разворачиваем: подошва и там и там лежит на земле.
    const turn = footYaw(armor, prefix) - footYaw(hero, prefix);
    const [from, to] = [armorAt(`${prefix}Foot`).setY(0), heroAt(`${prefix}Foot`).setY(0)];
    const rotation = new Matrix4().makeRotationY(turn);
    parts.set(`${prefix}Foot`, { matrix: place(from, to, rotation), rotation });
  }

  // Туловище: у таза одно направление, у груди другое, позвоночник плавно переходит.
  const trunk = (at, joint, low, high) => {
    const up = at(high).sub(at(low)).normalize();
    const toRight = at(`R_${joint}`)
      .sub(at(`L_${joint}`))
      .normalize();
    return basis(up, up.clone().cross(toRight).normalize());
  };
  const between = (...args) =>
    new Quaternion().setFromRotationMatrix(
      trunk(heroAt, ...args).multiply(trunk(armorAt, ...args).transpose()),
    );
  const [hips, chest] = [
    between('Thigh', 'Hip', 'Spine01'),
    between('Upperarm', 'Spine01', 'NeckTwist01'),
  ];
  const trunkBones = { BoneRoot: 0, Hip: 0, Pelvis: 0, Waist: 0.33, Spine01: 0.7, Spine02: 1 };
  const upperBones = { NeckTwist01: 1, NeckTwist02: 1, Head: 1, L_Clavicle: 1, R_Clavicle: 1 };
  for (const [name, share] of Object.entries({ ...trunkBones, ...upperBones }))
    add(name, new Matrix4().makeRotationFromQuaternion(hips.clone().slerp(chest, share)));

  // Вспомогательные кости движутся вместе с основной.
  const mainBone = (name) =>
    name
      .replace(/(Upperarm|Forearm|Thigh|Calf)Twist\d+/, '$1')
      .replace('ElbowShareBone', 'Forearm')
      .replace('KneeShareBone', 'Calf')
      .replace(/(Pinky|Ring|Mid|Index|Thumb)\d/, 'Hand')
      .replace('ToeBase', 'Foot')
      .replace(/FacialBone|[LR]_Eye/, 'Head');
  return armor.names.map((name) => {
    const part = parts.get(name) ?? parts.get(mainBone(name));
    if (!part) throw new Error(`Не знаю, куда перенести кость «${name}»`);
    return part;
  });
};

/** Плавный переход от 0 до 1 между `from` и `to`. */
const fade = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Ровняет наплечники: генератор лепит их по-разному, и один оказывается выше и дальше
 * другого. Поправка делится пополам: каждый идёт навстречу отражению соседа. К локтю она
 * сходит на нет, поэтому наручи остаются на месте.
 *
 * @param turn, roll общий доворот пары влево и крен вправо, градусы
 * @param pitch наклон левого назад, а правого вперёд, градусы
 * @param forward, up куда сдвинуть правый; левый идёт в обратную сторону. В долях роста
 */
const createPauldronFix = (hero, { turn, roll, pitch, forward, up }) => {
  const sides = SIDES.map(({ prefix, outward }) => {
    const pivot = hero.jointAt(`${prefix}Upperarm`);
    const rotation = yawTurn(turn)
      .multiply(pitchTurn(outward * pitch))
      .multiply(rollTurn(roll));
    const shift = new Vector3(forward, up, 0).multiplyScalar(-outward);
    return { pattern: new RegExp(`^${prefix}(Clavicle|Upperarm)`), pivot, rotation, shift };
  });
  return (vertex) => {
    for (const { pattern, pivot, rotation, shift } of sides) {
      const amount = hero.weightOf(vertex, pattern) * fade(0.7, 0.77, vertex.position.y);
      if (amount === 0) continue;
      const eased = new Quaternion().slerp(rotation, amount);
      vertex.position.sub(pivot).applyQuaternion(eased).add(pivot).addScaledVector(shift, amount);
      vertex.normal.applyQuaternion(eased);
    }
    return vertex;
  };
};

/** Кожа ли в этой точке текстуры: по ней узнаём остатки чужой шеи. */
const createSkinTest = async (texture) => {
  const { data, info } = await sharp(texture.getImage(), { failOn: 'none' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixel = (value, size) => Math.min(size - 1, Math.max(0, Math.floor(value * size)));
  return ([u, v]) => {
    const offset = (pixel(v, info.height) * info.width + pixel(u, info.width)) * 3;
    const [red, green, blue] = data.subarray(offset, offset + 3);
    return red > 80 && red > green * 1.2 && green > blue * 1.08 && green > 38;
  };
};

/**
 * Превращает документ героя в доспех: остаются скелет в исходной позе и тело доспеха без
 * головы. Кости называются так же, поэтому в игре меш просто вешается на скелет героя.
 *
 * @param armorDocument доспех из генератора со скелетом
 * @param joints, head поправки к скелету и посадке головы героя — те же, что у его модели
 * @param pauldrons поправка к наплечникам, см. createPauldronFix
 * @param wrists настоящие места запястий доспеха: генератор ставит их мимо
 */
export const fitArmor =
  (armorDocument, { joints, head, wrists, pauldrons }) =>
  async (document) => {
    straightenHead(head)(document);
    moveJoints(document.getRoot().listSkins()[0], joints);
    const [hero, armor] = [readBody(document), readBody(armorDocument)];
    const transfers = createTransfers(hero, armor, wrists);
    const boneIndex = armor.names.map((name) => hero.names.indexOf(name));
    if (boneIndex.includes(-1)) throw new Error('Скелеты доспеха и героя не совпадают');

    const fixPauldrons = createPauldronFix(hero, pauldrons);
    const vertices = armor.vertices.map((vertex) => {
      const position = new Vector3();
      const normal = new Vector3();
      vertex.bones.forEach((bone, k) => {
        const { matrix, rotation } = transfers[bone];
        const weight = vertex.weights[k];
        position.addScaledVector(vertex.position.clone().applyMatrix4(matrix), weight);
        normal.addScaledVector(vertex.normal.clone().transformDirection(rotation), weight);
      });
      const bones = vertex.bones.map((bone) => boneIndex[bone]);
      return fixPauldrons({ ...vertex, position, normal: normal.normalize(), bones });
    });

    const source = armor.primitive.getMaterial();
    const isSkin = await createSkinTest(source.getBaseColorTexture());
    const neck = hero.jointAt('NeckTwist01');
    const headWeight = armor.vertices.map((v) => armor.weightOf(v, /Head|Eye|Facial|NeckTwist02/));
    const isLeftover = (i) => {
      const { position, uv } = vertices[i];
      const distance = Math.hypot(position.x - neck.x, position.z - neck.z);
      return position.y > 0.835 && distance < 0.075 && (isSkin(uv) || headWeight[i] > 0.4);
    };
    const isAboveCollar = (i) => headWeight[i] > 0.5 && vertices[i].position.y > COLLAR.top;
    const indices = filterTriangles(
      armor.indices,
      (triangle) =>
        !triangle.some(isAboveCollar) &&
        !triangle.every((i) => headWeight[i] > 0.5) &&
        triangle.filter(isLeftover).length < 2,
    );

    const { root, skin } = hero;
    const material = document
      .createMaterial('Armor')
      .setMetallicFactor(METALLIC)
      .setRoughnessFactor(source.getRoughnessFactor())
      .setDoubleSided(true);
    const copy = (texture) =>
      document
        .createTexture(texture.getName())
        .setImage(texture.getImage())
        .setMimeType(texture.getMimeType());
    material
      .setBaseColorTexture(copy(source.getBaseColorTexture()))
      .setNormalTexture(copy(source.getNormalTexture()))
      .setMetallicRoughnessTexture(copy(source.getMetallicRoughnessTexture()));

    skin
      .getInverseBindMatrices()
      .setNormalized(false)
      .setArray(new Float32Array(hero.binds.flatMap((bind) => bind.clone().invert().toArray())));
    const heroNode = findMeshNode(root, hero.mesh);
    heroNode.getParentNode().addChild(
      addSkinnedMesh(document, {
        name: 'ArmorMesh',
        skin,
        vertices,
        indices,
        material,
        toSource: new Matrix4(),
      }),
    );
    heroNode.dispose();
    hero.mesh.dispose();
    for (const animation of root.listAnimations()) animation.dispose();
  };
