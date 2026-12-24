import { Group, type Object3D, type Vector3 } from 'three';
import { DamageNumbers } from './DamageNumbers';
import { EffectPool } from './EffectPool';
import { LightPool } from './LightPool';
import { ParticleSystem } from './ParticleSystem';
import type { EffectDefinition, EffectOrigin } from './types';

/** Сколько кадров держим все эффекты видимыми под экраном загрузки. */
const WARMUP_FRAMES = 3;

/**
 * Все эффекты игры. Создаются целиком при загрузке, в бою только переключаются:
 * ни монтирования React-компонентов, ни новых материалов, ни новых источников света.
 */
export class VfxEngine {
  readonly root = new Group();
  readonly particles = new ParticleSystem();

  private readonly lights = new LightPool();
  private readonly damageNumbers = new DamageNumbers();
  private readonly pools = new Map<EffectDefinition, EffectPool>();
  private readonly pooledObjects = new Group();
  private warmupFramesLeft = WARMUP_FRAMES;

  constructor(effects: Iterable<EffectDefinition>) {
    const tools = { particles: this.particles, lights: this.lights };
    for (const effect of effects) {
      const pool = new EffectPool(effect, tools);
      this.pools.set(effect, pool);
      this.pooledObjects.add(pool.object);
    }
    this.pooledObjects.add(this.damageNumbers.object);
    this.root.add(this.particles.object, this.lights.object, this.pooledObjects);
    this.setWarmup(true);
  }

  play(effect: EffectDefinition, origin: EffectOrigin): void {
    this.pools.get(effect)?.play(origin);
  }

  /** Всплывающее число: урон — красным с минусом, лечение — зелёным с плюсом. */
  showHealthChange(position: Vector3, delta: number): void {
    this.damageNumbers.show(position, delta);
  }

  update(delta: number): void {
    if (this.warmupFramesLeft > 0 && --this.warmupFramesLeft === 0) this.setWarmup(false);
    this.particles.update(delta);
    this.lights.update(delta);
    this.damageNumbers.update(delta);
    for (const pool of this.pools.values()) pool.update(delta);
  }

  /**
   * Драйвер достраивает шейдер только при первой настоящей отрисовке, поэтому один
   * раз действительно рисуем каждый меш — в микроскопическом масштабе и без
   * отсечения по камере, иначе невидимый объект просто пропустят.
   */
  private setWarmup(active: boolean): void {
    for (const pool of this.pools.values()) pool.setAllVisible(active);
    this.damageNumbers.setAllVisible(active);
    this.pooledObjects.scale.setScalar(active ? 1e-4 : 1);
    this.pooledObjects.traverse((object: Object3D) => {
      object.frustumCulled = false;
    });
  }
}
