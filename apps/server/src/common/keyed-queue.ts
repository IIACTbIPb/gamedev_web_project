/** Выполняет задачи с одинаковым ключом строго по очереди, с разными — одновременно. */
export class KeyedQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const current = previous.then(task, task);
    this.tails.set(key, current);
    const cleanUp = () => {
      if (this.tails.get(key) === current) this.tails.delete(key);
    };
    current.then(cleanUp, cleanUp);
    return current;
  }
}
