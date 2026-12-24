import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Vector3,
} from 'three';
import type { EffectDefinition } from '@/engine/vfx/types';

const DURATION = 0.4;
const TRAVEL_DISTANCE = 2.2;
const START_FORWARD = 1.2;
const START_HEIGHT = 1.8;
const RING_DELAY = 0.18;
const SPARK_COUNT = 60;

const SPARK_COLOR = new Color('#ff8a3c');
const UP = new Vector3(0, 1, 0);

const ringGeometry = new RingGeometry(0.7, 1, 40);
const ringMaterial = new MeshBasicMaterial({
  color: '#ff6a2a',
  opacity: 0.8,
  transparent: true,
  depthWrite: false,
  side: DoubleSide,
  blending: AdditiveBlending,
});

/** Ударная волна от кулака: два кольца, расходящиеся вперёд. */
export const fistShockwave: EffectDefinition = {
  poolSize: 4,
  duration: DURATION,
  create({ particles, lights }) {
    const object = new Group();
    const rings = [0, RING_DELAY].map((delay) => {
      const mesh = new Mesh(ringGeometry, ringMaterial);
      object.add(mesh);
      return { mesh, delay };
    });

    const forward = new Vector3();
    const velocity = new Vector3();

    return {
      object,
      play({ position, yaw }) {
        forward.set(Math.sin(yaw), 0, Math.cos(yaw));
        object.position.copy(position).addScaledVector(forward, START_FORWARD);
        object.position.y += START_HEIGHT;
        object.rotation.y = yaw;

        lights.flash({
          position: object.position,
          color: '#ff7a30',
          intensity: 25,
          distance: 8,
          duration: DURATION,
        });

        for (let i = 0; i < SPARK_COUNT; i++) {
          const angle = Math.random() * Math.PI * 2;
          const spread = 2 + Math.random() * 4;
          velocity
            .set(Math.cos(angle) * spread, Math.sin(angle) * spread, 3 + Math.random() * 6)
            .applyAxisAngle(UP, yaw);
          particles.emit({
            x: object.position.x,
            y: object.position.y,
            z: object.position.z,
            velocityX: velocity.x,
            velocityY: velocity.y,
            velocityZ: velocity.z,
            color: SPARK_COLOR,
            life: DURATION + Math.random() * 0.2,
            size: 0.08 + Math.random() * 0.14,
            drag: 4,
          });
        }
      },
      update(age) {
        for (const { mesh, delay } of rings) {
          const progress = Math.min(1, Math.max(0, age / DURATION - delay) / (1 - delay));
          // Кольцо растёт и гаснет: к концу сжимается в ноль, чтобы не исчезать рывком.
          const size = progress > 0 ? (0.3 + progress * 1.4) * (1 - progress ** 3) : 0;
          mesh.scale.setScalar(size);
          mesh.position.z = progress * TRAVEL_DISTANCE;
        }
      },
    };
  },
};
