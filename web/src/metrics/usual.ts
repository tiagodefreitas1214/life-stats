// The numbers a user writes most often, so a usual one is a press away: for an amount on the Log (log/quick.ts) and for a sum
// of a year goal (goals/box.ts). Someone who writes few different ones needs none. No DOM.

/** What was written, and when: any text that sorts by time. */
export interface Written {
  n: number;
  at: string;
}

/** The `count` numbers written most often, from low to high, once `different` ones differ; the latest wins a tie. */
export function mostUsed(written: Iterable<Written>, { count, different }: { count: number; different: number }) {
  const times = new Map<number, { count: number; last: string }>();
  for (const { n, at } of written) {
    const seen = times.get(n);
    if (!seen) times.set(n, { count: 1, last: at });
    else {
      seen.count++;
      if (at > seen.last) seen.last = at;
    }
  }
  if (times.size < different) return [];
  return [...times]
    .sort(([, a], [, b]) => b.count - a.count || (a.last < b.last ? 1 : -1))
    .slice(0, count)
    .map(([n]) => n)
    .sort((a, b) => a - b);
}
