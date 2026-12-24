import { DataTexture, LinearFilter, Vector2, type Material, type Texture } from 'three';
import { patchMaterial } from './patchMaterial';

export interface SnowField {
  /** R — сколько снега лежит, G — лёд; 0..255. */
  data: Uint8Array;
  width: number;
  height: number;
  /** Какой прямоугольник мира накрывает картинка, метры. */
  origin: readonly [x: number, z: number];
  size: readonly [x: number, z: number];
}

const createTexture = (data: Uint8Array, width: number, height: number): DataTexture => {
  const texture = new DataTexture(data, width, height);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

/** Одна карта снега на все шейдеры: землю, постройки, деревья и снегопад. */
export const snowUniforms = {
  snowMap: { value: createTexture(new Uint8Array(4), 1, 1) as Texture },
  snowOrigin: { value: new Vector2() },
  snowSize: { value: new Vector2(1, 1) },
};

/** Подключает карту снега зоны. Возвращает функцию, убирающую снег. */
export const setSnowField = ({ data, width, height, origin, size }: SnowField): (() => void) => {
  const bare = snowUniforms.snowMap.value;
  const texture = createTexture(data, width, height);
  snowUniforms.snowMap.value = texture;
  snowUniforms.snowOrigin.value.set(...origin);
  snowUniforms.snowSize.value.set(...size);
  return () => {
    if (snowUniforms.snowMap.value === texture) snowUniforms.snowMap.value = bare;
    texture.dispose();
  };
};

export const SNOW_DECLARATIONS = /* glsl */ `
  uniform sampler2D snowMap;
  uniform vec2 snowOrigin, snowSize;
  vec4 snowAt(vec2 at) { return texture2D(snowMap, (at - snowOrigin) / snowSize); }
`;

/** Укрывает снегом всё, что смотрит вверх: крыши, камни, ветки. Где снега нет — не меняет ничего. */
export const addSnow = (material: Material): void =>
  patchMaterial(material, 'snow', (shader) => {
    Object.assign(shader.uniforms, snowUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnow;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 snowPoint = vec4(transformed, 1.0);
        vec3 snowUp = objectNormal;
        #ifdef USE_INSTANCING
          snowPoint = instanceMatrix * snowPoint;
          snowUp = mat3(instanceMatrix) * snowUp;
        #endif
        snowPoint = modelMatrix * snowPoint;
        vSnow = vec3(snowPoint.xz, normalize(mat3(modelMatrix) * snowUp).y);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSnow;\n${SNOW_DECLARATIONS}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float snowCover = snowAt(vSnow.xy).r * smoothstep(0.3, 0.72, vSnow.z + (diffuseColor.g - 0.25) * 0.5);
        // Снизу ветки остаются тёмными.
        #ifdef DOUBLE_SIDED
          if (!gl_FrontFacing) snowCover *= 0.2;
        #endif
        #ifdef USE_COLOR
          float snowShade = mix(0.55, 1.0, clamp(vColor.g, 0.0, 1.0));
        #else
          float snowShade = 1.0;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.82, 0.92) * snowShade, snowCover * 0.94);`,
      );
  });
