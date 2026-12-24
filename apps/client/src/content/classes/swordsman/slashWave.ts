import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { EffectDefinition } from '@/engine/vfx/types';

const TRAVEL_TIME = 0.35;
const TRAVEL_DISTANCE = 4;
const START_HEIGHT = 1.2;
const START_FORWARD = 0.7;
const TILT = -Math.PI / 4;
const SPARK_COUNT = 80;

const SPARK_COLOR = new Color('#ffcc00');
const UP = new Vector3(0, 1, 0);

const waveGeometry = new SphereGeometry(1, 16, 16);
const createGlowMaterial = (color: string, opacity: number) =>
  new MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
const coreMaterial = createGlowMaterial('#ffffff', 1);
const glowMaterial = createGlowMaterial('#ff3300', 0.6);

/** Огненная волна от меча, летящая вперёд. */
export const slashWave: EffectDefinition = {
  poolSize: 4,
  duration: TRAVEL_TIME,
  create({ particles, lights }) {
    const object = new Group();
    const core = new Mesh(waveGeometry, coreMaterial);
    const glow = new Mesh(waveGeometry, glowMaterial);
    core.rotation.z = TILT;
    glow.rotation.z = TILT;
    object.add(core, glow);

    const forward = new Vector3();
    const spark = new Vector3();
    const sparkVelocity = new Vector3();

    return {
      object,
      play({ position, yaw }) {
        forward.set(Math.sin(yaw), 0, Math.cos(yaw));
        object.position.copy(position).addScaledVector(forward, START_FORWARD);
        object.position.y += START_HEIGHT;
        object.rotation.y = yaw;

        lights.flash({
          position: object.position,
          velocity: forward.clone().multiplyScalar(TRAVEL_DISTANCE / TRAVEL_TIME),
          color: '#ff6600',
          intensity: 30,
          distance: 8,
          duration: TRAVEL_TIME,
        });

        for (let i = 0; i < SPARK_COUNT; i++) {
          // Искры рождаются вдоль лезвия волны и летят вместе с ней.
          const along = (Math.random() - 0.5) * 2.5;
          spark.set(-Math.sin(TILT) * along, Math.cos(TILT) * along, 0);
          spark.applyAxisAngle(UP, yaw).add(object.position);
          sparkVelocity
            .set((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3, 8 + Math.random() * 6)
            .applyAxisAngle(UP, yaw);
          particles.emit({
            x: spark.x,
            y: spark.y,
            z: spark.z,
            velocityX: sparkVelocity.x,
            velocityY: sparkVelocity.y,
            velocityZ: sparkVelocity.z,
            color: SPARK_COLOR,
            life: TRAVEL_TIME + Math.random() * 0.2,
            size: 0.08 + Math.random() * 0.16,
            drag: 4,
          });
        }
      },
      update(age) {
        const progress = age / TRAVEL_TIME;
        const fade = 1 - progress ** 3;
        core.position.z = progress * TRAVEL_DISTANCE;
        glow.position.z = core.position.z;
        core.scale.set(0.1 * fade, 2.5 * fade, 0.8 * fade);
        glow.scale.set(0.3 * fade, 2.8 * fade, 1.2 * fade);
      },
    };
  },
};
