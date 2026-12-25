import {
  AdditiveBlending,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Sphere,
  type Vector3,
} from 'three';
import { patchMaterial } from '../world/patchMaterial';
import { shineTime } from './shine';

/** На каком расстоянии от оси клинка свечение сходит на нет, метры. */
const RADIUS = 0.34;
/** На сколько ореол отодвинут от камеры, чтобы не закрывать сам клинок. */
const BEHIND = 0.1;
const BRIGHTNESS = 0.42;

const quad = new PlaneGeometry(1, 1);
const materials = new Map<string, MeshBasicMaterial>();

const vertexShader = /* glsl */ `
  // Полоса вдоль клинка, всегда повёрнутая к камере.
  vec3 auraFrom = (modelViewMatrix * vec4(uAuraFrom, 1.0)).xyz;
  vec3 auraTo = (modelViewMatrix * vec4(uAuraTo, 1.0)).xyz;
  vec2 auraAxis = auraTo.xy - auraFrom.xy;
  vAuraLength = length(auraAxis);
  auraAxis = vAuraLength > 0.001 ? auraAxis / vAuraLength : vec2(0.0, 1.0);
  float auraEnd = step(0.0, position.y);
  vAuraPoint = vec2(
    position.x * 2.0 * uAuraRadius,
    mix(-uAuraRadius, vAuraLength + uAuraRadius, auraEnd)
  );
  vec4 mvPosition = vec4(mix(auraFrom, auraTo, auraEnd), 1.0);
  mvPosition.xy = auraFrom.xy + auraAxis * vAuraPoint.y + vec2(auraAxis.y, -auraAxis.x) * vAuraPoint.x;
  mvPosition.z -= uAuraBehind;
  gl_Position = projectionMatrix * mvPosition;
`;

const fragmentShader = /* glsl */ `
  #include <color_fragment>
  {
    float along = clamp(vAuraPoint.y, 0.0, vAuraLength);
    float away = length(vAuraPoint - vec2(0.0, along)) / uAuraRadius;
    float soft = pow(max(0.0, 1.0 - away), 2.2);
    // Свечение дышит и медленно переливается вдоль клинка.
    float flow = 0.85 + 0.15 * sin(uAuraTime * 2.2) + 0.18 * sin(vAuraPoint.y * 7.0 - uAuraTime * 2.6);
    diffuseColor.rgb *= soft * flow;
  }
`;

const varyings = /* glsl */ `
  #include <common>
  uniform float uAuraTime;
  uniform float uAuraRadius;
  uniform float uAuraBehind;
  uniform vec3 uAuraFrom;
  uniform vec3 uAuraTo;
  varying vec2 vAuraPoint;
  varying float vAuraLength;
`;

/** Отрезок, вокруг которого светится ореол, в осях предмета. */
interface Line {
  from: Vector3;
  to: Vector3;
}

const getMaterial = (color: string, glow: number, { from, to }: Line): MeshBasicMaterial => {
  const key = [color, glow, ...from, ...to].join(':');
  let material = materials.get(key);
  if (!material) {
    material = new MeshBasicMaterial({
      // Яркость — в цвете: прозрачность занята невидимостью героя.
      color: new Color(color).multiplyScalar(BRIGHTNESS * glow),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    });
    patchMaterial(material, 'aura', (shader) => {
      Object.assign(shader.uniforms, {
        uAuraTime: shineTime,
        uAuraRadius: { value: RADIUS },
        uAuraBehind: { value: BEHIND },
        uAuraFrom: { value: from },
        uAuraTo: { value: to },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', varyings)
        .replace('#include <project_vertex>', vertexShader);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', varyings)
        .replace('#include <color_fragment>', fragmentShader);
    });
    materials.set(key, material);
  }
  return material;
};

/**
 * Мягкий ореол вокруг клинка. Геометрия и материалы общие, освобождать их не нужно.
 */
export const createAura = (color: string, glow: number, line: Line): Mesh => {
  // Полосу строит шейдер, поэтому границы для отсечения задаём сами.
  quad.boundingSphere ??= new Sphere(undefined, 4);
  return new Mesh(quad, getMaterial(color, glow, line));
};
