import { Group, PointLight, Vector3, type ColorRepresentation } from 'three';

export interface FlashOptions {
  position: Vector3;
  color: ColorRepresentation;
  intensity: number;
  /** Радиус действия, метры. */
  distance: number;
  /** Секунды до полного затухания. */
  duration: number;
  /** Скорость движения источника, м/с. */
  velocity?: Vector3;
}

interface Slot {
  light: PointLight;
  velocity: Vector3;
  intensity: number;
  age: number;
  duration: number;
}

/**
 * Фиксированный набор источников для вспышек.
 *
 * Число источников зашито в шейдер каждого освещённого материала: добавить или
 * скрыть хотя бы один — значит перекомпилировать их все прямо посреди боя. Поэтому
 * источники всегда в сцене и всегда visible, а «выключены» нулевой яркостью.
 */
export class LightPool {
  readonly object = new Group();
  private readonly slots: Slot[];

  constructor(size = 4) {
    this.slots = Array.from({ length: size }, () => {
      const light = new PointLight(0xffffff, 0, 10, 2);
      this.object.add(light);
      return { light, velocity: new Vector3(), intensity: 0, age: 0, duration: 0 };
    });
  }

  flash({ position, color, intensity, distance, duration, velocity }: FlashOptions): void {
    // Свободный слот или тот, что ближе всего к угасанию.
    const slot = this.slots.reduce((best, candidate) =>
      candidate.duration - candidate.age < best.duration - best.age ? candidate : best,
    );
    slot.light.position.copy(position);
    slot.light.color.set(color);
    slot.light.distance = distance;
    if (velocity) slot.velocity.copy(velocity);
    else slot.velocity.set(0, 0, 0);
    slot.intensity = intensity;
    slot.age = 0;
    slot.duration = duration;
  }

  update(delta: number): void {
    for (const slot of this.slots) {
      if (slot.age >= slot.duration) continue;
      slot.age += delta;
      const remaining = Math.max(0, 1 - slot.age / slot.duration);
      slot.light.intensity = slot.intensity * remaining * remaining;
      slot.light.position.addScaledVector(slot.velocity, delta);
    }
  }
}
