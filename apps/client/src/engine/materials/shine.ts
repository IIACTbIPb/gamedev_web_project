import { Color, type MeshStandardMaterial, type Object3D, type Scene } from 'three';
import { patchMaterial } from '../world/patchMaterial';

export interface ShineOptions {
  color: string;
  /** Насколько сталь похожа на полированный металл. */
  metal: number;
  /** Насколько переливается ткань, как шёлк; сталь и кожа не меняются. */
  silk: number;
  /** Свечение по краям силуэта. */
  glow: number;
  /** Насколько сталь раскалена: светится сама, а не только по краям. */
  heat: number;
  /** Мерцающие точки на металле. */
  sparkle: number;
}

/** Во сколько раз отражения на металле ярче, чем у остальной сцены: там они приглушены. */
const REFLECTION_BOOST = 3.2;

/** Одно время на все сияющие материалы, секунды. */
export const shineTime = { value: 0 };

/** Вызывать каждый кадр, пока на экране есть хоть что-то сияющее. */
export const updateShine = (now: number): void => {
  shineTime.value = now;
};

const vertexVaryings = /* glsl */ `
  varying vec2 vShineUv;
`;

const fragmentUniforms = /* glsl */ `
  uniform float uShineTime;
  uniform vec3 uShineColor;
  uniform float uShineMetal;
  uniform float uShineSilk;
  uniform float uShineGlow;
  uniform float uShineHeat;
  uniform float uShineSparkle;
  varying vec2 vShineUv;
`;

/**
 * Генератор размечает металл слабо, поэтому сталь узнаём и по цвету: она светлая и
 * бесцветная, в отличие от ткани и кожи.
 */
const fragmentMetal = /* glsl */ `
  float shineLightest = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  float shineDarkest = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float shineNeutral = smoothstep(0.55, 0.25, 1.0 - shineDarkest / max(shineLightest, 0.001));
  float shineSteel = shineNeutral * smoothstep(0.02, 0.2, shineLightest);
  #ifdef USE_METALNESSMAP
    shineSteel = max(shineSteel, shineNeutral * smoothstep(0.25, 0.7, texelMetalness.b));
  #endif
  float shineMetal = shineSteel * uShineMetal;
  metalnessFactor = mix(metalnessFactor, 1.0, shineMetal);
  roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.6, 0.12, 0.34), shineMetal);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.04, shineMetal);
`;

const fragmentShine = /* glsl */ `
  {
    vec3 view = normalize(vViewPosition);
    float rim = pow(1.0 - clamp(dot(view, normal), 0.0, 1.0), 2.4);
    float pulse = 0.75 + 0.25 * sin(uShineTime * 2.2);
    totalEmissiveRadiance += uShineColor * rim * pulse * uShineGlow * 0.6;
    totalEmissiveRadiance += uShineColor * shineSteel * pulse * uShineHeat * 0.22;

    // Воображаемый свет медленно ходит вокруг: отблеск скользит по граням и у стоящего героя.
    vec3 lamp = normalize(vec3(sin(uShineTime * 0.9), 0.55 + 0.35 * sin(uShineTime * 0.6), 0.75));
    float gleam = pow(max(0.0, dot(reflect(-lamp, normal), view)), 36.0);
    totalEmissiveRadiance += vec3(1.0, 0.97, 0.92) * gleam * shineMetal * 0.4;

    // Шёлк: мягкий блик в цвет ткани на складках и медленно плывущий перелив.
    if (uShineSilk > 0.0) {
      float warm = smoothstep(1.15, 1.4, diffuseColor.r / max(diffuseColor.g, 0.001));
      float tan = smoothstep(1.05, 1.25, diffuseColor.g / max(diffuseColor.b, 0.001));
      float skin = warm * tan * smoothstep(0.03, 0.15, diffuseColor.r);
      float cloth = (1.0 - shineSteel) * (1.0 - skin) * uShineSilk;
      vec3 thread = diffuseColor.rgb / max(shineLightest, 0.05);
      float fold = pow(max(0.0, dot(reflect(-lamp, normal), view)), 7.0);
      totalEmissiveRadiance += mix(thread, vec3(1.0), 0.25) * cloth * (0.22 * fold + 0.12 * rim);
    }

    vec2 grid = vShineUv * 64.0;
    float seed = fract(sin(dot(floor(grid), vec2(12.9898, 78.233))) * 43758.5453);
    float blink = pow(max(0.0, sin(uShineTime * (1.5 + seed * 3.0) + seed * 60.0)), 20.0);
    float point = smoothstep(0.4, 0.0, length(fract(grid) - 0.5));
    totalEmissiveRadiance += vec3(1.8) * step(0.86, seed) * blink * point * shineSteel * uShineSparkle;
  }
`;

/**
 * Усиление отражений касается только стали: кожа и ткань видят окружение как обычно. Тёмные
 * участки отражения приглушаем — контраст и отличает полированный металл от серой краски.
 */
const fragmentReflections = /* glsl */ `
  #ifdef USE_ENVMAP
  {
    float plain = 1.0 / ${REFLECTION_BOOST.toFixed(2)};
    float brightness = dot(radiance, vec3(0.333)) / max(envMapIntensity, 0.001);
    float contrast = clamp(brightness * 1.5, 0.35, 1.6);
    iblIrradiance *= plain;
    radiance *= mix(plain, contrast, shineMetal);
  }
  #endif
`;

/** Добавляет материалу металл и сияние. Мешу с ним нужен ещё `reflectScene`. */
export const addShine = (
  material: MeshStandardMaterial,
  { color, metal, silk, glow, heat, sparkle }: ShineOptions,
): void =>
  patchMaterial(material, 'shine', (shader) => {
    Object.assign(shader.uniforms, {
      uShineTime: shineTime,
      uShineColor: { value: new Color(color) },
      uShineMetal: { value: metal },
      uShineSilk: { value: silk },
      uShineGlow: { value: glow },
      uShineHeat: { value: heat },
      uShineSparkle: { value: sparkle },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexVaryings}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvShineUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentUniforms}`)
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>\n${fragmentMetal}`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>\n${fragmentReflections}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${fragmentShine}`,
      );
  });

/**
 * Отражения окружения на меше ярче, чем в остальной сцене, но так же гаснут к ночи.
 * Материалу нужна своя ссылка на карту: общей яркостью сцены её не усилить.
 */
export const reflectScene = (mesh: Object3D): void => {
  mesh.onBeforeRender = (_renderer, scene, _camera, _geometry, drawn) => {
    const { environment, environmentIntensity } = scene as Scene;
    // У полупрозрачного героя материал свой, поэтому берём тот, которым рисуют сейчас.
    const material = drawn as MeshStandardMaterial;
    material.envMap = environment;
    material.envMapIntensity = environmentIntensity * REFLECTION_BOOST;
  };
};
