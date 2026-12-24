/**
 * Долговременная память зоны: то, что должно пережить перезапуск сервера. Симуляция
 * работает с ней как с обычным Map, а записью в базу занимается слой persistence.
 */
export class ZoneMemory {
  private readonly values: Map<string, unknown>;
  private changed = new Set<string>();

  constructor(initial: Record<string, unknown> = {}) {
    this.values = new Map(Object.entries(initial));
  }

  get(key: string): unknown {
    return this.values.get(key);
  }

  set(key: string, value: unknown): void {
    this.values.set(key, value);
    this.changed.add(key);
  }

  /** Изменения с прошлого вызова. Если записать их не удалось, верните через `restore`. */
  takeChanges(): [key: string, value: unknown][] {
    const changes = [...this.changed].map((key): [string, unknown] => [
      key,
      this.values.get(key),
    ]);
    this.changed = new Set();
    return changes;
  }

  restore(changes: readonly [key: string, value: unknown][]): void {
    for (const [key] of changes) this.changed.add(key);
  }
}
