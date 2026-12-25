import {
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { NOISE_GLSL } from '@/engine/vfx/shaderNoise';
import type { EffectDefinition, HeldBlade } from '@/engine/vfx/types';

const DURATION = 1.05;
/** Оборот длится столько же, сколько вихрь ранит, см. skill3 в правилах Воина. */
const TURN_TIME = 0.5;
/** Радиус дуг чуть меньше радиуса поражения: у врага есть и своя толщина. */
const RADIUS = 3.6;
const HEIGHT = 1.35;
/** Куда смотрит клинок относительно героя в начале оборота, радианы. */
const START_ANGLE = -0.9;
/** Огонь на острие, частиц в секунду. */
const FLAME_RATE = 420;
const DUST_COUNT = 26;
const DUST = new Color('#8f7a55');

interface Arc {
  color: string;
  /** Внутренний и внешний край, доли радиуса. */
  inner: number;
  outer: number;
  strength: number;
  /** На сколько дуга отстаёт от клинка, радианы. */
  lag?: number;
  /** Наклон вбок и вперёд, радианы: дуги лежат в разных плоскостях. */
  tilt?: readonly [side: number, forward: number];
}

interface SpinLook {
  /** С какой заточки меча. */
  from: number;
  flame: readonly [string, string];
  arcs: readonly Arc[];
}

/** Чем лучше заточен меч, тем богаче вихрь. */
const LOOKS: readonly SpinLook[] = [
  {
    from: 0,
    flame: ['#ff8a1e', '#ffc861'],
    arcs: [
      { color: '#e39a1f', inner: 0.42, outer: 0.92, strength: 1.45 },
      { color: '#ff7a1e', inner: 0.62, outer: 1, strength: 0.9, lag: 0.5, tilt: [0.1, -0.06] },
    ],
  },
  {
    from: 4,
    flame: ['#5f86ff', '#b9d4ff'],
    arcs: [
      { color: '#5a63ff', inner: 0.5, outer: 1.04, strength: 1.25, tilt: [0.12, 0.05] },
      { color: '#d9a02c', inner: 0.26, outer: 0.66, strength: 0.85, lag: 0.6, tilt: [-0.1, 0] },
    ],
  },
  {
    from: 7,
    flame: ['#c9ff5a', '#ffffff'],
    arcs: [
      { color: '#49bfff', inner: 0.46, outer: 1.06, strength: 1.15, tilt: [0.13, 0.05] },
      { color: '#e4f6ff', inner: 0.66, outer: 0.96, strength: 0.7, lag: 0.25, tilt: [0.13, 0.05] },
      { color: '#ff9422', inner: 0.24, outer: 0.76, strength: 0.95, lag: 0.7, tilt: [-0.14, 0.06] },
    ],
  },
  {
    from: 9,
    flame: ['#ff5ae6', '#ffd9ff'],
    arcs: [
      { color: '#ff35dc', inner: 0.5, outer: 1.1, strength: 1.3, tilt: [0.14, 0.05] },
      { color: '#8a3cff', inner: 0.66, outer: 1.04, strength: 0.8, lag: 0.4, tilt: [0.05, -0.1] },
      { color: '#ff6a24', inner: 0.28, outer: 0.98, strength: 0.85, lag: 0.9, tilt: [-0.24, 0.12] },
    ],
  },
];
const MAX_ARCS = Math.max(...LOOKS.map(({ arcs }) => arcs.length));

const discGeometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

const vertexShader = /* glsl */ `
  varying vec2 vDisc;
  void main() {
    vDisc = vec2(position.x, position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Две дуги напротив друг друга тянутся за клинком и закручиваются в спираль. */
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHead;
  uniform float uTurned;
  uniform float uInner;
  uniform float uStrength;
  uniform float uSeed;
  varying vec2 vDisc;
  const float PI = 3.14159265;

  ${NOISE_GLSL}
  void main() {
    float away = length(vDisc);
    if (away > 1.0) discard;
    float angle = atan(vDisc.x, vDisc.y);
    // Насколько давно клинок (или дуга напротив него) прошёл это место.
    float behind = mod(uHead - angle - (away - uInner) * 1.1, PI);
    float drawn = smoothstep(uTurned + 0.1, uTurned - 0.35, behind);
    float across = (away - uInner) / (1.0 - uInner);
    float band = smoothstep(0.0, 0.28, across) * smoothstep(1.0, 0.8, across);
    float wisps = noise(vec2(across * 11.0 + uSeed, behind * 1.5)) * 0.6
      + noise(vec2(across * 27.0 - uSeed, behind * 2.6)) * 0.4;
    float trail = smoothstep(0.0, 0.32, behind) * exp(-behind * 0.75) * smoothstep(PI, PI - 0.8, behind);
    float light = band * trail * drawn * (0.14 + 1.75 * wisps * wisps + 0.4 * across) * uStrength;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), wisps * across * 0.22), 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, min(light * 0.75, 0.8));
  }
`;

/** Сколько радиан клинок прошёл: ровный оборот, а дальше вихрь ещё крутится по инерции. */
const getTurn = (age: number): number => {
  const speed = (2 * Math.PI) / TURN_TIME;
  if (age <= TURN_TIME) return speed * age;
  return 2 * Math.PI + (speed * (1 - Math.exp(-6 * (age - TURN_TIME)))) / 6;
};

/** «Вихрь меча»: спиральные дуги кружат вокруг героя и едут вместе с ним. */
export const swordSpin: EffectDefinition = {
  poolSize: 4,
  duration: DURATION,
  create({ particles, lights }) {
    const object = new Group();
    const discs = Array.from({ length: MAX_ARCS }, () => {
      const material = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uColor: { value: new Color() },
          uHead: { value: 0 },
          uTurned: { value: 0 },
          uInner: { value: 0 },
          uStrength: { value: 0 },
          uSeed: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      });
      const mesh = new Mesh(discGeometry, material);
      object.add(mesh);
      return { mesh, uniforms: material.uniforms };
    });

    let arcs: readonly Arc[] = [];
    let follow: (() => Vector3 | null) | undefined;
    let readBlade: (() => HeldBlade | null) | undefined;
    let previousAge = 0;
    let owed = 0;
    let hasTip = false;
    let hasLanded = false;
    const flame = [new Color(), new Color()];
    const tip = new Vector3();
    const previousTip = new Vector3();
    const point = new Vector3();

    /** Огонь срывается с острия; между кадрами клинок пролетает полметра, поэтому заполняем и их. */
    const burn = ({ from, to }: HeldBlade, count: number) => {
      tip.copy(to);
      if (!hasTip) previousTip.copy(tip);
      hasTip = true;
      for (let i = 0; i < count; i++) {
        point.lerpVectors(previousTip, tip, Math.random());
        point.lerp(from, Math.random() ** 2 * 0.45);
        particles.emit({
          x: point.x + (Math.random() - 0.5) * 0.16,
          y: point.y + (Math.random() - 0.5) * 0.16,
          z: point.z + (Math.random() - 0.5) * 0.16,
          velocityX: (Math.random() - 0.5) * 1.2,
          velocityY: 0.3 + Math.random() * 1.1,
          velocityZ: (Math.random() - 0.5) * 1.2,
          color: flame[Math.random() < 0.7 ? 0 : 1],
          life: 0.18 + Math.random() * 0.3,
          size: 0.025 + Math.random() * 0.045,
          drag: 2,
        });
      }
      previousTip.copy(tip);
    };

    const raiseDust = ({ x, y, z }: Vector3) => {
      for (let i = 0; i < DUST_COUNT; i++) {
        const angle = (i / DUST_COUNT) * Math.PI * 2 + Math.random() * 0.3;
        const speed = 2.4 + Math.random() * 2.4;
        particles.emit({
          x: x + Math.sin(angle) * 0.4,
          y: y + 0.12,
          z: z + Math.cos(angle) * 0.4,
          velocityX: Math.sin(angle) * speed,
          velocityY: 0.4 + Math.random() * 0.8,
          velocityZ: Math.cos(angle) * speed,
          color: DUST,
          life: 0.3 + Math.random() * 0.3,
          size: 0.05 + Math.random() * 0.08,
          drag: 4,
        });
      }
    };

    return {
      object,
      play({ position, yaw, blade, body, refine = 0 }) {
        const look = LOOKS.findLast(({ from }) => refine >= from)!;
        arcs = look.arcs;
        follow = body;
        readBlade = blade;
        previousAge = 0;
        owed = 0;
        hasTip = false;
        hasLanded = false;
        flame.forEach((color, i) => color.set(look.flame[i]));
        object.position.copy(position);
        object.rotation.y = yaw;
        discs.forEach(({ mesh, uniforms }, i) => {
          const arc = arcs[i];
          mesh.visible = arc !== undefined;
          if (!arc) return;
          const [side, forward] = arc.tilt ?? [0, 0];
          mesh.scale.setScalar(RADIUS * arc.outer);
          mesh.position.y = HEIGHT + i * 0.05;
          mesh.rotation.set(forward, 0, side);
          uniforms.uColor.value.set(arc.color);
          uniforms.uInner.value = arc.inner / arc.outer;
          uniforms.uSeed.value = Math.random() * 40;
        });
      },
      update(age) {
        const delta = age - previousAge;
        const isFirst = previousAge === 0;
        previousAge = age;
        const center = follow?.();
        if (center) object.position.copy(center);

        const turned = getTurn(age);
        const fade = 1 - Math.max(0, (age - TURN_TIME) / (DURATION - TURN_TIME));
        arcs.forEach(({ strength, lag = 0 }, i) => {
          const { uniforms } = discs[i];
          uniforms.uHead.value = START_ANGLE + turned - lag;
          uniforms.uTurned.value = Math.max(0, turned - lag);
          uniforms.uStrength.value = strength * Math.min(1, age / 0.08) * fade ** 1.3;
        });

        const blade = age < TURN_TIME + 0.08 ? readBlade?.() : null;
        if (blade) {
          owed += delta * FLAME_RATE;
          const count = Math.floor(owed);
          owed -= count;
          burn(blade, count);
        }
        if (isFirst || (age >= 0.25 && age - delta < 0.25)) {
          point.copy(object.position).y += HEIGHT;
          lights.flash({
            position: point,
            color: arcs[0].color,
            intensity: 26,
            distance: 8,
            duration: 0.45,
          });
        }
        if (age >= TURN_TIME && !hasLanded) {
          hasLanded = true;
          if (center) raiseDust(center);
        }
      },
    };
  },
};
