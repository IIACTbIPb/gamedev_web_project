import { MeshStandardMaterial, type Texture } from 'three';
import { worldTime } from './clock';

/** Вода: две бегущие навстречу ряби, у берега прозрачнее. Глубина — в атрибуте `depth`. */
export const createWaterMaterial = (ripples: Texture): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    color: '#35595b',
    roughness: 0.16,
    metalness: 0,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.worldTime = worldTime;
    shader.uniforms.ripples = { value: ripples };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float depth;\nvarying float vDepth;\nvarying vec2 vWater;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDepth = depth;\nvWater = position.xz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float worldTime;\nuniform sampler2D ripples;\nvarying float vDepth;\nvarying vec2 vWater;',
      )
      .replace(
        '#include <map_fragment>',
        `
        float foam = smoothstep(0.32, 0.02, vDepth + sin(worldTime * 0.9 + vWater.x * 0.7 + vWater.y * 0.5) * 0.06);
        diffuseColor.rgb = mix(diffuseColor.rgb * 1.5, diffuseColor.rgb * 0.7, smoothstep(0.2, 2.4, vDepth));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.72, 0.68), foam * 0.35);
        diffuseColor.a = smoothstep(0.0, 0.25, vDepth) * mix(0.66, 0.93, smoothstep(0.2, 2.2, vDepth));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 rippleA = texture2D(ripples, vWater / 9.0 + vec2(worldTime * 0.018, worldTime * 0.03)).xyz * 2.0 - 1.0;
        vec3 rippleB = texture2D(ripples, vWater.yx / 14.0 - vec2(worldTime * 0.021, worldTime * 0.012)).xyz * 2.0 - 1.0;
        vec2 slopeXZ = (rippleA.xy + rippleB.xy) * 0.75;
        normal = normalize((viewMatrix * vec4(normalize(vec3(slopeXZ.x, 1.0, slopeXZ.y)), 0.0)).xyz);`,
      );
  };
  return material;
};
