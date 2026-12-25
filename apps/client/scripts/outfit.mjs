import { Matrix4, Quaternion, Vector3 } from 'three';
import sharp from 'sharp';
import { pitchTurn, rollTurn, yawTurn } from './body-rig.mjs';
import { straightenHead } from './posture.mjs';
import {
  averageSkin,
  createSurface,
  matchGloss,
  matchTone,
  mixBones,
  readImage,
  replaceHead,
} from './head.mjs';
import { createHandCut, createHands } from './hands.mjs';
import { bulge, readBody } from './skinned-body.mjs';
import { footYaw, getStance } from './stance.mjs';
import { createNeckLevel, moveJoints } from './skeleton.mjs';

/**
 * Одежда героя. Скелет, анимации и голова у героя одни на все наряды, а доспех — это
 * только тело. Генератор выдаёт доспех вместе с чужой головой, в своей позе и с чуть
 * другими пропорциями; здесь он пересаживается на скелет героя. Голову и кисти герой носит свои.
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
 * Добавляет к герою отдельные голову с шеей, в двух видах, и кисти рук — их показывают вместе
 * с доспехом, а целое тело в обычной одежде тогда прячут. Шея книзу сужена, чтобы не протыкать
 * воротник, а запястья — чтобы не протыкать наручи.
 */
export const addSharedParts =
  ({ joints }) =>
  async (document) => {
    const body = readBody(document);
    const { root, skin, vertices, indices, weightOf, jointAt } = body;
    const neck = jointAt('NeckTwist01');
    const getLevel = createNeckLevel(neck);
    const radius = ({ position }) => Math.hypot(position.x - neck.x, position.z - neck.z);
    const isHead = (vertex) =>
      weightOf(vertex, HEAD_BONES) > 0.5 ||
      (getLevel(vertex.position) > 0.808 && radius(vertex) < 0.075);
    const head = filterTriangles(indices, (triangle) => triangle.every((i) => isHead(vertices[i])));

    // Под открытый ворот голова берёт с запасом и кожу вокруг шеи — но не одежду.
    const isSkin = await createColorTest(
      body.primitive.getMaterial().getBaseColorTexture(),
      isSkinColor,
    );
    const isBare = (vertex) =>
      isHead(vertex) ||
      (getLevel(vertex.position) > 0.775 && radius(vertex) < 0.115 && isSkin(vertex.uv));
    const openHead = filterTriangles(indices, (triangle) =>
      triangle.every((i) => isBare(vertices[i])),
    );

    // Лицо закреплено за головой целиком, шея — отчасти: по этому и отличаем, что сужать.
    const getNeckShare = (vertex) => Math.min(1, (1 - weightOf(vertex, HEAD_BONES)) / 0.3);
    const shaped = vertices.map((vertex) => {
      const { position } = vertex;
      const share = getNeckShare(vertex);
      const level = getLevel(position);
      if (level > 0.9 || radius(vertex) > 0.075 || share < 0.01) return vertex;
      const taper =
        1 -
        0.26 * Math.min(1, (0.9 - level) / 0.03) -
        0.3 * Math.min(1, Math.max(0, 0.868 - level) / 0.036);
      const fitted = Math.min(taper, level < COLLAR.top ? COLLAR.radius / radius(vertex) : 1);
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
    const hands = createHands(body, joints);
    // Под глухой воротник шея сужена, под открытый — такая же, как у самого героя.
    for (const [name, list, triangles] of [
      ['HeadMesh', shaped, head],
      ['OpenHeadMesh', vertices, openHead],
      ['HandsMesh', hands.vertices, filterTriangles(indices, hands.isHand)],
    ])
      bodyNode.getParentNode().addChild(
        addSkinnedMesh(document, {
          name,
          skin,
          vertices: list,
          indices: triangles,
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

/** Для каждой кости — матрица, переносящая её часть доспеха в исходную позу героя. */
const createTransfers = (hero, armor, { wrists, stance }) => {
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
    const bend = (at, names) => bulge(...names.map((name) => at(prefix + name))).direction;

    const legNames = ['Thigh', 'Calf', 'Foot'];
    const { knee, shin } = stance[prefix];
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

/** Без поправок: броня без наплечников или они и так ровные. */
const NO_FIX = { turn: 0, roll: 0, pitch: 0, forward: 0, up: 0 };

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
  const getLevel = createNeckLevel(hero.jointAt('NeckTwist01'));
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
      const amount = hero.weightOf(vertex, pattern) * fade(0.7, 0.77, getLevel(vertex.position));
      if (amount === 0) continue;
      const eased = new Quaternion().slerp(rotation, amount);
      vertex.position.sub(pivot).applyQuaternion(eased).add(pivot).addScaledVector(shift, amount);
      vertex.normal.applyQuaternion(eased);
    }
    return vertex;
  };
};

const isSkinColor = (red, green, blue) =>
  red > 80 && red > green * 1.2 && green > blue * 1.08 && green > 38;
const isSteelColor = (red, green, blue) =>
  Math.min(red, green, blue) > 0.7 * Math.max(red, green, blue);

/** Проверка цвета в точке текстуры: по нему узнаём чужую кожу и сталь. */
const createColorTest = async (texture, isColor) => {
  const { data, info } = await sharp(texture.getImage(), { failOn: 'none' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixel = (value, size) => Math.min(size - 1, Math.max(0, Math.floor(value * size)));
  return ([u, v]) => {
    const offset = (pixel(v, info.height) * info.width + pixel(u, info.width)) * 3;
    return isColor(...data.subarray(offset, offset + 3));
  };
};

/**
 * Открытый ворот: шею и ключицы показывает сам герой, а кожа доспеха вокруг ложится точно на
 * его тело, движется с теми же костями и получает тот же тон и блеск.
 */
const openCollar = async (hero, { vertices, material, isSkin, getLevel, getRadius }) => {
  const heroTriangles = [];
  for (let i = 0; i < hero.indices.length; i += 3) {
    const corners = hero.indices.slice(i, i + 3);
    if (corners.every((k) => getLevel(hero.vertices[k].position) > 0.72))
      heroTriangles.push(corners);
  }
  const findOnHero = createSurface(hero.vertices, heroTriangles);
  const isNear = (position) => getLevel(position) > 0.76 && getRadius(position) < 0.13;

  // На швах текстуры вершины стоят по нескольку в одном месте: сдвинуть только «кожаную» —
  // значит открыть щель между кожей и ремнём.
  const getPlace = ({ position }) =>
    position
      .toArray()
      .map((value) => value.toFixed(3))
      .join();
  const skinPlaces = new Set(vertices.filter(({ uv }) => isSkin(uv)).map(getPlace));
  const fitted = vertices.map((vertex) => {
    const { position, normal } = vertex;
    if (!isNear(position) || !skinPlaces.has(getPlace(vertex))) return vertex;
    const place = findOnHero(position);
    const amount =
      fade(0.76, 0.8, getLevel(position)) *
      (1 - fade(0.1, 0.13, getRadius(position))) *
      (1 - fade(0.025, 0.04, place.point.distanceTo(position)));
    if (amount === 0) return vertex;
    const direction = place.corners
      .reduce(
        (sum, corner, i) => sum.addScaledVector(corner.normal, place.shares.getComponent(i)),
        new Vector3(),
      )
      .normalize();
    return {
      ...vertex,
      // Чуть выше тела героя: его кожа продолжается под доспехом и закрывает щели на стыке.
      position: position
        .clone()
        .lerp(place.point.clone().addScaledVector(direction, 0.0012), amount),
      normal: normal.clone().lerp(direction, amount).normalize(),
      ...(amount > 0.5 && mixBones(place, 0, 0)),
    };
  });

  const own = hero.primitive.getMaterial();
  const [ownColors, ownGloss] = await Promise.all(
    [own.getBaseColorTexture(), own.getMetallicRoughnessTexture()].map((t) => readImage(t)),
  );
  const [color, gloss] = [material.getBaseColorTexture(), material.getMetallicRoughnessTexture()];
  const colors = await readImage(color);
  const roughness = await readImage(gloss, colors.width, colors.height);
  const heroSkin = hero.vertices.filter(({ position }) => isNear(position));
  const level =
    heroSkin.reduce((sum, { uv }) => sum + ownGloss.sample(...uv)[1], 0) / heroSkin.length;
  // Сначала блеск: кожу он узнаёт по исходным цветам.
  matchGloss(roughness, colors, level);
  matchTone(
    colors,
    averageSkin(hero.vertices, ownColors, isNear),
    averageSkin(vertices, colors, isNear),
  );
  for (const [texture, { data, width, height, channels }] of [
    [color, colors],
    [gloss, roughness],
  ]) {
    const image = await sharp(data, { raw: { width, height, channels } }).png().toBuffer();
    texture.setImage(image).setMimeType('image/png');
  }
  return fitted;
};

/**
 * Превращает документ героя в доспех: остаются скелет в исходной позе и тело доспеха без
 * головы и кистей. Кости называются так же, поэтому в игре меш просто вешается на скелет героя.
 *
 * @param armorDocument доспех из генератора со скелетом
 * @param hero описание героя, на которого надевают: суставы, посадка головы, стойка
 * @param heroHead документ с отдельной головой героя, если она есть
 * @param collar `closed` — глухой воротник, кожа под ним срезается; `open` — шея и ключицы
 *   открыты, их показывает сам герой
 * @param pauldrons поправка к наплечникам, см. createPauldronFix
 * @param wrists настоящие места запястий доспеха: генератор ставит их мимо
 */
export const fitArmor =
  (
    armorDocument,
    {
      hero: { joints = {}, head, stance, newHead },
      heroHead,
      collar = 'closed',
      wrists = {},
      pauldrons = NO_FIX,
    },
  ) =>
  async (document) => {
    const isOpen = collar === 'open';
    // Открытую шею сверяем с настоящим телом героя, а оно уже с новой головой.
    if (isOpen && heroHead) await replaceHead(heroHead, { ...newHead, head })(document);
    straightenHead(head)(document);
    moveJoints(document.getRoot().listSkins()[0], joints);
    const [hero, armor] = [readBody(document), readBody(armorDocument)];
    const transfers = createTransfers(hero, armor, { wrists, stance: getStance(hero, stance) });
    const boneIndex = armor.names.map((name) => hero.names.indexOf(name));
    if (boneIndex.includes(-1)) throw new Error('Скелеты доспеха и героя не совпадают');

    const fixPauldrons = createPauldronFix(hero, pauldrons);
    let vertices = armor.vertices.map((vertex) => {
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
    const [isSkin, isSteel] = await Promise.all(
      [isSkinColor, isSteelColor].map((test) =>
        createColorTest(source.getBaseColorTexture(), test),
      ),
    );
    const neck = hero.jointAt('NeckTwist01');
    const headWeight = armor.vertices.map((v) => armor.weightOf(v, /Head|Eye|Facial|NeckTwist02/));
    const getLevel = createNeckLevel(neck);
    const getRadius = ({ x, z }) => Math.hypot(x - neck.x, z - neck.z);
    // Что показывает голова героя, у доспеха лишнее. Под открытым воротом — только кожа.
    const covered = isOpen ? { level: 0.815, radius: 0.068 } : { level: 0.835, radius: 0.075 };
    const isLeftover = (i) => {
      const { position, uv } = vertices[i];
      if (getLevel(position) <= covered.level || getRadius(position) >= covered.radius)
        return false;
      return isSkin(uv) || headWeight[i] > 0.4;
    };
    const isAboveCollar = (i) => headWeight[i] > 0.5 && getLevel(vertices[i].position) > COLLAR.top;
    const isOwnHand = createHandCut(hero, vertices, { isSkin, isSteel });
    const indices = filterTriangles(
      armor.indices,
      (triangle) =>
        !isOwnHand(triangle) &&
        !triangle.some(isAboveCollar) &&
        !triangle.every((i) => headWeight[i] > 0.5) &&
        triangle.filter(isLeftover).length < (isOpen ? 3 : 2),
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

    if (isOpen)
      vertices = await openCollar(hero, { vertices, material, isSkin, getLevel, getRadius });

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
      }).setExtras({ collar }),
    );
    heroNode.dispose();
    hero.mesh.dispose();
    for (const animation of root.listAnimations()) animation.dispose();
  };
