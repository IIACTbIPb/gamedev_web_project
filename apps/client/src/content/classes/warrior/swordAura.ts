import {
  Color,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { BladeFlame } from '@/engine/vfx/BladeFlame';
import { NOISE_GLSL } from '@/engine/vfx/shaderNoise';
import type { EffectDefinition, HeldBlade } from '@/engine/vfx/types';

const DURATION = 1.5;
const RING_SIZE = 5.6;
const COLUMN = { radius: 0.95, height: 4 };
/** Когда круг и столб начинают гаснуть, секунды. */
const FADE_FROM = 0.75;
const SPARK_COUNT = 34;
/** Искр в секунду, поднимающихся вокруг героя. */
const RISING = 70;

interface AuraLook {
  /** С какой заточки меча. */
  from: number;
  ring: string;
  /** Свет столба и цвет узких полос в нём. */
  column: string;
  streaks: readonly [string, string];
}

/** Чем лучше заточен меч, тем богаче вспышка. */
const LOOKS: readonly AuraLook[] = [
  { from: 0, ring: '#7fe4ff', column: '#e9ffdc', streaks: ['#ffffff', '#ffe9a8'] },
  { from: 4, ring: '#35bfc4', column: '#3a6dff', streaks: ['#8fb4ff', '#5fe0ff'] },
  { from: 7, ring: '#ffb027', column: '#ff4a3c', streaks: ['#a55cff', '#ff8fd0'] },
  { from: 9, ring: '#2fe07c', column: '#46b4ff', streaks: ['#ff62d2', '#ffcf4a'] },
];

const flat = { transparent: true, depthWrite: false, side: DoubleSide } as const;
const soft = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

const ringGeometry = new PlaneGeometry(RING_SIZE, RING_SIZE).rotateX(-Math.PI / 2);
const columnGeometry = new CylinderGeometry(1, 0.86, 1, 40, 1, true).translate(0, 0.5, 0);

const ringVertex = /* glsl */ `
  varying vec2 vRing;
  void main() {
    vRing = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Светлый диск с ярким ободом; по ободу бегут клочья света. */
const ringFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAge;
  uniform float uPower;
  uniform float uOpen;
  varying vec2 vRing;
  ${NOISE_GLSL}
  void main() {
    float away = length(vRing) / max(uOpen, 0.01);
    if (away > 1.0) discard;
    vec2 way = normalize(vRing + 0.0001);
    float wisps = noise(way * 4.0 + vec2(uAge * 1.3, -uAge)) * 0.6
      + noise(way * 11.0 + away * 5.0 - uAge * 2.0) * 0.4;
    float rim = exp(-pow((away - 0.76) / 0.12, 2.0));
    float light = (rim * (0.15 + 1.15 * wisps) + (1.0 - away) * 0.55 + smoothstep(1.0, 0.6, away) * 0.14 * wisps)
      * uPower;
    vec3 color = mix(uColor, vec3(1.0), smoothstep(0.45, 0.0, away) * 0.7);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, min(light * 0.55, 0.7));
  }
`;

const columnVertex = /* glsl */ `
  varying vec3 vColumn;
  void main() {
    vColumn = vec3(normalize(position.xz), position.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Дымка света, а в ней узкие полосы, уходящие вверх. */
const columnFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uFirst;
  uniform vec3 uSecond;
  uniform float uAge;
  uniform float uPower;
  varying vec3 vColumn;
  ${NOISE_GLSL}
  void main() {
    vec2 around = vColumn.xy;
    float height = vColumn.z;
    float haze = noise(around * 2.6 + vec2(7.0, height * 2.4 - uAge * 3.2));
    float lane = noise(around * 9.0 + 3.0);
    float streak = smoothstep(0.6, 0.88, lane)
      * smoothstep(0.35, 0.8, noise(vec2(lane * 40.0, height * 2.0 - uAge * 4.5)));
    float fade = smoothstep(1.0, 0.25, height) * smoothstep(0.0, 0.06, height);
    vec3 accent = mix(uFirst, uSecond, step(0.5, noise(around * 3.0 + 11.0)));
    float light = (haze * haze * 0.7 + streak * 0.72) * fade * uPower;
    gl_FragColor = vec4(mix(uColor, accent, streak), 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, min(light * 0.45, 0.6));
  }
`;

/** «Аура меча»: клинок вспыхивает, под ногами раскрывается круг, вокруг встаёт столб света. */
export const swordAura: EffectDefinition = {
  poolSize: 4,
  duration: DURATION,
  create({ particles, lights }) {
    const object = new Group();
    const ringUniforms = {
      uColor: { value: new Color() },
      uAge: { value: 0 },
      uPower: { value: 0 },
      uOpen: { value: 0 },
    };
    const ring = new Mesh(
      ringGeometry,
      new ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: ringUniforms,
        ...flat,
        ...soft,
      }),
    );
    ring.position.y = 0.22;
    const columnUniforms = {
      uColor: { value: new Color() },
      uFirst: { value: new Color() },
      uSecond: { value: new Color() },
      uAge: { value: 0 },
      uPower: { value: 0 },
    };
    const column = new Mesh(
      columnGeometry,
      new ShaderMaterial({
        vertexShader: columnVertex,
        fragmentShader: columnFragment,
        uniforms: columnUniforms,
        ...flat,
        ...soft,
      }),
    );
    // Вспышка поверх постоянного пламени, которое ведёт статус. Клинок задан в координатах мира.
    const flare = new BladeFlame();
    const ground = new Group().add(ring, column);
    object.add(ground, flare.mesh);

    let readBlade: (() => HeldBlade | null) | undefined;
    let previousAge = 0;
    let owed = 0;
    const colors = [new Color(), new Color(), new Color()];
    const point = new Vector3();
    const way = new Vector3();

    const spark = (at: Vector3, speed: Vector3, life: number, size: number, drag: number) =>
      particles.emit({
        x: at.x,
        y: at.y,
        z: at.z,
        velocityX: speed.x,
        velocityY: speed.y,
        velocityZ: speed.z,
        color: colors[Math.floor(Math.random() * colors.length)],
        life,
        size,
        drag,
      });

    return {
      object,
      play({ position, blade, refine = 0 }) {
        const look = LOOKS.findLast(({ from }) => refine >= from)!;
        readBlade = blade;
        previousAge = 0;
        owed = 0;
        ground.position.copy(position);
        ringUniforms.uColor.value.set(look.ring);
        columnUniforms.uColor.value.set(look.column);
        columnUniforms.uFirst.value.set(look.streaks[0]);
        columnUniforms.uSecond.value.set(look.streaks[1]);
        [look.ring, ...look.streaks].forEach((color, i) => colors[i].set(color));

        point.copy(position).y += 1.4;
        lights.flash({
          position: point,
          color: look.ring,
          intensity: 36,
          distance: 9,
          duration: 0.9,
        });
        const held = blade?.();
        if (!held) return;
        for (let i = 0; i < SPARK_COUNT; i++) {
          point.lerpVectors(held.from, held.to, Math.random());
          way.randomDirection().multiplyScalar(2.4 + Math.random() * 3.4);
          spark(point, way, 0.25 + Math.random() * 0.3, 0.02 + Math.random() * 0.03, 3);
        }
      },
      update(age) {
        const delta = age - previousAge;
        previousAge = age;
        const fade = 1 - Math.max(0, (age - FADE_FROM) / (DURATION - FADE_FROM));
        const open = 1 - (1 - Math.min(1, age / 0.32)) ** 3;
        ringUniforms.uAge.value = age;
        ringUniforms.uOpen.value = open;
        ringUniforms.uPower.value = fade ** 1.4 * 1.05;
        columnUniforms.uAge.value = age;
        columnUniforms.uPower.value = Math.min(1, age / 0.16) * fade ** 1.5 * 1.15;
        column.scale.set(COLUMN.radius, COLUMN.height * (0.35 + 0.65 * open), COLUMN.radius);

        const held = readBlade?.();
        if (held) flare.setLine(held.from, held.to);
        flare.setPower(held ? 1.5 * Math.min(1, age / 0.08) * Math.max(0, 1 - age / 0.95) : 0);

        owed += age < FADE_FROM ? delta * RISING : 0;
        for (; owed >= 1; owed--) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 0.7 + Math.random() * 1.1;
          point.set(Math.sin(angle) * radius, 0.2, Math.cos(angle) * radius).add(ground.position);
          way.set(0, 1.8 + Math.random() * 2.2, 0);
          spark(point, way, 0.5 + Math.random() * 0.5, 0.02 + Math.random() * 0.03, 0.8);
        }
      },
    };
  },
};
