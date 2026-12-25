import {
  AdditiveBlending,
  Color,
  CustomBlending,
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
import type { EffectDefinition, HeldBlade } from '@/engine/vfx/types';
import { createGlowTexture, getWaveLook } from './waveLook';

/** Меч заведён — с этого мига в него стекается энергия, секунды. */
const START = 0.26;
/** Перед самым ударом меч вспыхивает. */
const FULL = 0.86;
/** Гаснет до начала взмаха: за быстрым клинком свет не поспел бы. */
const DURATION = 0.96;
/** Сколько пятен света лежит вдоль клинка. */
const GLOWS = 5;
/** Частиц в секунду в начале и в конце накопления. */
const FLOW = [90, 300] as const;
const FLASH_EVERY = 0.13;
const RING_SIZE = 5.2;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const ringGeometry = new PlaneGeometry(RING_SIZE, RING_SIZE).rotateX(-Math.PI / 2);

const ringVertex = /* glsl */ `
  varying vec2 vRing;
  void main() {
    vRing = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Кольца на земле стягиваются к герою, а между ними закручиваются полосы. */
const ringFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAge;
  uniform float uPower;
  varying vec2 vRing;
  void main() {
    float away = length(vRing);
    float angle = atan(vRing.y, vRing.x);
    float swirl = 0.5 + 0.5 * sin(angle * 5.0 + away * 11.0 + uAge * 9.0);
    float wave = fract(away * 1.7 + uAge * (1.1 + uPower * 1.3));
    float ring = smoothstep(0.0, 0.75, wave) * smoothstep(1.0, 0.86, wave);
    float fade = smoothstep(1.0, 0.55, away) * smoothstep(0.08, 0.3, away);
    float light = (ring * (0.35 + 0.65 * swirl) + swirl * 0.1) * fade * uPower;
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, light * 0.5);
  }
`;

/**
 * Накопление перед «Волной клинка»: искры со всех сторон стекаются к мечу, он разгорается, а по
 * земле к герою стягиваются кольца.
 */
export const swordCharge: EffectDefinition = {
  poolSize: 4,
  duration: DURATION,
  create({ particles, lights }) {
    const object = new Group();
    const map = createGlowTexture();
    const glows = Array.from({ length: GLOWS }, () => {
      const glow = new Sprite(
        new SpriteMaterial({
          map,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      object.add(glow);
      return glow;
    });
    const ringMaterial = new ShaderMaterial({
      vertexShader: ringVertex,
      fragmentShader: ringFragment,
      uniforms: { uColor: { value: new Color() }, uAge: { value: 0 }, uPower: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    const ring = new Mesh(ringGeometry, ringMaterial);
    object.add(ring);

    let readBlade: (() => HeldBlade | null) | undefined;
    let previousAge = 0;
    let owed = 0;
    let nextFlash = 0;
    let hasBurst = false;
    const colors: Color[] = [new Color(), new Color()];
    const point = new Vector3();
    const from = new Vector3();

    /** Искра рождается вокруг и прилетает в точку клинка ровно к концу жизни. */
    const pull = ({ from: base, to: tip }: HeldBlade, power: number) => {
      point.lerpVectors(base, tip, Math.random() ** 0.7);
      from.randomDirection().multiplyScalar(1 + Math.random() * 1.5);
      from.y = Math.abs(from.y) * 0.8 - 0.35;
      from.add(point);
      const life = 0.24 + Math.random() * 0.22 - power * 0.06;
      particles.emit({
        x: from.x,
        y: from.y,
        z: from.z,
        velocityX: (point.x - from.x) / life,
        velocityY: (point.y - from.y) / life,
        velocityZ: (point.z - from.z) / life,
        color: colors[Math.random() < 0.6 ? 0 : 1],
        life,
        size: 0.035 + Math.random() * 0.045,
        drag: 0,
      });
    };

    const burst = ({ from: base, to: tip }: HeldBlade) => {
      for (let i = 0; i < 40; i++) {
        point.lerpVectors(base, tip, Math.random());
        from.randomDirection().multiplyScalar(1.5 + Math.random() * 2);
        particles.emit({
          x: point.x,
          y: point.y,
          z: point.z,
          velocityX: from.x,
          velocityY: from.y + 0.6,
          velocityZ: from.z,
          color: colors[1],
          life: 0.2 + Math.random() * 0.22,
          size: 0.025 + Math.random() * 0.03,
          drag: 3,
        });
      }
    };

    return {
      object,
      play({ position, blade, refine = 0 }) {
        const look = getWaveLook(refine);
        const main = look.layers[Math.min(1, look.layers.length - 1)].color;
        readBlade = blade;
        previousAge = 0;
        owed = 0;
        nextFlash = START;
        hasBurst = false;
        colors[0].set(main);
        colors[1].set(look.sparks);
        // Пятна света — в координатах мира: они лежат на клинке, а он движется сам.
        ring.position.copy(position);
        ring.position.y += 0.22;
        ringMaterial.uniforms.uColor.value.set(main);
        ringMaterial.uniforms.uPower.value = 0;
        for (const glow of glows) glow.visible = false;
      },
      update(age) {
        const delta = age - previousAge;
        previousAge = age;
        const power = clamp01((age - START) / (FULL - START));
        const release = clamp01((age - FULL) / (DURATION - FULL));
        const blade = age >= START ? readBlade?.() : null;
        ringMaterial.uniforms.uAge.value = age;
        ringMaterial.uniforms.uPower.value = blade ? power ** 0.7 * (1 - release) * 0.9 : 0;
        for (const glow of glows) glow.visible = Boolean(blade);
        if (!blade) return;

        if (age < FULL) {
          owed += delta * (FLOW[0] + (FLOW[1] - FLOW[0]) * power);
          for (; owed >= 1; owed--) pull(blade, power);
        } else if (!hasBurst) {
          hasBurst = true;
          burst(blade);
        }

        // Свет ползёт от гарды к острию, дрожит всё чаще и под конец вспыхивает.
        const flicker = 1 + Math.sin(age * (30 + 50 * power)) * 0.12 * power;
        const flash = age >= FULL ? 1 + 0.45 * (1 - release) : 1;
        glows.forEach((glow, i) => {
          const along = (i + 0.5) / GLOWS;
          const lit = clamp01(power * 1.7 - along * 0.7);
          glow.position.lerpVectors(blade.from, blade.to, along);
          glow.scale.setScalar((0.35 + 0.75 * lit) * flicker * flash);
          glow.material.color.copy(colors[0]).lerp(colors[1], 0.35 * power);
          glow.material.opacity = lit * 0.42 * (1 - release);
        });

        if (age >= nextFlash && age < FULL + 0.05) {
          nextFlash += FLASH_EVERY;
          point.lerpVectors(blade.from, blade.to, 0.45);
          lights.flash({
            position: point,
            color: colors[0],
            intensity: 4 + 20 * power,
            distance: 6,
            duration: FLASH_EVERY * 2.4,
          });
        }
      },
    };
  },
};
