import {
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { shineTime } from '../materials/shine';
import { NOISE_GLSL } from './shaderNoise';

/** Полуширина пламени, метры. */
const RADIUS = 0.4;
/** На сколько длин клинка полоса заходит за гарду и за остриё. */
const REACH = { before: 0.16, after: 0.55 };
/** На столько метров пламя отодвинуто от камеры: меч остаётся поверх него. */
const BEHIND = 0.08;

const quad = new PlaneGeometry(1, 1);

const vertexShader = /* glsl */ `
  uniform vec3 uFrom;
  uniform vec3 uTo;
  varying vec2 vPoint;
  varying float vLength;
  void main() {
    // Полоса вдоль клинка, всегда повёрнутая к камере.
    vec3 from = (modelViewMatrix * vec4(uFrom, 1.0)).xyz;
    vec3 to = (modelViewMatrix * vec4(uTo, 1.0)).xyz;
    vec3 line = to - from;
    vLength = length(line);
    vec2 axis = length(line.xy) > 0.001 ? normalize(line.xy) : vec2(0.0, 1.0);
    float share = mix(-${REACH.before.toFixed(2)}, ${(1 + REACH.after).toFixed(2)}, uv.y);
    vPoint = vec2(position.x * 2.0 * ${RADIUS.toFixed(2)}, share);
    vec3 point = from + line * share;
    point.xy += vec2(axis.y, -axis.x) * vPoint.x;
    point.z -= ${BEHIND.toFixed(2)};
    gl_Position = projectionMatrix * vec4(point, 1.0);
  }
`;

/** Языки текут к острию; от сердцевины к краю цвет идёт по радуге, хвост за остриём синий. */
const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uPower;
  uniform float uSeed;
  varying vec2 vPoint;
  varying float vLength;
  ${NOISE_GLSL}
  void main() {
    float along = vPoint.y;
    float lick = noise(vec2(vPoint.x * 6.0 + uSeed, along * 5.0 - uTime * 3.4)) * 0.65
      + noise(vec2(vPoint.x * 15.0 - uSeed, along * 11.0 - uTime * 5.6)) * 0.35;
    float width = ${RADIUS.toFixed(2)} * smoothstep(-0.16, 0.2, along)
      * (1.0 - smoothstep(0.86, 1.55, along)) * (0.62 + 0.62 * lick);
    float away = abs(vPoint.x) / max(width, 0.001);
    if (away > 1.0) discard;
    float hue = away * 0.88 + max(0.0, along - 0.86) * 1.25;
    vec3 color = vec3(1.0, 0.96, 0.82);
    color = mix(color, vec3(1.0, 0.6, 0.12), smoothstep(0.12, 0.36, hue));
    color = mix(color, vec3(0.28, 0.95, 0.34), smoothstep(0.42, 0.6, hue));
    color = mix(color, vec3(0.12, 0.56, 1.0), smoothstep(0.64, 0.86, hue));
    // Середина прозрачнее краёв: меч должно быть видно.
    float light = smoothstep(1.0, 0.2, away) * mix(0.42, 1.0, smoothstep(0.0, 0.42, away))
      * (0.45 + 0.85 * lick) * uPower;
    gl_FragColor = vec4(color * light, min(light * 0.3, 0.5));
  }
`;

/**
 * Прозрачное пламя вокруг клинка. Меш кладут в саму модель оружия и задают линию в её осях —
 * тогда пламя не отстаёт от быстрого взмаха.
 */
export class BladeFlame {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor() {
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uFrom: { value: new Vector3() },
        uTo: { value: new Vector3(0, 1, 0) },
        uTime: shineTime,
        uPower: { value: 0 },
        uSeed: { value: Math.random() * 40 },
      },
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    this.mesh = new Mesh(quad, this.material);
    // Полосу строит шейдер, границ меша three.js не знает.
    this.mesh.frustumCulled = false;
  }

  setLine(from: Vector3, to: Vector3): void {
    this.material.uniforms.uFrom.value.copy(from);
    this.material.uniforms.uTo.value.copy(to);
  }

  /** Яркость: 0 — не видно, 1 — обычная. */
  setPower(power: number): void {
    this.material.uniforms.uPower.value = power;
    this.mesh.visible = power > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.material.dispose();
  }
}
