import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three';

export interface AnimationSettings {
  loop: boolean;
  speed: number;
  /** Секунды перехода из предыдущей анимации. */
  fade: number;
}

const DEFAULT_FADE = 0.2;

/** Проигрывает клипы модели по имени и плавно переключает их. */
export class Animator {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private readonly settings: Record<string, AnimationSettings>;
  private current?: AnimationAction;
  private currentKey = '';

  constructor(
    root: Object3D,
    clips: readonly AnimationClip[],
    settings: Record<string, AnimationSettings>,
  ) {
    this.settings = settings;
    this.mixer = new AnimationMixer(root);

    for (const [name, { loop, speed }] of Object.entries(settings)) {
      const clip = clips.find((candidate) => candidate.name === name);
      if (!clip) {
        const available = clips.map((candidate) => candidate.name).join(', ');
        console.error(`В модели нет анимации «${name}». Доступны: ${available}`);
        continue;
      }
      const action = this.mixer.clipAction(clip);
      action.setEffectiveTimeScale(speed);
      action.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
      action.clampWhenFinished = !loop;
      this.actions.set(name, action);
    }
  }

  /** `token` отличает повтор той же анимации (второй удар подряд) от её продолжения. */
  play(name: string, token = 0): void {
    const key = `${name}#${token}`;
    if (key === this.currentKey) return;
    this.currentKey = key;

    const next = this.actions.get(name);
    if (!next) return;
    const fade = this.settings[name]?.fade ?? DEFAULT_FADE;
    if (this.current !== next) this.current?.fadeOut(fade);
    next.reset().fadeIn(fade).play();
    this.current = next;
  }

  update(delta: number): void {
    this.mixer.update(delta);
  }

  /** Останавливает всё; после этого аниматор можно запустить снова. */
  stop(): void {
    this.mixer.stopAllAction();
    this.currentKey = '';
    this.current = undefined;
  }
}
