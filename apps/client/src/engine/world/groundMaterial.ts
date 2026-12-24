import { MeshStandardMaterial, Vector2, type Texture } from 'three';
import { SNOW_DECLARATIONS, snowUniforms } from './snow';

export interface GroundTextures {
  grass: Texture;
  dirt: Texture;
  sand: Texture;
  cobble: Texture;
  cobbleNormal: Texture;
  rock: Texture;
  rockNormal: Texture;
}

export interface GroundOptions {
  textures: GroundTextures;
  /** Доли покрытий: R — земля, G — булыжник, B — песок, A — свет фонарей. */
  coverage: Texture;
  /** Цвет луга в каждой местности; A — насколько он вытесняет обычную траву. */
  tint: Texture;
  /** Прямоугольник, который накрывают карта покрытий, метры. */
  area: { origin: readonly [x: number, z: number]; size: readonly [x: number, z: number] };
  waterLevel: number;
  /** 0 — день, 1 — ночь: насколько видно свет фонарей. */
  night: { value: number };
}

const DECLARATIONS = /* glsl */ `
  ${SNOW_DECLARATIONS}
  float iceAmount;
  uniform sampler2D grassMap, dirtMap, sandMap, cobbleMap, cobbleNormalMap, rockMap, rockNormalMap, coverageMap, tintMap;
  // Обратная величина средней яркости текстуры травы.
  const float TINT_GAIN = 8.5;
  uniform vec2 areaOrigin, areaSize;
  uniform float waterLevel, nightLight;
  varying vec3 vGround;
  varying vec3 vGroundNormal;
  vec3 groundNormalDetail;
  vec3 lampLight;

  vec3 sampleRock(vec3 at, vec3 sides) {
    return texture2D(rockMap, at.zy).rgb * sides.x +
      texture2D(rockMap, at.xz).rgb * sides.y +
      texture2D(rockMap, at.xy).rgb * sides.z;
  }

  // Два масштаба одной текстуры скрывают повторение рисунка на больших лугах.
  vec3 sampleTiled(sampler2D map, vec2 at, float size) {
    vec3 near = texture2D(map, at / size).rgb;
    vec3 far = texture2D(map, vec2(at.y, -at.x) / (size * 4.7)).rgb;
    return near * mix(vec3(1.0), far / max(vec3(0.05), vec3(dot(far, vec3(0.333)))), 0.35) * mix(0.8, 1.25, far.g * 1.8);
  }
`;

const COLOR = /* glsl */ `
  vec3 up = normalize(vGroundNormal);
  vec4 coverage = texture2D(coverageMap, (vGround.xz - areaOrigin) / areaSize);
  float slope = length(up.xz) / max(up.y, 0.05);
  float macro = texture2D(grassMap, vGround.xz / 97.0).g + texture2D(dirtMap, vGround.zx / 61.0).r * 0.5;

  vec3 grassColor = sampleTiled(grassMap, vGround.xz, 5.0) * mix(0.82, 1.2, smoothstep(0.2, 0.55, macro));
  // У каждой местности свой цвет луга; рисунок и тени остаются от травы.
  vec4 tint = texture2D(tintMap, (vGround.xz - areaOrigin) / areaSize);
  float grassLight = dot(grassColor, vec3(0.3, 0.6, 0.1));
  grassColor = mix(grassColor, tint.rgb * grassLight * TINT_GAIN, tint.a);

  // На склонах и у воды трава выгорает до соломенной.
  float dryness = max(smoothstep(0.28, 0.62, slope + macro * 0.15), smoothstep(1.6, 0.0, vGround.y - waterLevel));
  dryness *= 1.0 - tint.a * 0.75;
  grassColor = mix(grassColor, vec3(1.75, 1.35, 0.72) * grassLight * 1.25, dryness * 0.8);

  vec3 dirtColor = sampleTiled(dirtMap, vGround.xz, 5.5);
  vec3 sandColor = sampleTiled(sandMap, vGround.xz, 4.5);
  vec3 cobbleColor = texture2D(cobbleMap, vGround.xz / 6.0).rgb * mix(0.85, 1.15, macro);

  // Проекция с трёх сторон: на отвесной скале рисунок не вытягивается.
  vec3 sides = pow(abs(up), vec3(4.0));
  sides /= sides.x + sides.y + sides.z;
  const float rockSize = 27.0;
  vec3 rockNear = sampleRock(vGround / rockSize, sides);
  // Крупный слой в другом масштабе и с поворотом: вблизи видно камень, издали — складки гор.
  vec3 rockFar = sampleRock(vGround.zxy * vec3(1.0, 1.0, 0.6) / 83.0 + 0.37, sides.zxy);
  float folds = smoothstep(0.12, 0.62, rockFar.g);
  vec3 rockColor = mix(rockNear, vec3(dot(rockNear, vec3(0.333))), 0.45) * mix(0.62, 1.12, folds);
  rockColor *= mix(vec3(0.86, 0.9, 0.78), vec3(1.04, 1.0, 0.95), folds);

  // Границу рвём рисунком самой травы: пучки заходят на землю.
  float ragged = (texture2D(grassMap, vGround.xz / 2.3).g - 0.25) * 0.9;
  float dirtAmount = smoothstep(0.3, 0.62, coverage.r - ragged * 0.45);
  float sandAmount = smoothstep(0.35, 0.65, coverage.b);
  float cobbleAmount = smoothstep(0.35, 0.65, coverage.g);
  float rockAmount = smoothstep(0.72, 1.05, slope + (macro - 0.4) * 0.35);

  vec3 ground = mix(grassColor, dirtColor, dirtAmount);
  ground = mix(ground, sandColor, sandAmount);
  ground = mix(ground, cobbleColor, cobbleAmount);
  ground = mix(ground, rockColor, rockAmount);
  // Снег: на дорогах утоптан, с отвесных скал осыпается.
  vec4 winter = snowAt(vGround.xz);
  float drifts = texture2D(sandMap, vGround.xz / 19.0).g + texture2D(sandMap, vGround.zx / 3.7).g * 0.45;
  vec3 snowColor = vec3(0.68, 0.77, 0.89) * mix(0.7, 1.14, smoothstep(0.35, 0.85, drifts));
  float snowHold = smoothstep(0.42, 0.72, up.y + (macro - 0.5) * 0.35);
  float snowAmount = winter.r * mix(1.0, snowHold, rockAmount) * mix(1.0, 0.62, max(dirtAmount, cobbleAmount));
  ground = mix(ground, snowColor, snowAmount);

  // Лёд: тёмная глубина, белые трещины и наметённые языки снега.
  iceAmount = smoothstep(0.35, 0.65, winter.g);
  float crackA = abs(texture2D(rockMap, vGround.xz / 41.0).g - texture2D(rockMap, vGround.zx / 57.0 + 0.3).g);
  float crackB = abs(texture2D(rockMap, vGround.zx / 17.0).g - texture2D(rockMap, vGround.xz / 23.0 + 0.6).g);
  float cracks = max(smoothstep(0.009, 0.0, crackA), smoothstep(0.007, 0.0, crackB) * 0.5);
  vec3 iceColor = mix(vec3(0.17, 0.3, 0.37), vec3(0.38, 0.54, 0.61), smoothstep(0.3, 0.95, macro + crackA));
  iceColor = mix(iceColor, vec3(0.72, 0.87, 0.94), cracks * 0.8);
  iceColor = mix(iceColor, snowColor, smoothstep(0.5, 0.85, drifts * 0.8 + crackB) * 0.85);
  ground = mix(ground, iceColor, iceAmount);

  // Мокрый берег и дно темнее.
  ground *= mix(0.42, 1.0, smoothstep(-1.2, 0.35, vGround.y - waterLevel));
  diffuseColor.rgb = ground;

  vec3 cobbleBump = texture2D(cobbleNormalMap, vGround.xz / 6.0).xyz * 2.0 - 1.0;
  vec3 bumpX = texture2D(rockNormalMap, vGround.zy / rockSize).xyz * 2.0 - 1.0;
  vec3 bumpY = texture2D(rockNormalMap, vGround.xz / rockSize).xyz * 2.0 - 1.0;
  vec3 bumpZ = texture2D(rockNormalMap, vGround.xy / rockSize).xyz * 2.0 - 1.0;
  vec3 rockBump =
    vec3(0.0, -bumpX.y, bumpX.x) * sides.x +
    vec3(bumpY.x, 0.0, -bumpY.y) * sides.y +
    vec3(bumpZ.x, -bumpZ.y, 0.0) * sides.z;
  groundNormalDetail =
    vec3(cobbleBump.x, 0.0, -cobbleBump.y) * cobbleAmount * (1.0 - rockAmount) + rockBump * rockAmount;
  groundNormalDetail *= 1.0 - snowAmount * 0.8;
  lampLight = ground * vec3(1.0, 0.62, 0.26) * coverage.a * nightLight;
`;

/** Земля: трава, дороги, мостовая, песок и скалы в одном материале и одном вызове отрисовки. */
export const createGroundMaterial = ({
  textures,
  coverage,
  tint,
  area,
  waterLevel,
  night,
}: GroundOptions): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    for (const [name, texture] of Object.entries(textures))
      shader.uniforms[`${name}Map`] = { value: texture };
    Object.assign(shader.uniforms, snowUniforms);
    shader.uniforms.coverageMap = { value: coverage };
    shader.uniforms.tintMap = { value: tint };
    shader.uniforms.areaOrigin = { value: new Vector2(...area.origin) };
    shader.uniforms.areaSize = { value: new Vector2(...area.size) };
    shader.uniforms.waterLevel = { value: waterLevel };
    shader.uniforms.nightLight = night;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGround = position;\nvGroundNormal = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARATIONS}`)
      .replace('#include <map_fragment>', COLOR)
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize((viewMatrix * vec4(normalize(up + groundNormalDetail), 0.0)).xyz);',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, iceAmount);',
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lampLight;');
  };
  return material;
};
