import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { EffectDefinition } from '@/engine/vfx/types';

const PARTICLE_COUNT = 150;
const BOLT_COUNT = 5;
const FORWARD = 1.5;
const HEIGHT = 1;

const PARTICLE_COLOR = new Color('#ff0000');

const boltGeometry = new CylinderGeometry(1, 1, 1, 4);
const boltMaterial = new MeshBasicMaterial({
  color: '#ffbb00',
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
  blending: AdditiveBlending,
});

const ORIGIN = new Vector3();
const matrix = new Matrix4();
const quaternion = new Quaternion();
const scale = new Vector3();

/** Кровавый взрыв с мерцающими молниями в точке удара. */
export const daggerBurst: EffectDefinition = {
  poolSize: 4,
  duration: 0.7,
  create({ particles, lights }) {
    const object = new InstancedMesh(boltGeometry, boltMaterial, BOLT_COUNT);
    const bolts = Array.from({ length: BOLT_COUNT }, () => ({
      rotation: new Euler(),
      size: 0,
      life: 0,
    }));

    return {
      object,
      play({ position, yaw }) {
        object.position.set(
          position.x + Math.sin(yaw) * FORWARD,
          position.y + HEIGHT,
          position.z + Math.cos(yaw) * FORWARD,
        );
        for (const bolt of bolts) {
          bolt.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI,
          );
          bolt.size = 1 + Math.random() * 2;
          bolt.life = 0.3 + Math.random() * 0.4;
        }

        lights.flash({
          position: object.position,
          color: '#ff3300',
          intensity: 20,
          distance: 10,
          duration: 1.5,
        });

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          particles.emit({
            x: object.position.x,
            y: object.position.y,
            z: object.position.z,
            velocityX: (Math.random() - 0.5) * 12,
            velocityY: (Math.random() - 0.5) * 12,
            velocityZ: (Math.random() - 0.5) * 12,
            color: PARTICLE_COLOR,
            life: 0.6 + Math.random() * 0.8,
            size: 0.1 + Math.random() * 0.2,
            drag: 4,
          });
        }
      },
      update(age) {
        bolts.forEach(({ rotation, size, life }, index) => {
          const isLit = age < life && Math.random() > 0.5;
          const current = isLit ? (1 - age / life) * size : 0;
          scale.set(0.1 * current, 3 * current, 0.1 * current);
          object.setMatrixAt(
            index,
            matrix.compose(ORIGIN, quaternion.setFromEuler(rotation), scale),
          );
        });
        object.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
