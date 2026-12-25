import { getBounds } from '@gltf-transform/core';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createAttack } from './attack.mjs';
import { createSwordAura } from './sword-aura.mjs';
import { createSwordSpin } from './sword-spin.mjs';
import { createSwordWave } from './sword-wave.mjs';
import { createGuard } from './guard.mjs';
import { closeLoop, createPoseFixes, fitStep } from './pose-fixes.mjs';
import { createLeveling } from './posture.mjs';
import { createRunCycle } from './run-cycle.mjs';
import { moveJoints } from './skeleton.mjs';
import { readBody } from './skinned-body.mjs';
import { getStance } from './stance.mjs';
import { createGrip } from './weapon.mjs';

const FRAME_RATE = 30;
/** Движения, построенные кодом. Чем движение быстрее, тем больше ключей ему нужно. */
const BUILT = {
  run: { create: createRunCycle, frameRate: 60 },
  attack: { create: createAttack, frameRate: 60, movesHand: true },
  swordAura: { create: createSwordAura, frameRate: 60, movesHand: true },
  swordSpin: { create: createSwordSpin, frameRate: 60, movesHand: true },
  swordWave: { create: createSwordWave, frameRate: 60, movesHand: true },
  guard: { create: createGuard, frameRate: 20, movesHand: true },
};
const DEGREES = Math.PI / 180;

/** Значение дорожки в произвольный момент. */
const sampleTrack = (sampler, time) => {
  const times = sampler.getInput();
  const values = sampler.getOutput();
  const last = times.getCount() - 1;
  let index = 0;
  while (index < last && times.getScalar(index + 1) <= time) index++;
  const from = values.getElement(index, []);
  if (index === last || time <= times.getScalar(index)) return from;

  const start = times.getScalar(index);
  const blend = (time - start) / (times.getScalar(index + 1) - start);
  const to = values.getElement(index + 1, []);
  if (from.length === 4)
    return new Quaternion(...from)
      .normalize()
      .slerp(new Quaternion(...to).normalize(), blend)
      .toArray();
  return from.map((value, axis) => value + (to[axis] - value) * blend);
};

/** Первый ключ бывает не на нуле: до него поза замирает, и цикл дёргается. */
const getStart = (animation) =>
  Math.min(...animation.listSamplers().map((sampler) => sampler.getInput().getMin([])[0]));

const getDuration = (animation) =>
  Math.max(...animation.listSamplers().map((sampler) => sampler.getInput().getMax([])[0]));

/** Заводит клип и возвращает функцию, которая дописывает в него дорожки костей. */
const startClip = (document, name, times) => {
  const buffer = document.getRoot().listBuffers()[0];
  const accessor = (type, values) =>
    document.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(buffer);
  const input = accessor('SCALAR', times);
  const animation = document.createAnimation(name);
  return (node, path, values) => {
    const sampler = document
      .createAnimationSampler()
      .setInput(input)
      .setOutput(accessor(path === 'rotation' ? 'VEC4' : 'VEC3', values));
    const channel = document
      .createAnimationChannel()
      .setTargetNode(node)
      .setTargetPath(path)
      .setSampler(sampler);
    animation.addSampler(sampler).addChannel(channel);
  };
};

/** Записывает позы, которые `pose` ставит по доле цикла, для всех подвижных костей. */
const bakeCycle = (addTrack, times, bones, hipsNode, pose) => {
  const rotations = new Map(bones.map((bone) => [bone, []]));
  const translations = [];
  times.forEach((_, i) => {
    pose(i / (times.length - 1));
    for (const [bone, values] of rotations) values.push(...bone.getRotation());
    translations.push(...hipsNode.getTranslation());
  });
  for (const [bone, values] of rotations) addTrack(bone, 'rotation', values);
  addTrack(hipsNode, 'translation', translations);
};

/**
 * Подгоняет персонажа из генератора под игру: рост, взгляд на +z, имена и границы клипов.
 *
 * @param height рост в метрах
 * @param yaw    поворот модели, градусы
 * @param hips   кость, которая несёт перемещение тела
 * @param joints суставы, которые генератор поставил мимо: имя → место в осях исходника
 * @param stance развороты исходной позы, если снятые с модели неточны, см. stance.mjs
 * @param rigid  кости, которые во всех клипах остаются в исходной позе. Генератор часто
 *   неверно переносит поворот кистей, и предплечье у запястья скручивается в «фантик».
 * @param grip   как кулак держит оружие, см. createGrip в weapon.mjs
 * @param clips  имя в игре → { source, from, to, root, yaw, rigid, arms, cycles, spreadLegs }
 *   или { build, duration, … } — движение из кода (run-cycle.mjs, attack.mjs, guard.mjs)
 *   вместо клипа из исходника.
 *   `root` — что делать с перемещением: `keep` — оставить, `loop` — убрать снос вперёд,
 *   сохранив покачивание, и замкнуть цикл, `lock` — держать таз над точкой опоры, `pin` — и по высоте тоже.
 *   `yaw` доворачивает клип, если удар в нём направлен вбок.
 *   `rigid` — кости, неподвижные только в этом клипе.
 *   `arms` — углы рук вместо исходных, `cycles` — сколько в клипе циклов шага для их взмаха.
 *   Без шага руки стоят на месте; `lead: 1` ставит их порознь: пара углов — левой и правой.
 *   `spreadLegs` — градусы, см. pose-fixes.mjs.
 *   `level` — выровнять кости, которые движение перекосило, см. posture.mjs.
 */
export const prepareCharacter =
  ({ height, yaw, hips, joints = {}, stance: knownStance, rigid, grip: gripSettings, clips }) =>
  (document) => {
    const root = document.getRoot();
    const scene = root.listScenes()[0];
    const [armature] = scene.listChildren();
    const nodes = root.listNodes();
    const hipsNode = nodes.find((node) => node.getName() === hips);
    const animations = root.listAnimations();

    const bounds = getBounds(scene);
    const size = height / (bounds.max[1] - bounds.min[1]);
    moveJoints(root.listSkins()[0], joints);
    const body = readBody(document);
    const stance = getStance(body, knownStance);
    const grip = createGrip(document, gripSettings, new Vector3(1, 0, 0));
    const restHips = new Vector3().setFromMatrixPosition(
      new Matrix4().fromArray(hipsNode.getWorldMatrix()),
    );
    const restPose = nodes.map((node) => ({
      node,
      translation: node.getTranslation(),
      rotation: node.getRotation(),
      scale: node.getScale(),
    }));

    const fixes = createPoseFixes(nodes);

    const resetPose = () => {
      for (const { node, translation, rotation, scale } of restPose)
        node.setTranslation(translation).setRotation(rotation).setScale(scale);
    };

    for (const [name, clip] of Object.entries(clips)) {
      resetPose();
      if (clip.build) {
        const { duration } = clip;
        const { create, frameRate, movesHand } = BUILT[clip.build];
        const frames = Math.round(duration * frameRate);
        const times = Array.from({ length: frames + 1 }, (_, i) => (duration * i) / frames);
        const bones = root
          .listSkins()[0]
          .listJoints()
          .filter((node) => !rigid?.test(node.getName()) || (movesHand && node === grip.bone));
        const pose = create(nodes, fixes, { ...clip, size, stance, grip, body });
        bakeCycle(startClip(document, name, times), times, bones, hipsNode, pose);
        continue;
      }
      const source = animations.find((animation) => animation.getName() === clip.source);
      if (!source) throw new Error(`Нет клипа «${clip.source}» для «${name}»`);
      const { from = getStart(source), to = getDuration(source), root: rootMode } = clip;
      const { yaw: clipYaw = 0, arms, cycles, lead = 0, spreadLegs, level } = clip;
      const frames = Math.round((to - from) * FRAME_RATE);
      const times = Array.from({ length: frames + 1 }, (_, i) => ((to - from) * i) / frames);
      // Кость без дорожки остаётся в исходной позе.
      const isRigid = (node) => rigid?.test(node.getName()) || clip.rigid?.test(node.getName());
      const channels = source.listChannels().filter((c) => !isRigid(c.getTargetNode()));
      const turn = new Matrix4().makeRotationY(clipYaw * DEGREES);

      // Мировые матрицы таза: их проще править, чем дорожки двух корневых костей сразу.
      const applySource = (time) => {
        for (const channel of channels) {
          const value = sampleTrack(channel.getSampler(), from + time);
          const node = channel.getTargetNode();
          const path = channel.getTargetPath();
          if (path === 'translation') node.setTranslation(value);
          else if (path === 'rotation') node.setRotation(value);
          else node.setScale(value);
        }
      };
      const levelPose =
        level &&
        createLeveling(nodes, level, (visit) =>
          times.forEach((time) => {
            applySource(time);
            visit();
          }),
        );
      const strides = times.map((time) => {
        applySource(time);
        return fixes.stride();
      });
      const step = cycles ? fitStep(strides, cycles) : () => lead;
      const pose = (time, frame) => {
        applySource(time);
        levelPose?.();
        if (spreadLegs) fixes.spreadLegs(spreadLegs);
        if (arms) fixes.poseArms(arms, step(frame), level?.chestLeft);
        else fixes.untwistArms();
      };
      const soles = [];
      const hipsWorld = times.map((time, frame) => {
        pose(time, frame);
        soles.push(fixes.lowestSole());
        return turn.clone().multiply(new Matrix4().fromArray(hipsNode.getWorldMatrix()));
      });
      const track = hipsWorld.map((matrix) => new Vector3().setFromMatrixPosition(matrix));
      // Опорная стопа в исходнике утоплена в землю: поднимаем весь клип на типичную глубину.
      const sunken = soles.filter((sole) => sole < 0).sort((a, b) => a - b);
      const isStanding = rootMode !== 'keep' && rootMode !== 'pin';
      const lift = isStanding && sunken.length > 0 ? -sunken[Math.floor(sunken.length / 2)] : 0;
      const [first, last] = [track[0].clone(), track.at(-1).clone()];
      track.forEach((position, i) => {
        const progress = i / frames;
        if (rootMode === 'loop') {
          position.x -= first.x + (last.x - first.x) * progress - restHips.x;
          position.z -= first.z + (last.z - first.z) * progress - restHips.z;
        } else if (rootMode === 'lock' || rootMode === 'pin') {
          position.x = restHips.x;
          position.z = restHips.z;
        }
        if (rootMode === 'pin') position.y = restHips.y;
        position.y += lift;
      });

      const outputs = new Map(channels.map((channel) => [channel, []]));
      const hipsTranslation = [];
      const hipsRotation = [];
      times.forEach((time, i) => {
        pose(time, i);
        const parentInverse = new Matrix4()
          .fromArray(hipsNode.getParentNode().getWorldMatrix())
          .invert();
        const local = parentInverse.multiply(hipsWorld[i].setPosition(track[i]));
        const translation = new Vector3();
        const rotation = new Quaternion();
        local.decompose(translation, rotation, new Vector3());
        hipsTranslation.push(...translation.toArray());
        hipsRotation.push(...rotation.toArray());
        for (const channel of channels) {
          const node = channel.getTargetNode();
          const path = channel.getTargetPath();
          const value =
            path === 'translation'
              ? node.getTranslation()
              : path === 'rotation'
                ? node.getRotation()
                : node.getScale();
          outputs.get(channel).push(...value);
        }
      });

      const addTrack = startClip(document, name, times);
      const addLoopTrack = (node, path, values) => {
        if (rootMode === 'loop') closeLoop(values, path === 'rotation' ? 4 : 3);
        addTrack(node, path, values);
      };
      for (const [channel, values] of outputs) {
        const node = channel.getTargetNode();
        const path = channel.getTargetPath();
        // Масштаб костей не анимируется, а таз пересчитан целиком.
        if (path === 'scale' || node === hipsNode) continue;
        addLoopTrack(node, path, values);
      }
      if (!isRigid(hipsNode)) {
        addLoopTrack(hipsNode, 'translation', hipsTranslation);
        addLoopTrack(hipsNode, 'rotation', hipsRotation);
      }
    }

    for (const animation of animations) {
      for (const channel of animation.listChannels()) channel.dispose();
      for (const sampler of animation.listSamplers()) sampler.dispose();
      animation.dispose();
    }
    resetPose();

    armature
      .setScale([size, size, size])
      .setRotation(
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw * DEGREES).toArray(),
      );
  };
