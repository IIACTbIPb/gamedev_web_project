import type { Object3D, Vector3 } from 'three';
import type { LightPool } from './LightPool';
import type { ParticleSystem } from './ParticleSystem';

export interface VfxTools {
  particles: ParticleSystem;
  lights: LightPool;
}

/** Клинок в руке: линия от гарды до острия в координатах мира. */
export interface HeldBlade {
  from: Vector3;
  to: Vector3;
}

/** Откуда играется эффект: ноги персонажа и направление его взгляда. */
export interface EffectOrigin {
  position: Vector3;
  yaw: number;
  /** Заточка оружия в руке: от неё эффект бывает богаче. */
  refine?: number;
  /** Где клинок сейчас; null — его уже не держат. Объект один на все вызовы. */
  blade?: () => HeldBlade | null;
  /** Где герой сейчас: ноги, как у `position`; null — его уже нет. */
  body?: () => Vector3 | null;
}

export interface EffectInstance {
  /** Собственные меши эффекта, если одних частиц мало. */
  object?: Object3D;
  play(origin: EffectOrigin): void;
  /** Кадр анимации; `age` — секунды с запуска. */
  update?(age: number): void;
}

/**
 * Разовый эффект. Экземпляры создаются один раз при загрузке и переиспользуются,
 * поэтому `create` может выделять ресурсы, а `play` — не должен.
 */
export interface EffectDefinition {
  /** Сколько копий могут играть одновременно. */
  poolSize: number;
  /** Секунды до возврата в пул. */
  duration: number;
  create(tools: VfxTools): EffectInstance;
}

/** Непрерывный след, пока на персонаже держится статус. */
export interface TrailDefinition {
  /** Секунды между вызовами emit. */
  interval: number;
  emit(particles: ParticleSystem, position: Vector3, isMoving: boolean): void;
}
