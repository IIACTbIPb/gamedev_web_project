import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';

/** Сколько секунд след держится за клинком. */
const LIFE = 0.2;
const MAX_SAMPLES = 40;
/** На сколько частей делим путь между кадрами: быстрый взмах иначе вышел бы угловатым. */
const SMOOTHNESS = 5;
const ROWS = (MAX_SAMPLES - 1) * SMOOTHNESS + 1;
/** Яркость у основания клинка и у острия. */
const EDGE = [0.04, 0.36] as const;

interface Sample {
  from: Vector3;
  to: Vector3;
  at: number;
}

const point = new Vector3();

/** Точка гладкой кривой через четыре положения клинка. */
const spline = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number): Vector3 => {
  const [t2, t3] = [t * t, t * t * t];
  return point
    .copy(b)
    .multiplyScalar(2)
    .addScaledVector(c, t)
    .addScaledVector(a, -t)
    .addScaledVector(a, 2 * t2)
    .addScaledVector(b, -5 * t2)
    .addScaledVector(c, 4 * t2)
    .addScaledVector(d, -t2)
    .addScaledVector(a, -t3)
    .addScaledVector(b, 3 * t3)
    .addScaledVector(c, -3 * t3)
    .addScaledVector(d, t3)
    .multiplyScalar(0.5);
};

/** Светящаяся лента, которую клинок оставляет в воздухе при взмахе. */
export class BladeTrail {
  readonly mesh: Mesh;
  private readonly samples: Sample[] = [];
  private readonly positions = new BufferAttribute(new Float32Array(ROWS * 6), 3);
  private readonly colors = new BufferAttribute(new Float32Array(ROWS * 6), 3);
  private readonly geometry = new BufferGeometry();
  private readonly material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  });
  private readonly color: Color;

  constructor(color: string) {
    this.color = new Color(color);
    const indices = Array.from({ length: ROWS - 1 }, (_, i) => {
      const k = i * 2;
      return [k, k + 1, k + 2, k + 1, k + 3, k + 2];
    }).flat();
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('color', this.colors);
    this.geometry.setIndex(indices);
    this.mesh = new Mesh(this.geometry, this.material);
    // Вершины уже в координатах мира и меняются каждый кадр.
    this.mesh.frustumCulled = false;
  }

  /** Запоминает, где сейчас клинок. */
  add(from: Vector3, to: Vector3, now: number): void {
    const sample = this.samples.length < MAX_SAMPLES ? this.create() : this.samples.shift()!;
    sample.from.copy(from);
    sample.to.copy(to);
    sample.at = now;
    this.samples.push(sample);
  }

  /** Гасит старое и перестраивает ленту. Возвращает false, когда показывать уже нечего. */
  update(now: number): boolean {
    while (this.samples.length > 0 && now - this.samples[0].at > LIFE) this.samples.shift();
    const { samples } = this;
    if (samples.length < 2) {
      this.mesh.visible = false;
      return samples.length > 0;
    }

    let row = 0;
    const last = samples.length - 1;
    for (let i = 0; i < last; i++) {
      const near = [Math.max(0, i - 1), i, i + 1, Math.min(last, i + 2)].map((k) => samples[k]);
      const isLast = i === last - 1;
      for (let k = 0; k < SMOOTHNESS + Number(isLast); k++) {
        const t = k / SMOOTHNESS;
        const at = near[1].at + (near[2].at - near[1].at) * t;
        const fade = Math.max(0, 1 - (now - at) / LIFE) ** 1.5;
        this.setRow(row++, near, t, fade);
      }
    }
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
    this.geometry.setDrawRange(0, (row - 1) * 6);
    this.mesh.visible = true;
    return true;
  }

  clear(): void {
    this.samples.length = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  private create(): Sample {
    return { from: new Vector3(), to: new Vector3(), at: 0 };
  }

  private setRow(row: number, [a, b, c, d]: Sample[], t: number, fade: number): void {
    for (const [side, end] of (['from', 'to'] as const).entries()) {
      const { x, y, z } = spline(a[end], b[end], c[end], d[end], t);
      this.positions.setXYZ(row * 2 + side, x, y, z);
      const light = fade * EDGE[side];
      this.colors.setXYZ(
        row * 2 + side,
        this.color.r * light,
        this.color.g * light,
        this.color.b * light,
      );
    }
  }
}
