import type { Material } from 'three';
import { worldTime } from './clock';
import { patchMaterial } from './patchMaterial';

/** Покачивает листву и траву: чем выше точка над землёй, тем сильнее. */
export const addWind = (material: Material): void =>
  patchMaterial(material, 'wind', (shader) => {
    shader.uniforms.worldTime = worldTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float worldTime;')
      .replace(
        '#include <project_vertex>',
        `
        #ifdef USE_INSTANCING
          vec3 rootPosition = instanceMatrix[3].xyz;
        #else
          vec3 rootPosition = vec3(0.0);
        #endif
        float gust = sin(worldTime * 1.3 + rootPosition.x * 0.15 + rootPosition.z * 0.11);
        float flutter = sin(worldTime * 3.1 + rootPosition.x + transformed.x * 1.7 + transformed.y * 2.3);
        float bend = min(transformed.y, 12.0) * 0.012;
        transformed.x += (gust + flutter * 0.45) * bend;
        transformed.z += (gust * 0.6 - flutter * 0.35) * bend;
        #include <project_vertex>`,
      );
    // Нормали листвы смотрят от центра кроны; с изнанки листа их переворачивать нельзя.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    );
  });
