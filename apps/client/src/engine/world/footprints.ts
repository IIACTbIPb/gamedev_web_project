import {
  DataTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import { patchMaterial } from './patchMaterial';

export type FootprintKind = 'boot' | 'paw';

export interface Footprint {
  kind: FootprintKind;
  position: { x: number; y: number; z: number };
  /** Куда смотрит носок: 0 — на юг (+z). */
  yaw: number;
  /** Нормаль земли: след ложится по склону. */
  normal: Vector3;
  /** Длина следа, метры. */
  size: number;
}

/** Столько следов хранится сразу; когда места нет, новый занимает самый старый. */
const CAPACITY = 2600;
/** Секунды: сколько след держится чётким и когда его заносит совсем. */
const FADE = { from: 12, to: 40 };

const KINDS: readonly FootprintKind[] = ['boot', 'paw'];
const CELL = 128;

/** Расстояние до края овала в долях его размера: внутри меньше нуля. */
const oval = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): number =>
  (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);

/** Форма следа; носок сверху, координаты −1..1. */
const OUTLINES: Record<FootprintKind, (x: number, y: number) => number> = {
  boot: (x, y) =>
    Math.min(
      oval(x, y, 0, -0.3, 0.34, 0.48),
      oval(x, y, 0, 0.5, 0.27, 0.3),
      oval(x, y, 0, 0.18, 0.2, 0.3),
    ),
  paw: (x, y) =>
    Math.min(
      oval(x, y, 0, 0.3, 0.42, 0.34),
      oval(x, y, -0.52, -0.14, 0.17, 0.23),
      oval(x, y, -0.19, -0.42, 0.17, 0.25),
      oval(x, y, 0.19, -0.42, 0.17, 0.25),
      oval(x, y, 0.52, -0.14, 0.17, 0.23),
    ),
};

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Продавленный снег: ямка с валиком по краю. */
const getDepth = (kind: FootprintKind, x: number, y: number): number => {
  const distance = OUTLINES[kind](x, y);
  const rim = smooth(0.16, 0.05, distance) * smooth(-0.02, 0.05, distance);
  return smooth(0.03, -0.1, distance) - rim * 0.35;
};

const createAtlas = (): { color: Texture; normal: Texture } => {
  const width = CELL * KINDS.length;
  const color = new Uint8Array(width * CELL * 4);
  const normal = new Uint8Array(width * CELL * 4);
  KINDS.forEach((kind, column) => {
    for (let row = 0; row < CELL; row++)
      for (let i = 0; i < CELL; i++) {
        const x = ((i + 0.5) / CELL) * 2 - 1;
        const y = 1 - ((row + 0.5) / CELL) * 2;
        const step = 2 / CELL;
        const depth = getDepth(kind, x, y);
        const dx = (getDepth(kind, x + step, y) - getDepth(kind, x - step, y)) * 7;
        const dy = (getDepth(kind, x, y - step) - getDepth(kind, x, y + step)) * 7;
        const length = Math.hypot(dx, dy, 1);
        const at = (row * width + column * CELL + i) * 4;
        const inside = Math.max(0, depth);
        color.set(
          [
            232 - inside * 108,
            240 - inside * 84,
            249 - inside * 52,
            smooth(0, 0.3, Math.abs(depth)) * 255,
          ],
          at,
        );
        normal.set(
          [
            (dx / length / 2 + 0.5) * 255,
            (dy / length / 2 + 0.5) * 255,
            (1 / length / 2 + 0.5) * 255,
            255,
          ],
          at,
        );
      }
  });
  const toTexture = (data: Uint8Array): DataTexture => {
    const texture = new DataTexture(data, width, CELL);
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };
  const colorTexture = toTexture(color);
  colorTexture.colorSpace = SRGBColorSpace;
  return { color: colorTexture, normal: toTexture(normal) };
};

/** Все следы мира: одна пачка квадратов, которые шейдер сам гасит со временем. */
export class Footprints {
  readonly mesh: InstancedMesh;

  private readonly now = { value: 0 };
  /** Когда оставлен и какой: x — время, y — номер рисунка. */
  private readonly marks = new InstancedBufferAttribute(
    new Float32Array(CAPACITY * 2).fill(-1e6),
    2,
  );
  private next = 0;

  constructor() {
    const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.marks.setUsage(DynamicDrawUsage);
    geometry.setAttribute('mark', this.marks);
    const { color, normal } = createAtlas();
    const material = new MeshStandardMaterial({
      map: color,
      normalMap: normal,
      roughness: 1,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
    });
    patchMaterial(material, 'footprints', (shader) => {
      shader.uniforms.now = this.now;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec2 mark;\nuniform float now;\nvarying float vFade;',
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vec2 cell = vec2((uv.x + mark.y) / ${KINDS.length.toFixed(1)}, uv.y);
          vMapUv = cell;
          vNormalMapUv = cell;
          vFade = 1.0 - smoothstep(${FADE.from.toFixed(1)}, ${FADE.to.toFixed(1)}, now - mark.x);`,
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nif (vFade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\ndiffuseColor.a *= vFade * 0.9;',
        );
    });

    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
  }

  add({ kind, position, yaw, normal, size }: Footprint): void {
    const index = this.next;
    this.next = (index + 1) % CAPACITY;

    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    side.crossVectors(normal, forward).normalize();
    forward.crossVectors(side, normal);
    // В картинке носок сверху, то есть у края −z.
    matrix.makeBasis(side.negate(), up.copy(normal), forward.negate());
    matrix.scale(scale.setScalar(size));
    matrix.setPosition(position.x, position.y + LIFT, position.z);
    this.mesh.setMatrixAt(index, matrix);
    this.mesh.instanceMatrix.addUpdateRange(index * 16, 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.marks.setXY(index, this.now.value, KINDS.indexOf(kind));
    this.marks.addUpdateRange(index * 2, 2);
    this.marks.needsUpdate = true;
  }

  /** Секунды игрового времени: по ним следы гаснут. */
  update(now: number): void {
    this.now.value = now;
  }

  clear(): void {
    this.marks.array.fill(-1e6);
    this.marks.clearUpdateRanges();
    this.marks.needsUpdate = true;
  }
}

/** Приподнять над землёй: сетка земли чуть расходится с точной высотой. */
const LIFT = 0.03;
const forward = new Vector3();
const side = new Vector3();
const up = new Vector3();
const scale = new Vector3();
const matrix = new Matrix4();
