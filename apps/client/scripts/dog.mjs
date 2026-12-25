import { Matrix4, Quaternion, Vector3 } from 'three';
import { readBody } from './skinned-body.mjs';
import { createDogClips } from './dog-motion.mjs';

/**
 * Собака из генератора: сетка и веса лап — его, а кости и движения свои. У генератора для
 * четвероногих есть только шаг, а суставы туловища стоят как попало.
 *
 * Все кости в исходной позе стоят ровно, без поворотов, поэтому поворот кости в клипе — это
 * поворот от исходной позы. Оси: вперёд — +z, влево — +x. Длины — в единицах исходника, длина
 * собаки от носа до хвоста — единица.
 */

/** Туловище и голова: сустав, родитель и место [вверх, вперёд]. */
const TRUNK = [
  { name: 'hips', parent: 'root', at: [0.36, -0.25] },
  { name: 'spine', parent: 'hips', at: [0.4, -0.08] },
  { name: 'chest', parent: 'spine', at: [0.38, 0.07] },
  { name: 'neck', parent: 'chest', at: [0.4, 0.2] },
  { name: 'head', parent: 'neck', at: [0.51, 0.29] },
];
/**
 * Где одна часть туловища переходит в другую: плоскость через сустав, `toward` — куда она
 * смотрит [вверх, вперёд], `soft` — половина ширины перехода.
 */
const JOINTS = [
  { toward: [0, 1], soft: 0.09 },
  { toward: [0, 1], soft: 0.08 },
  { toward: [0.35, 0.94], soft: 0.08 },
  { toward: [0.35, 0.94], soft: 0.045 },
];
/** Кости генератора, которые переходят в свои. Остальные делит между собой туловище. */
const LIMBS = {
  frontL: ['bone_8', 'tripo::0_Left_Limb_0', 'tripo::0_Left_Limb_1'],
  frontR: ['bone_5', 'tripo::0_Right_Limb_0', 'tripo::0_Right_Limb_1'],
  hindL: [0, 1, 2, 3].map((i) => `tripo::1_Left_Limb_${i}`),
  hindR: [0, 1, 2, 3].map((i) => `tripo::1_Right_Limb_${i}`),
};
const PARTS = { front: ['', 'Knee', 'Paw'], hind: ['', 'Knee', 'Hock', 'Paw'] };
const TAIL = { tail: 'bone_19', tailTip: 'bone_20' };

const X = new Vector3(1, 0, 0);
const smoothstep = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Базис кости вдоль `axis`: колено гнётся вокруг `side`. */
const basis = (axis, side) => {
  const x = side.clone().addScaledVector(axis, -side.dot(axis)).normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, axis, x.clone().cross(axis)),
  );
};

/** Свой скелет: у кости имя, родитель и место в исходной позе. */
const createBones = (body) => {
  const bones = [{ name: 'root', parent: null, at: new Vector3() }];
  for (const { name, parent, at } of TRUNK) bones.push({ name, parent, at: new Vector3(0, ...at) });
  for (const [limb, sources] of Object.entries(LIMBS)) {
    const isFront = limb.startsWith('front');
    const parts = PARTS[isFront ? 'front' : 'hind'];
    sources.forEach((source, i) => {
      const parent =
        i > 0 ? limb.slice(0, -1) + parts[i - 1] + limb.at(-1) : isFront ? 'chest' : 'hips';
      const name = limb.slice(0, -1) + parts[i] + limb.at(-1);
      bones.push({ name, parent, at: body.jointAt(source), source });
    });
  }
  bones.push({
    name: 'tail',
    parent: 'hips',
    at: body.jointAt(TAIL.tail).setX(0),
    source: TAIL.tail,
  });
  bones.push({
    name: 'tailTip',
    parent: 'tail',
    at: body.jointAt(TAIL.tailTip).setX(0),
    source: TAIL.tailTip,
  });
  return bones;
};

/** Веса вершины: лапы и хвост — от генератора, туловище делится по суставам хребта. */
const getWeights = (vertex, names, bones) => {
  const weights = new Map();
  let trunk = 0;
  vertex.bones.forEach((bone, k) => {
    const own = bones.find(({ source }) => source === names[bone]);
    if (own) weights.set(own.name, (weights.get(own.name) ?? 0) + vertex.weights[k]);
    else trunk += vertex.weights[k];
  });
  JOINTS.forEach(({ toward: [up, forward], soft }, i) => {
    const [y, z] = TRUNK[i + 1].at;
    const side = (vertex.position.y - y) * up + (vertex.position.z - z) * forward;
    const passed = smoothstep(-soft, soft, side);
    weights.set(TRUNK[i].name, trunk * (1 - passed));
    trunk *= passed;
  });
  weights.set(TRUNK.at(-1).name, trunk);
  const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((sum, [, weight]) => sum + weight, 0);
  return top.map(([name, weight]) => [name, weight / total]);
};

/**
 * Ставит скелет в позу, см. dog-motion.mjs. Лапы задаются точкой на земле, а суставы над ней
 * считаются сами: так лапа стоит на месте, что бы ни делал корпус.
 */
const createPoser = (bones, pads) => {
  const bone = (name) => bones.find((entry) => entry.name === name);
  const rest = (name) => bone(name).at.clone();

  const legs = Object.keys(LIMBS).map((limb) => {
    const isFront = limb.startsWith('front');
    const [side, kind] = [limb.at(-1), limb.slice(0, -1)];
    const names = PARTS[kind].map((part) => kind + part + side);
    const joints = names.map(rest);
    return { limb, isFront, names, joints, pad: pads[limb], base: isFront ? 'chest' : 'hips' };
  });

  return ({ move = [0, 0, 0], turns = {}, paws = {}, hock = {} }) => {
    /** Мировые повороты и места костей. */
    const world = new Map();
    const place = (name, rotation) => {
      const { parent, at } = bone(name);
      const above = world.get(parent);
      const position = above
        ? at.clone().sub(bone(parent).at).applyQuaternion(above.rotation).add(above.position)
        : new Vector3(...move);
      world.set(name, { position, rotation });
    };
    const turnOf = (name) => {
      const [x = 0, y = 0, z = 0] = turns[name] ?? [];
      return new Quaternion()
        .setFromAxisAngle(new Vector3(0, 1, 0), y)
        .multiply(new Quaternion().setFromAxisAngle(X, x))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z));
    };
    const follow = (name) =>
      place(
        name,
        (world.get(bone(name).parent)?.rotation.clone() ?? new Quaternion()).multiply(turnOf(name)),
      );
    for (const name of ['root', ...TRUNK.map((entry) => entry.name), 'tail', 'tailTip'])
      follow(name);

    const root = world.get('root');
    for (const { limb, isFront, names, joints, pad, base } of legs) {
      const target = paws[limb];
      const pitch = new Quaternion().setFromAxisAngle(X, target.pitch ?? 0);
      const paw = root.rotation.clone().multiply(pitch);
      // Лапа поворачивается вокруг подушечки; её точка задана в осях корня.
      const wrist = joints
        .at(-1)
        .clone()
        .sub(pad)
        .applyQuaternion(pitch)
        .add(new Vector3(pad.x + (target.out ?? 0), target.up ?? 0, target.forward))
        .applyQuaternion(root.rotation)
        .add(root.position);
      const side = X.clone().applyQuaternion(world.get(base).rotation);

      place(names[0], new Quaternion());
      const start = world.get(names[0]).position;
      let end = wrist;
      let bent;
      if (!isFront) {
        // Плюсна: от лапы вверх и назад.
        const length = joints[2].distanceTo(joints[3]);
        const lean = hock[limb] ?? 0.42;
        bent = new Vector3(0, Math.cos(lean), -Math.sin(lean)).applyQuaternion(root.rotation);
        end = wrist.clone().addScaledVector(bent, length);
      }
      const [upper, lower] = [joints[0].distanceTo(joints[1]), joints[1].distanceTo(joints[2])];
      const reach = end.clone().sub(start);
      const distance = Math.min(
        (upper + lower) * 0.995,
        Math.max(Math.abs(upper - lower) * 1.1, reach.length()),
      );
      reach.normalize();
      const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
      // Локоть смотрит назад, колено — вперёд.
      const pole = side
        .clone()
        .cross(reach)
        .multiplyScalar(isFront ? 1 : -1)
        .normalize();
      const middle = start
        .clone()
        .addScaledVector(reach, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));

      const aim = (name, from, to, restFrom, restTo) => {
        const now = basis(to.clone().sub(from).normalize(), side);
        const before = basis(restTo.clone().sub(restFrom).normalize(), X);
        world.set(name, { position: from, rotation: now.multiply(before.invert()) });
      };
      const stop = start.clone().addScaledVector(reach, distance);
      aim(names[0], start, middle, joints[0], joints[1]);
      aim(names[1], middle, stop, joints[1], joints[2]);
      if (!isFront) aim(names[2], stop, stop.clone().sub(bent), joints[2], joints[3]);
      world.set(names.at(-1), { position: wrist, rotation: paw });
    }

    return Object.fromEntries(
      bones.map(({ name, parent }) => [
        name,
        (world.get(parent)?.rotation.clone().invert() ?? new Quaternion())
          .multiply(world.get(name).rotation)
          .normalize(),
      ]),
    );
  };
};

/** Подушечка лапы: середина того, чем она касается земли. */
const findPads = ({ vertices, names }) =>
  Object.fromEntries(
    Object.entries(LIMBS).map(([limb, sources]) => {
      const sole = vertices.filter(
        ({ position, bones, weights }) =>
          position.y < 0.03 &&
          names[bones[weights.indexOf(Math.max(...weights))]] === sources.at(-1),
      );
      const [x, z] = ['x', 'z'].map((axis) => {
        const values = sole.map(({ position }) => position[axis]);
        return (Math.min(...values) + Math.max(...values)) / 2;
      });
      return [limb, new Vector3(x, 0, z)];
    }),
  );

const FRAME_RATE = 30;

/**
 * @param height высота в холке, метры
 */
export const prepareDog =
  ({ height }) =>
  (document) => {
    const root = document.getRoot();
    const body = readBody(document);
    const bones = createBones(body);
    const buffer = root.listBuffers()[0];
    const accessor = (type, array) =>
      document.createAccessor().setType(type).setArray(array).setBuffer(buffer);

    // Холка — верх спины над лопатками.
    const withers = Math.max(
      ...body.vertices
        .filter(({ position }) => position.z > 0.04 && position.z < 0.12)
        .map(({ position }) => position.y),
    );
    const size = height / withers;

    const nodes = new Map(bones.map(({ name }) => [name, document.createNode(name)]));
    for (const { name, parent, at } of bones) {
      const origin = parent ? bones.find((entry) => entry.name === parent).at : new Vector3();
      nodes.get(name).setTranslation(at.clone().sub(origin).toArray());
      if (parent) nodes.get(parent).addChild(nodes.get(name));
    }
    const skin = document
      .createSkin('Dog')
      .setInverseBindMatrices(
        accessor(
          'MAT4',
          new Float32Array(
            bones.flatMap(({ at }) => new Matrix4().makeTranslation(at.clone().negate()).toArray()),
          ),
        ),
      );
    for (const { name } of bones) skin.addJoint(nodes.get(name));

    const { primitive, mesh, vertices, names } = body;
    // На стыках развёртки вершины двоятся. Веса у двойников должны совпасть до последнего знака и
    // стоять в одном порядке, иначе в движении между ними просвечивает фон.
    const shared = new Map();
    const weights = vertices.map((vertex) => {
      const place = vertex.position
        .toArray()
        .map((value) => value.toFixed(5))
        .join();
      if (!shared.has(place))
        shared.set(place, { position: vertex.position, weights: getWeights(vertex, names, bones) });
      const twin = shared.get(place);
      vertex.position.copy(twin.position);
      return twin.weights;
    });
    const fill = (pick) =>
      weights.flatMap((entries) => Array.from({ length: 4 }, (_, i) => pick(entries[i])));
    primitive
      .setAttribute(
        'POSITION',
        accessor('VEC3', new Float32Array(vertices.flatMap(({ position }) => position.toArray()))),
      )
      .setAttribute(
        'NORMAL',
        accessor('VEC3', new Float32Array(vertices.flatMap(({ normal }) => normal.toArray()))),
      )
      .setAttribute(
        'JOINTS_0',
        accessor(
          'VEC4',
          new Uint8Array(
            fill((entry) => bones.findIndex(({ name }) => name === (entry?.[0] ?? 'root'))),
          ),
        ),
      )
      .setAttribute(
        'WEIGHTS_0',
        accessor('VEC4', new Float32Array(fill((entry) => entry?.[1] ?? 0))),
      );

    const own = new Set(nodes.values());
    for (const node of root.listNodes()) if (!own.has(node)) node.dispose();
    for (const old of root.listSkins()) if (old !== skin) old.dispose();
    for (const old of root.listAnimations()) old.dispose();
    const model = document
      .createNode('Dog')
      .setScale([size, size, size])
      .addChild(nodes.get('root'))
      .addChild(document.createNode('DogMesh').setMesh(mesh).setSkin(skin));
    root.listScenes()[0].addChild(model);

    // Шерсть не металл, а карту блеска генератор для неё не делает.
    for (const material of root.listMaterials())
      material.setMetallicFactor(0).setRoughnessFactor(0.85);

    const pads = findPads(body);
    const pose = createPoser(bones, pads);
    for (const [name, { seconds, at }] of Object.entries(createDogClips(size))) {
      const steps = Math.max(6, Math.round(seconds * FRAME_RATE));
      const frames = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
      const poses = frames.map(pose);
      const times = accessor(
        'SCALAR',
        new Float32Array(frames.map((_, i) => (seconds * i) / steps)),
      );
      const animation = document.createAnimation(name);
      const track = (node, path, type, values) => {
        const sampler = document
          .createAnimationSampler()
          .setInput(times)
          .setOutput(accessor(type, new Float32Array(values)));
        const channel = document
          .createAnimationChannel()
          .setTargetNode(node)
          .setTargetPath(path)
          .setSampler(sampler);
        animation.addSampler(sampler).addChannel(channel);
      };
      for (const { name: joint } of bones) {
        // Соседние кватернионы — в одной полусфере, иначе кость провернётся дальним путём.
        let previous;
        track(
          nodes.get(joint),
          'rotation',
          'VEC4',
          poses.flatMap((rotations) => {
            const rotation = rotations[joint];
            if (previous && previous.dot(rotation) < 0)
              rotation.set(-rotation.x, -rotation.y, -rotation.z, -rotation.w);
            previous = rotation;
            return rotation.toArray();
          }),
        );
      }
      track(
        nodes.get('root'),
        'translation',
        'VEC3',
        frames.flatMap(({ move = [0, 0, 0] }) => move),
      );
    }
  };
