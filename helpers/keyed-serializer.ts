/**
 * Runs tasks of one key one after the other, in the order they were asked for.
 *
 * For writes that read a whole object, lay one change over it and write it back: two of them side by side
 * would each write the other's change away. A failed task does not hold up the next one.
 */
export function createPhiKeyedSerializer() {
  const tails = new Map<string, Promise<unknown>>();
  return function run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (tails.get(key) ?? Promise.resolve()).then(task, task);
    const tail = result.catch(() => undefined).finally(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    tails.set(key, tail);
    return result;
  };
}
