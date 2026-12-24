/**
 * Собирает набор моделей мира и текстуры земли:
 *   public/world/kit.glb — все постройки, предметы и растения с общими материалами
 *   public/world/ground/*.webp — покрытия для рельефа
 *
 * Запуск: pnpm --filter client assets:world
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import {
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMaterialsEmissiveStrength,
  KHRMeshQuantization,
} from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BIOMES } from './biomes.mjs';
import { BUILDINGS } from './buildings.mjs';
import { PORTAL } from './portal.mjs';
import { PROPS, WITHOUT_SHADING } from './props.mjs';
import { WILDS } from './wilds.mjs';
import { WINTER } from './winter.mjs';
import { bakeShading } from './shading.mjs';
import { GROUND_SURFACES, PICTURES, SURFACES, renderPicture, renderSurface } from './textures.mjs';

const output = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/world');

/** Одноцветные мелочи: цвет уходит в вершины, а материал у всех один. */
const PLAIN = {
  gold: [0.62, 0.4, 0.1],
  soot: [0.015, 0.013, 0.012],
  iron: [0.09, 0.09, 0.1],
  canvas: [0.62, 0.55, 0.42],
  fish: [0.34, 0.36, 0.35],
  clothRed: [0.42, 0.06, 0.04],
  clay: [0.35, 0.14, 0.07],
  fruit: [0.55, 0.1, 0.04],
  pumpkin: [0.62, 0.2, 0.03],
  mushroomCap: [0.36, 0.1, 0.07],
  lilyPad: [0.1, 0.22, 0.06],
  petal: [0.8, 0.33, 0.42],
  vermilion: [0.5, 0.075, 0.03],
  blueStone: [0.075, 0.11, 0.17],
  bone: [0.58, 0.52, 0.4],
  snowBall: [0.66, 0.75, 0.86],
};
const GLOWING = {
  glow: [0.95, 0.55, 0.08],
  ember: [1, 0.22, 0.03],
  spore: [0.1, 0.62, 0.5],
  ruby: [0.85, 0.03, 0.02],
};
const LEAVES = new Set([
  'oakLeaves',
  'cedarLeaves',
  'mapleLeaves',
  'bushLeaves',
  'grassTuft',
  'flowerTuft',
  'bambooLeaves',
  'reedTuft',
  'net',
  'tallGrassTuft',
  'poppyTuft',
  'lilyTuft',
  'fernLeaf',
  'wheatTuft',
  'willowTop',
  'willowLeaves',
  'bannerBlue',
  'bannerRed',
  'firBranch',
]);

const document = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
const buffer = document.createBuffer();
const scene = document.createScene('kit');
document.createExtension(EXTTextureWebP).setRequired(true);
document.createExtension(EXTMeshoptCompression).setRequired(true);
const emissiveStrength = document.createExtension(KHRMaterialsEmissiveStrength);

const addTexture = (name, image) =>
  document.createTexture(name).setImage(image).setMimeType('image/webp');

const materials = new Map();
const createMaterial = async (name) => {
  const material = document.createMaterial(name).setRoughnessFactor(0.92).setMetallicFactor(0);
  if (name === 'plain') return material.setRoughnessFactor(0.7);
  if (name === 'ice')
    return material
      .setBaseColorFactor([0.36, 0.66, 0.82, 1])
      .setEmissiveFactor([0.02, 0.09, 0.13])
      .setRoughnessFactor(0.12);
  if (name in GLOWING)
    return material
      .setBaseColorFactor([...GLOWING[name], 1])
      .setEmissiveFactor(GLOWING[name])
      .setExtension(
        'KHR_materials_emissive_strength',
        emissiveStrength.createEmissiveStrength().setEmissiveStrength(0.75),
      );
  if (name in PICTURES) {
    material.setBaseColorTexture(addTexture(name, await renderPicture(PICTURES[name])));
    if (LEAVES.has(name)) material.setAlphaMode('MASK').setAlphaCutoff(0.42).setDoubleSided(true);
    if (name === 'lattice') material.setRoughnessFactor(0.8);
    return material;
  }
  const { color, normal } = await renderSurface(
    name === 'cobbleDeck' ? GROUND_SURFACES.cobble : SURFACES[name],
  );
  material.setBaseColorTexture(addTexture(name, color));
  if (normal) material.setNormalTexture(addTexture(`${name}Normal`, normal));
  if (name === 'sail') material.setDoubleSided(true);
  return material;
};
const getMaterial = async (name) => {
  if (!materials.has(name)) materials.set(name, await createMaterial(name));
  return materials.get(name);
};

const paint = (geometry, [r, g, b]) => {
  const { color } = geometry.attributes;
  for (let i = 0; i < color.count; i++)
    color.setXYZ(i, color.getX(i) * r, color.getY(i) * g, color.getZ(i) * b);
};

const createNode = async (model) => {
  if (!WITHOUT_SHADING.has(model.name)) bakeShading([...model.parts.values()].flat());
  const groups = new Map();
  for (const [name, geometries] of model.parts) {
    if (name in PLAIN) geometries.forEach((geometry) => paint(geometry, PLAIN[name]));
    const key = name in PLAIN ? 'plain' : name;
    groups.set(key, [...(groups.get(key) ?? []), ...geometries]);
  }
  const mesh = document.createMesh(model.name);
  for (const [name, geometries] of groups) {
    const { attributes } = mergeGeometries(geometries);
    const accessor = (attribute, type) =>
      document
        .createAccessor()
        .setType(type)
        .setArray(new Float32Array(attribute.array))
        .setBuffer(buffer);
    mesh.addPrimitive(
      document
        .createPrimitive()
        .setMaterial(await getMaterial(name))
        .setAttribute('POSITION', accessor(attributes.position, 'VEC3'))
        .setAttribute('NORMAL', accessor(attributes.normal, 'VEC3'))
        .setAttribute('TEXCOORD_0', accessor(attributes.uv, 'VEC2'))
        .setAttribute('COLOR_0', accessor(attributes.color, 'VEC3')),
    );
  }
  const node = document.createNode(model.name).setMesh(mesh);
  for (const { model: child, at } of model.children)
    node.addChild((await createNode(child)).setTranslation(at));
  return node;
};

/** Полный оборот вокруг z за `seconds`. */
const addSpin = (node, seconds) => {
  const steps = [0, 1, 2, 3, 4];
  const times = new Float32Array(steps.map((step) => (step / 4) * seconds));
  const rotations = new Float32Array(
    steps.flatMap((step) => [
      0,
      0,
      -Math.sin((step / 4) * Math.PI),
      Math.cos((step / 4) * Math.PI),
    ]),
  );
  const sampler = document
    .createAnimationSampler()
    .setInput(document.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer))
    .setOutput(document.createAccessor().setType('VEC4').setArray(rotations).setBuffer(buffer));
  document
    .createAnimation(`${node.getName()}Spin`)
    .addSampler(sampler)
    .addChannel(
      document
        .createAnimationChannel()
        .setTargetNode(node)
        .setTargetPath('rotation')
        .setSampler(sampler),
    );
};

const triangles = [];
for (const create of [...BUILDINGS, ...PROPS, ...WILDS, ...BIOMES, ...WINTER, ...PORTAL]) {
  const model = create();
  const node = await createNode(model);
  scene.addChild(node);
  for (const child of node.listChildren()) addSpin(child, 24);
  const count = [node, ...node.listChildren()]
    .flatMap((item) => item.getMesh().listPrimitives())
    .reduce((sum, primitive) => sum + primitive.getAttribute('POSITION').getCount() / 3, 0);
  triangles.push(`${model.name} ${count}`);
}

await MeshoptEncoder.ready;
await document.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

await mkdir(path.join(output, 'ground'), { recursive: true });
const io = new NodeIO()
  .registerExtensions([
    EXTMeshoptCompression,
    EXTTextureWebP,
    KHRMaterialsEmissiveStrength,
    KHRMeshQuantization,
  ])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const glb = await io.writeBinary(document);
await writeFile(path.join(output, 'kit.glb'), glb);
console.log(
  `✔ kit.glb ${(glb.byteLength / 1e6).toFixed(1)} МБ; треугольники: ${triangles.join(', ')}`,
);

for (const [name, surface] of Object.entries(GROUND_SURFACES)) {
  const { color, normal } = await renderSurface(surface);
  if (color) await writeFile(path.join(output, 'ground', `${name}.webp`), color);
  if (normal) await writeFile(path.join(output, 'ground', `${name}-normal.webp`), normal);
}
console.log('✔ ground');
