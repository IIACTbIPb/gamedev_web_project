import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

export interface ParticleOptions {
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  color: Color;
  /** Секунды жизни. */
  life: number;
  /** Радиус в метрах. */
  size: number;
  /** Сопротивление воздуха: 0 — летит без торможения. */
  drag: number;
}

const FLOATS_PER_PARTICLE = 13;

const vertexShader = /* glsl */ `
  uniform float uTime;
  attribute vec3 aOrigin;
  attribute vec3 aVelocity;
  attribute vec3 aColor;
  attribute vec4 aTiming; // birth, life, size, drag
  varying vec2 vUv2;
  varying vec3 vColor;

  void main() {
    float age = uTime - aTiming.x;
    float progress = age / aTiming.y;
    if (progress < 0.0 || progress >= 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // за пределами экрана
      return;
    }

    float drag = aTiming.w;
    float travel = drag > 0.0 ? (1.0 - exp(-drag * age)) / drag : age;
    float size = aTiming.z * (progress < 0.2 ? progress / 0.2 : (1.0 - progress) / 0.8);

    vec4 center = modelViewMatrix * vec4(aOrigin + aVelocity * travel, 1.0);
    center.xy += position.xy * size * 2.0;
    gl_Position = projectionMatrix * center;
    vUv2 = position.xy * 2.0;
    vColor = aColor;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv2;
  varying vec3 vColor;

  void main() {
    float alpha = 1.0 - smoothstep(0.75, 1.0, length(vUv2));
    if (alpha <= 0.0) discard;
    gl_FragColor = vec4(vColor, alpha * 0.85);
    #include <colorspace_fragment>
  }
`;

/**
 * Все частицы игры в одном буфере и одном draw call.
 *
 * Процессор пишет в буфер только в момент рождения частицы, полёт целиком считает
 * вершинный шейдер. Меш живёт всё время, поэтому во время боя ничего не
 * монтируется и не компилируется.
 */
export class ParticleSystem {
  readonly object: Mesh;

  private readonly capacity: number;
  private readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private readonly material: ShaderMaterial;
  private cursor = 0;

  constructor(capacity = 4096) {
    this.capacity = capacity;
    this.data = new Float32Array(capacity * FLOATS_PER_PARTICLE);
    this.buffer = new InstancedInterleavedBuffer(this.data, FLOATS_PER_PARTICLE);
    this.buffer.setUsage(DynamicDrawUsage);

    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.instanceCount = capacity;
    geometry.setIndex(quad.index);
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('aOrigin', new InterleavedBufferAttribute(this.buffer, 3, 0));
    geometry.setAttribute('aVelocity', new InterleavedBufferAttribute(this.buffer, 3, 3));
    geometry.setAttribute('aColor', new InterleavedBufferAttribute(this.buffer, 3, 6));
    geometry.setAttribute('aTiming', new InterleavedBufferAttribute(this.buffer, 4, 9));

    this.material = new ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    this.object = new Mesh(geometry, this.material);
    this.object.frustumCulled = false;
  }

  emit(particle: ParticleOptions): void {
    const { x, y, z, velocityX, velocityY, velocityZ, color, life, size, drag } = particle;
    const offset = this.cursor * FLOATS_PER_PARTICLE;
    const birth = this.material.uniforms.uTime.value;
    this.data.set(
      [
        x,
        y,
        z,
        velocityX,
        velocityY,
        velocityZ,
        color.r,
        color.g,
        color.b,
        birth,
        life,
        size,
        drag,
      ],
      offset,
    );
    // На видеокарту уйдут только изменённые частицы, а не весь буфер.
    this.buffer.addUpdateRange(offset, FLOATS_PER_PARTICLE);
    this.buffer.needsUpdate = true;
    this.cursor = (this.cursor + 1) % this.capacity;
  }

  update(delta: number): void {
    this.material.uniforms.uTime.value += delta;
  }
}
