import { Group } from 'three';
import type { EffectDefinition, EffectInstance, EffectOrigin, VfxTools } from './types';

interface Slot {
  instance: EffectInstance;
  age: number;
  active: boolean;
}

/** Заранее созданные копии одного эффекта. */
export class EffectPool {
  readonly object = new Group();
  private readonly duration: number;
  private readonly slots: Slot[];

  constructor(definition: EffectDefinition, tools: VfxTools) {
    this.duration = definition.duration;
    this.slots = Array.from({ length: definition.poolSize }, () => {
      const instance = definition.create(tools);
      if (instance.object) this.object.add(instance.object);
      return { instance, age: 0, active: false };
    });
    this.setAllVisible(false);
  }

  setAllVisible(visible: boolean): void {
    for (const { instance } of this.slots) if (instance.object) instance.object.visible = visible;
  }

  play(origin: EffectOrigin): void {
    const slot =
      this.slots.find(({ active }) => !active) ??
      this.slots.reduce((oldest, candidate) => (candidate.age > oldest.age ? candidate : oldest));
    slot.age = 0;
    slot.active = true;
    if (slot.instance.object) slot.instance.object.visible = true;
    slot.instance.play(origin);
  }

  update(delta: number): void {
    for (const slot of this.slots) {
      if (!slot.active) continue;
      slot.age += delta;
      if (slot.age < this.duration) {
        slot.instance.update?.(slot.age);
      } else {
        slot.active = false;
        if (slot.instance.object) slot.instance.object.visible = false;
      }
    }
  }
}
