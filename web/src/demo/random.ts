// The demo's random numbers: a small seeded generator (mulberry32), so the same seed always gives the same days and
// no library is needed. Not for anything secret: ids come from crypto.randomUUID (model/ids.ts).

export interface Random {
  /** A number from 0 up to (not including) 1. */
  next(): number;
  /** A number from a normal distribution around `mean`. */
  gauss(mean: number, sd: number): number;
  /** One item of a list. */
  pick<T>(items: readonly T[]): T;
}

export function seeded(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    gauss(mean, sd) {
      // Box–Muller; 1 - next() is never 0, so the log is finite.
      const u = 1 - next();
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    pick(items) {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) throw new Error('pick() needs at least one item');
      return item;
    },
  };
}
