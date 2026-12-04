/**
 * Single-flight guard: while an action is running, further calls are ignored (return undefined).
 * Synchronous check, so two clicks in the same tick cannot both pass (React state alone is async).
 */
export function createGuard() {
  let busy = false;
  return {
    get busy() {
      return busy;
    },
    async run<T>(fn: () => Promise<T>): Promise<T | undefined> {
      if (busy) return undefined;
      busy = true;
      try {
        return await fn();
      } finally {
        busy = false;
      }
    },
  };
}
