/**
 * For tests about what happens once a question is up: wraps an engine so the
 * Countdown before each question is skipped as soon as it starts, as if the
 * teacher pressed Next straight away. Tests of the Countdown itself use the
 * engine as it is.
 */
export function skippingCountdowns<T extends { counting: boolean; skipCountdown(): unknown }>(engine: T): T {
  return new Proxy(engine, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || prop === 'skipCountdown') return value;
      return (...args: unknown[]) => {
        const result = value.apply(target, args);
        if (target.counting) target.skipCountdown();
        return result;
      };
    },
  });
}
