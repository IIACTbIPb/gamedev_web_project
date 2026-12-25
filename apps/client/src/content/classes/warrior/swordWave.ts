import {
  AdditiveBlending,
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { NOISE_GLSL } from '@/engine/vfx/shaderNoise';
import type { EffectDefinition } from '@/engine/vfx/types';
import { MAX_LAYERS, createGlowTexture, getWaveLook, type Layer } from './waveLook';

/** Скорость и дальность повторяют правила навыка: до кого волна дошла, того она и ранит. */
const SPEED = 18;
const RANGE = 8;
const DURATION = 0.8;
/** С этого мига волна гаснет, секунды. */
const FADE_FROM = 0.42;
/** Дойдя до предела, волна ещё немного проплывает вперёд. */
const DRIFT = 1.1;
const HEIGHT = 1.15;
/** Полуширина у самой широкой волны, доля её длины. */
const WIDTH = 0.6;
const GLOW_TIME = 0.45;
const SPARK_COUNT = 46;

/** Лежит на земле: x — вбок от −1 до 1, z — от героя (0) к переднему краю (1). */
const waveGeometry = new PlaneGeometry(2, 1, 24, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5);

const vertexShader = /* glsl */ `
  varying vec2 vWave;
  void main() {
    vWave = vec2(position.x, position.z);
    // Края чуть приподняты: волна видна и с низкой камеры.
    vec3 bent = position + vec3(0.0, 0.35 * position.x * position.x, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(bent, 1.0);
  }
`;

/** Дуга с ярким передним краем, за которым тянутся длинные полосы энергии. */
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uAge;
  uniform float uSeed;
  varying vec2 vWave;

  ${NOISE_GLSL}
  void main() {
    float side = abs(vWave.x);
    float front = sqrt(max(0.0, 1.0 - side * side));
    float behind = front - vWave.y;
    float wisps = noise(vec2(vWave.x * 13.0 + uSeed, vWave.y * 2.2 - uAge * 5.0)) * 0.65
      + noise(vec2(vWave.x * 34.0 - uSeed, vWave.y * 4.0 - uAge * 8.0)) * 0.35;
    float edge = smoothstep(-0.015, 0.05, behind + (wisps - 0.5) * 0.05);
    float rim = exp(-pow((behind - 0.09) / 0.085, 2.0));
    float body = exp(-max(behind, 0.0) * 2.3) * (0.2 + 0.95 * wisps * wisps);
    float open = smoothstep(0.02, 0.3, vWave.y) * smoothstep(1.0, 0.82, side);
    float light = edge * open * (rim * (0.4 + 0.6 * wisps) + body * 0.8) * uStrength;
    vec3 color = mix(uColor, vec3(1.0), rim * wisps * 0.2);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, min(light * 0.8, 0.8));
  }
`;

const UP = new Vector3(0, 1, 0);

/** Волна энергии от меча: дуги расходятся вперёд вровень с тем, как она ранит. */
export const swordWave: EffectDefinition = {
  poolSize: 4,
  duration: DURATION,
  create({ particles, lights }) {
    const object = new Group();
    const waves = Array.from({ length: MAX_LAYERS }, (_, i) => {
      const material = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uColor: { value: new Color() },
          uStrength: { value: 1 },
          uAge: { value: 0 },
          uSeed: { value: i * 7.3 },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        // Светится, но и немного закрывает фон: от одного сложения цвет на дневной траве белел бы.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      });
      const mesh = new Mesh(waveGeometry, material);
      mesh.rotation.order = 'YXZ';
      object.add(mesh);
      return { mesh, uniforms: material.uniforms };
    });
    const glow = new Sprite(
      new SpriteMaterial({
        map: createGlowTexture(),
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    glow.position.y = 0.3;
    object.add(glow);

    let layers: readonly Layer[] = [];
    const forward = new Vector3();
    const velocity = new Vector3();
    const sparkColor = new Color();

    return {
      object,
      play({ position, yaw, refine = 0 }) {
        const look = getWaveLook(refine);
        layers = look.layers;
        forward.set(Math.sin(yaw), 0, Math.cos(yaw));
        object.position.copy(position);
        object.position.y += HEIGHT;
        object.rotation.y = yaw;
        glow.material.color.set(look.glow);

        waves.forEach(({ mesh, uniforms }, i) => {
          const layer = layers[i];
          mesh.visible = layer !== undefined;
          if (!layer) return;
          uniforms.uColor.value.set(layer.color);
          uniforms.uSeed.value = Math.random() * 50;
          // Слои на одной высоте мерцали бы.
          mesh.position.y = i * 0.04;
          mesh.rotation.set(-(layer.pitch ?? 0), 0, layer.roll ?? 0);
        });

        lights.flash({
          position: object.position,
          velocity: velocity.copy(forward).multiplyScalar(SPEED * 0.8),
          color: layers[layers.length > 1 ? 1 : 0].color,
          intensity: 34,
          distance: 9,
          duration: DURATION * 0.7,
        });

        sparkColor.set(look.sparks);
        for (let i = 0; i < SPARK_COUNT; i++) {
          // Искры летят веером вместе с передним краем.
          const angle = (Math.random() - 0.5) * 1.5;
          velocity
            .copy(forward)
            .applyAxisAngle(UP, angle)
            .multiplyScalar(SPEED * (0.55 + Math.random() * 0.55));
          const start = 0.6 + Math.random();
          particles.emit({
            x: object.position.x + (velocity.x / SPEED) * start,
            y: object.position.y + (Math.random() - 0.3) * 0.5,
            z: object.position.z + (velocity.z / SPEED) * start,
            velocityX: velocity.x,
            velocityY: Math.random() * 1.6,
            velocityZ: velocity.z,
            color: sparkColor,
            life: 0.35 + Math.random() * 0.35,
            size: 0.03 + Math.random() * 0.05,
            drag: 2.5,
          });
        }
      },
      update(age) {
        const reached = Math.min(RANGE, SPEED * age) + DRIFT * (age / DURATION);
        const fade = 1 - Math.max(0, (age - FADE_FROM) / (DURATION - FADE_FROM));
        layers.forEach(({ length, width = 1, strength }, i) => {
          const { mesh, uniforms } = waves[i];
          const size = Math.max(0.01, reached * length);
          mesh.scale.set(size * WIDTH * width, size * 0.35, size);
          uniforms.uAge.value = age;
          uniforms.uStrength.value = strength * fade ** 1.4;
        });
        const flash = Math.max(0, 1 - age / GLOW_TIME);
        glow.scale.setScalar(1.7 + age * 1.6);
        glow.material.opacity = flash ** 1.3 * 0.9;
      },
    };
  },
};
