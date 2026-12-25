/**
 * Готовит тяжёлые исходные модели к вебу: assets-src/*.glb → public/*.glb
 *
 * Запуск: pnpm --filter client assets:optimize
 * Новую модель достаточно положить в assets-src и добавить строку в MODELS.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import {
  dedup,
  meshopt,
  prune,
  reorder,
  resample,
  simplify,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { replaceHead } from './head.mjs';
import { ATTACK_STEPS, PACE } from './attack.mjs';
import { paintCoats } from './dog-coats.mjs';
import { prepareDog } from './dog.mjs';
import { addSharedParts, fitArmor } from './outfit.mjs';
import { straightenHead } from './posture.mjs';
import { AURA_SECONDS } from './sword-aura.mjs';
import { SPIN_SECONDS } from './sword-spin.mjs';
import { WAVE_SECONDS } from './sword-wave.mjs';
import { prepareCharacter } from './prepare-character.mjs';
import { addWeaponSocket, forgeWeapon } from './weapon.mjs';

/** Границы клипов — секунды исходника: из длинных движений оставлен сам удар. */
const WARRIOR = {
  height: 2.9,
  yaw: -90,
  hips: 'Hip',
  // Запястья генератор поставил на 6–10 см мимо руки, локти — на 1–2 см. Места сняты с сетки.
  joints: {
    L_Forearm: [0, 0.684, -0.16],
    R_Forearm: [-0.054, 0.684, 0.156],
    L_Hand: [0.046, 0.555, -0.187],
    R_Hand: [-0.015, 0.555, 0.188],
  },
  // Развороты исходной позы, подобраны по сетке; у нового героя снимутся сами, см. stance.mjs.
  stance: {
    L_: { knee: 22, shin: 8, foot: 20 },
    R_: { knee: 28, shin: 14, foot: 40 },
    hips: 6,
    chest: 4,
  },
  // На арте герой смотрит исподлобья, и генератор вылепил голову опущенной, повёрнутой
  // и сдвинутой влево. Углы сняты с плоскости симметрии головы.
  head: { back: 13, left: -11, right: 0.004 },
  // Голова сгенерирована отдельно по портрету; размер и место подобраны по глазам и подбородку.
  newHead: {
    file: 'heroes/heads/warrior.glb',
    scale: 0.143,
    eyes: [0.441, 0.9274],
    forward: 0.0115,
    middle: 0.0091,
  },
  // Кулак развёрнут к телу; запястье возвращает клинок вперёд и чуть наружу и опускает его,
  // чтобы на бегу он не проходил у лица.
  grip: {
    fist: -12,
    shift: [0, 0.03, 0.04],
    raise: -25,
    turn: 24,
  },
  // Кулаки всегда сжаты, как на арте.
  rigid: /_(Hand|Thumb|Index|Mid|Ring|Pinky)/,
  clips: {
    // Ноги на ширине плеч, как в исходной позе; дышит только верх тела.
    Idle: {
      source: 'idle.001',
      root: 'keep',
      arms: { pitch: -6, out: 18, bend: 28, lowerOut: 9 },
      // Исходное движение выкручивает правое плечо вперёд, а корпус заваливает.
      level: { bones: /^(Waist|Spine|Neck|Head$)|Clavicle/, chestLeft: 6, sway: 0.5 },
      rigid: /^(BoneRoot|Hip|Pelvis)$|_(Thigh|Calf|Knee|Foot|Toe)/,
    },
    // Стойка с оружием в руке, построена кодом.
    IdleArmed: { build: 'guard', duration: 4 },
    Walk: {
      source: 'walk.001',
      root: 'loop',
      cycles: 2,
      spreadLegs: 3,
      level: { bones: /Clavicle/ },
      arms: { pitch: [-28, 14], out: 17, bend: [18, 34], lowerOut: [9, 0] },
    },
    // Построен по видео Metin2. Скорость — moveSpeed класса: опорная стопа не скользит.
    Run: { build: 'run', speed: 6, duration: 16 / 30 },
    Jump: { source: 'jump.001', to: 0.28, root: 'pin' },
    Punch: { source: 'box_01.001', from: 0.28, to: 1.1, root: 'lock' },
    // Удар ногой в исходнике направлен влево — доворачиваем вперёд.
    Kick: { source: 'front_kick_01.001', from: 0.64, to: 1.85, root: 'lock', yaw: -90 },
    // С оружием рука поднята над головой: в исходном движении меч проходит сквозь ногу.
    KickArmed: {
      source: 'front_kick_01.001',
      from: 0.64,
      to: 1.85,
      root: 'lock',
      yaw: -90,
      arms: { pitch: [20, 125], out: [28, 45], bend: [70, 40], lowerOut: [10, 40] },
      lead: 1,
    },
    // Базовая атака мечом, построена кодом по видео Metin2: по клипу на взмах.
    ...Object.fromEntries(
      ATTACK_STEPS.map(({ from, to }, i) => [
        `Attack${i + 1}`,
        { build: 'attack', from, to, duration: (to - from) * PACE },
      ]),
    ),
    // Навык «Волна клинка».
    SwordWave: { build: 'swordWave', duration: WAVE_SECONDS },
    // Навык «Вихрь меча».
    SwordSpin: { build: 'swordSpin', duration: SPIN_SECONDS },
    // Навык «Аура меча».
    SwordAura: { build: 'swordAura', duration: AURA_SECONDS },
    Hit: { source: 'hit_to_body_01.001', from: 0.1, to: 0.92, root: 'lock' },
    Death: { source: 'fall.001', from: 0.95, to: 2.5, root: 'keep' },
  },
};

/**
 * simplifyRatio — доля треугольников, которую оставляем (1 — не упрощать).
 * character — подгонка персонажа, см. prepare-character.mjs.
 * armor — доспех героя, см. outfit.mjs: `hero` — файл героя из этого же списка, его суставы,
 *   голова и стойка подставятся сами; `wrists` — где у доспеха запястья. Для открытой шеи
 *   укажите `collar: 'open'`, для кривых наплечников — `pauldrons`.
 * dog — собака, см. dog.mjs: `height` — высота в холке. Окрасы, dog-coats.mjs, ложатся рядом с
 *   моделью в папку с её именем.
 * weapon — оружие, см. weapon.mjs. Как его держит герой, задаёт `grip` в описании героя.
 */
const MODELS = [
  { file: 'WarriorMetin.glb', simplifyRatio: 0.04, textureSize: 1024 },
  { file: 'Pathfinder.glb', simplifyRatio: 1, textureSize: 1024 },
  // Текстура головы лежит под текстурой тела, отсюда высота вдвое больше ширины: 1024×2048.
  { file: 'heroes/warrior.glb', simplifyRatio: 1, textureSize: 2048, character: WARRIOR },
  {
    file: 'heroes/armor/warrior-10.glb',
    simplifyRatio: 1,
    textureSize: 1024,
    armor: {
      hero: 'heroes/warrior.glb',
      wrists: { L_Hand: [0.093, 0.577, -0.216], R_Hand: [0.07, 0.645, 0.214] },
      // Сняты сравнением левого наплечника с отражением правого.
      pauldrons: { turn: 3.6, roll: 1.5, pitch: 2.6, forward: 0.0075, up: -0.0035 },
    },
  },
  { file: 'creatures/dog.glb', simplifyRatio: 1, textureSize: 1024, dog: { height: 1.12 } },
  {
    file: 'weapons/crimson-sword.glb',
    simplifyRatio: 1,
    textureSize: 1024,
    weapon: {
      length: 1.75,
      handle: [
        [0.115, -0.036],
        [0.195, -0.024],
      ],
      thickness: 0.65,
    },
  },
  {
    file: 'weapons/demon-sword.glb',
    simplifyRatio: 0.12,
    textureSize: 1024,
    weapon: {
      length: 2.1,
      // Исходник лежит наискось, остриём вниз.
      stand: { roll: 141.7, yaw: -90 },
      handle: [
        [0.1, -0.244],
        [0.175, -0.242],
      ],
      thickness: 0.8,
    },
  },
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

// Можно перечислить файлы: node scripts/optimize-models.mjs heroes/warrior.glb
const only = process.argv.slice(2);

/**
 * Сжатие без квантования. Оно сдвигает вершины, а поправку пишет в узел модели; у оружия же
 * начало координат — рукоять, и игра берёт геометрию без узла.
 */
const compressInPlace = async (document) => {
  await document.transform(reorder({ encoder: MeshoptEncoder }));
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
};

const readSource = (file) => io.read(path.join(root, 'assets-src', file));

const findHero = (file) => {
  const hero = MODELS.find((model) => model.file === file)?.character;
  if (!hero) throw new Error(`Доспех ждёт героя «${file}», а в MODELS его нет`);
  return hero;
};

for (const { file, simplifyRatio, textureSize, character, armor, dog, weapon } of MODELS) {
  if (only.length > 0 && !only.includes(file)) continue;
  const source = await readSource(file);
  const document = armor ? await readSource(armor.hero) : source;
  const hero = armor ? findHero(armor.hero) : character;
  const heroHead = hero?.newHead && (await readSource(hero.newHead.file));
  if (character && heroHead)
    await document.transform(replaceHead(heroHead, { ...hero.newHead, head: hero.head }));
  if (weapon) await document.transform(forgeWeapon(weapon));
  if (dog) {
    const folder = path.join(root, 'public', file.replace('.glb', ''));
    await mkdir(folder, { recursive: true });
    for (const [name, image] of Object.entries(await paintCoats(document, textureSize)))
      await writeFile(path.join(folder, `${name}.webp`), image);
    await document.transform(prepareDog(dog), prune());
  }
  if (armor) await document.transform(fitArmor(source, { ...armor, hero, heroHead }), prune());

  // Текстуры перекодируем первыми: у части исходников повреждены JPEG-маркеры,
  // на которых спотыкаются остальные преобразования.
  document.createExtension(EXTTextureWebP).setRequired(true);
  for (const texture of document.getRoot().listTextures()) {
    const image = await sharp(texture.getImage(), { failOn: 'none' })
      .resize(textureSize, textureSize, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    texture.setImage(image).setMimeType('image/webp');
  }

  await document.transform(
    ...(character
      ? [
          addSharedParts(character),
          straightenHead(character.head),
          prepareCharacter(character),
          addWeaponSocket(character.grip),
        ]
      : []),
    dedup(),
    weld(),
    ...(simplifyRatio < 1
      ? [simplify({ simplifier: MeshoptSimplifier, ratio: simplifyRatio, error: 0.01 })]
      : []),
    resample(),
    // Место под оружие — пустой узел, и его надо сохранить.
    prune({ keepLeaves: Boolean(character) }),
    ...(weapon ? [compressInPlace] : [meshopt({ encoder: MeshoptEncoder, level: 'medium' })]),
  );

  await io.write(path.join(root, 'public', file), document);
  console.log(`✔ ${file}`);
}
