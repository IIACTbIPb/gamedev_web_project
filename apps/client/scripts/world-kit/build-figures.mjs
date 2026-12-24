/**
 * Собирает зверей и жителей: public/world/figures/<имя>.glb — модель, скелет и клипы.
 *
 * Запуск: pnpm --filter client assets:figures
 * Только некоторых: node scripts/world-kit/build-figures.mjs blacksmith
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import {
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { BEASTS } from './beasts.mjs';
import { SURFACES, renderSurface } from './textures.mjs';
import { VILLAGERS } from './villagers.mjs';

const output = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/world/figures',
);
const TEXTURE_SIZE = 256;

await MeshoptEncoder.ready;
await mkdir(output, { recursive: true });
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const textures = {
  fur: await renderSurface(SURFACES.fur, TEXTURE_SIZE),
  snowFur: await renderSurface(SURFACES.snowFur, TEXTURE_SIZE),
  cloth: await renderSurface(SURFACES.cloth, TEXTURE_SIZE),
};

const only = process.argv.slice(2);

for (const create of [...BEASTS, ...VILLAGERS]) {
  const figure = create();
  if (only.length > 0 && !only.includes(figure.name)) continue;
  const document = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
  document.createBuffer();
  document.createExtension(EXTTextureWebP).setRequired(true);
  const image = (name, data) =>
    document.createTexture(name).setImage(data).setMimeType('image/webp');
  const { color, normal } = textures[figure.texture];
  const material = document
    .createMaterial(figure.texture)
    .setRoughnessFactor(0.95)
    .setMetallicFactor(0)
    .setBaseColorTexture(image('color', color));
  if (normal) material.setNormalTexture(image('normal', normal));
  figure.write(document, material);
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = await io.writeBinary(document);
  await writeFile(path.join(output, `${figure.name}.glb`), glb);
  console.log(
    `✔ ${figure.name} ${(glb.byteLength / 1024).toFixed(0)} КБ, треугольников ${figure.indices.length / 3}`,
  );
}
