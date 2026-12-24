import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { worldTime } from './clock';
import { SNOW_DECLARATIONS, snowUniforms } from './snow';

/** Снег идёт в коробке вокруг камеры: улетевшие с одной стороны хлопья входят с другой. */
const BOX = new Vector3(76, 34, 76);
const COUNT = 15000;

export interface Snowfall {
  points: Points;
  /** Высота холста в пикселях, центр коробки и яркость хлопьев. */
  update(viewHeight: number, center: Vector3, brightness: number): void;
}

/** Снегопад целиком считает видеокарта. Падает только там, где лежит снег. */
export const createSnowfall = (): Snowfall => {
  const seeds = new Float32Array(COUNT * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  const uniforms = {
    ...snowUniforms,
    worldTime,
    box: { value: BOX },
    center: { value: new Vector3() },
    viewHeight: { value: 1 },
    brightness: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      ${SNOW_DECLARATIONS}
      uniform float worldTime, viewHeight;
      uniform vec3 box, center;
      varying float vAlpha;
      void main() {
        float speed = 2.2 + position.x * 1.8;
        float phase = position.z * 40.0;
        vec3 drift = vec3(
          worldTime * 1.6 + sin(worldTime * 0.9 + phase) * 0.8,
          -worldTime * speed,
          worldTime * 0.7 + cos(worldTime * 0.7 + phase) * 0.8
        );
        vec3 corner = center - box * 0.5;
        vec3 at = corner + mod(position * box + drift - corner, box);

        vec3 fromCenter = abs(at - center) / (box * 0.5);
        float edge = max(fromCenter.x, fromCenter.z);
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((0.055 + position.y * 0.07) * projectionMatrix[1][1] * viewHeight * 0.5 / -view.z, 1.0, 26.0);
        // У края снегопад редеет: хлопья пропадают поодиночке.
        float isFalling = step(position.y, snowAt(at.xz).r);
        vAlpha = isFalling * smoothstep(1.0, 0.72, edge) * smoothstep(0.6, 2.0, -view.z) * 0.9;
        if (vAlpha <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float brightness;
      varying float vAlpha;
      void main() {
        float softness = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(0.94, 0.97, 1.0) * brightness, softness * vAlpha);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;

  return {
    points,
    update: (viewHeight, center, brightness) => {
      uniforms.viewHeight.value = viewHeight;
      uniforms.center.value.copy(center);
      uniforms.brightness.value = brightness;
    },
  };
};
