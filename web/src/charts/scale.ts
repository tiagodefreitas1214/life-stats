// A chart's numbers on its height: round steps, and the smooth curve that goes through every point.

/** A round step for axis ticks near `raw`: 1, 2 or 5 times a power of ten. */
export function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

export interface Scale {
  lo: number;
  hi: number;
  step: number;
}

/**
 * From where to where an axis goes so everything in `values` fits, in round steps. `zero`: from 0, for what adds up.
 * `min` and `max` are the ends no value can pass: a rating's own, 7 days in a week, an amount's limits. A value logged
 * past them, under other limits, still has its place.
 */
export function scaleOf(
  values: readonly number[],
  o: { zero: boolean; min: number | null; max: number | null },
): Scale {
  const within = (lo: number, hi: number, step: number): Scale => {
    if (o.min !== null) lo = Math.max(lo, Math.min(o.min, ...values));
    if (o.max !== null) hi = Math.min(hi, Math.max(o.max, ...values));
    return hi > lo ? { lo, hi, step } : { lo, hi: lo + step, step };
  };
  if (o.zero && values.every((v) => v >= 0)) {
    const top = Math.max(1e-6, ...values);
    const step = niceStep(top / 4);
    return within(0, Math.ceil((top * 1.04) / step) * step, step);
  }
  const a = Math.min(...values);
  const b = Math.max(...values);
  const step = niceStep(Math.max(b - a, Math.abs(b) * 1e-3, 1e-6) / 4);
  let lo = Math.floor(a / step) * step;
  let hi = Math.ceil(b / step) * step;
  if (a - lo < step * 0.1) lo -= step; // breathing room, so nothing lies on the frame
  if (hi - b < step * 0.1) hi += step;
  return within(o.zero ? Math.min(0, lo) : lo, hi, step);
}

/** The round values of a scale, lowest first. */
export function ticksOf({ lo, hi, step }: Scale): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(k * step + 0); // never "-0"
  return out;
}

export type Point = readonly [x: number, y: number];

const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** A smooth curve through every point: level at each one, so it never goes above or below what it joins. */
export function smooth(points: readonly Point[]): string {
  let d = '';
  points.forEach(([x, y], i) => {
    const before = points[i - 1];
    if (!before) {
      d = `M${n1(x)} ${n1(y)}`;
      return;
    }
    const half = n1((before[0] + x) / 2);
    d += `C${half} ${n1(before[1])} ${half} ${n1(y)} ${n1(x)} ${n1(y)}`;
  });
  return d;
}
