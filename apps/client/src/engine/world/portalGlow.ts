import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
} from 'three';
import { worldTime } from './clock';

export interface PortalGlowOptions {
  /** Цвет сгустка и искр. */
  color: string;
  spark: string;
  /** Радиус сгустка, метры. */
  radius: number;
}

const SPARKS = 70;

const createCore = ({ color, radius }: PortalGlowOptions): Mesh => {
  const material = new ShaderMaterial({
    uniforms: { worldTime, tint: { value: new Color(color) } },
    transparent: true,
    depthWrite: false,
    // Всегда лицом к камере.
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy * 2.0;
        vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        center.xy += position.xy * ${(radius * 2).toFixed(2)};
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: /* glsl */ `
      uniform float worldTime;
      uniform vec3 tint;
      varying vec2 vAt;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }

      void main() {
        float distance = length(vAt);
        // Чем ближе к середине, тем сильнее закручено.
        float twist = 2.6 * (1.0 - distance) + worldTime * 0.7;
        vec2 swirled = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * vAt;
        float wisps = noise(swirled * 3.0 + worldTime * 0.2) * 0.65 + noise(swirled * 7.0 - worldTime * 0.35) * 0.35;
        float pulse = 1.0 + sin(worldTime * 1.7) * 0.05;
        float core = smoothstep(0.62 * pulse, 0.05, distance);
        float haze = smoothstep(1.0, 0.1, distance + (wisps - 0.5) * 0.55);
        vec3 color = tint * (0.55 + wisps * 0.6) + vec3(0.75, 0.05, 0.02) * pow(core, 3.0) * 0.5;
        gl_FragColor = vec4(color, clamp(haze * (0.35 + wisps * 0.5) + core * 0.75, 0.0, 0.96) * smoothstep(1.0, 0.75, distance));
        #include <colorspace_fragment>
      }`,
  });
  return new Mesh(new PlaneGeometry(1, 1), material);
};

/** Искры вылетают из сгустка по дуге и гаснут; полёт считает видеокарта. */
const createSparks = ({ spark, radius }: PortalGlowOptions): Points => {
  const seeds = new Float32Array(SPARKS * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  const viewHeight = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: { worldTime, viewHeight, tint: { value: new Color(spark) } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float worldTime, viewHeight;
      varying float vLight;
      void main() {
        float progress = fract(worldTime * (0.16 + position.y * 0.2) + position.x);
        float angle = position.z * 6.2832 + progress * 2.4;
        float tilt = (position.y - 0.5) * 2.6;
        float reach = ${radius.toFixed(2)} * (0.25 + progress * 1.35);
        vec3 at = vec3(cos(angle) * reach, sin(angle) * reach + progress * 0.7, sin(tilt) * reach * 0.5);
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float twinkle = 0.6 + 0.4 * sin(worldTime * 9.0 + position.x * 40.0);
        vLight = smoothstep(0.0, 0.12, progress) * smoothstep(1.0, 0.45, progress) * twinkle;
        gl_PointSize = clamp((0.09 + position.x * 0.1) * projectionMatrix[1][1] * viewHeight * 0.5 / -view.z, 1.5, 22.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      varying float vLight;
      void main() {
        float glow = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(tint * glow * glow * vLight * 1.6, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = ({ domElement }) => (viewHeight.value = domElement.height);
  return points;
};

/** Сияние в арке портала: клубящийся сгусток и искры вокруг. */
export const createPortalGlow = (options: PortalGlowOptions): Group =>
  new Group().add(createCore(options), createSparks(options));
