type Listener<T> = (event: T) => void;

/** Типизированная шина: системы узнают о событиях друг друга, не зная друг о друге. */
export class EventBus<Events extends object> {
  private readonly listeners = new Map<keyof Events, Listener<never>[]>();

  on<K extends keyof Events>(type: K, listener: Listener<Events[K]>): void {
    const existing = this.listeners.get(type) ?? [];
    this.listeners.set(type, [...existing, listener]);
  }

  emit<K extends keyof Events>(type: K, event: Events[K]): void {
    const listeners = (this.listeners.get(type) ?? []) as Listener<Events[K]>[];
    for (const listener of listeners) listener(event);
  }
}
