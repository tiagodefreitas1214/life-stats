// Where the scatter and the strip put things, with no DOM: an axis's range and ticks, and the days that share a dot.
import type { Metric } from '../types';
import { niceStep } from './timeSeriesPlan';

/** Axis range and ticks: a rating's full min–max, otherwise rounded around the data. */
export function axisFor(m: Metric, vals: number[]): { lo: number; hi: number; ticks: number[] } {
  const isScale = m.type === 'scale';
  let lo = isScale ? (m.min ?? 0) : Math.min(...vals),
    hi = isScale ? (m.max ?? 10) : Math.max(...vals);
  const step = niceStep(Math.max(hi - lo, 1) / 5);
  if (!isScale) {
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
  }
  const ticks: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) ticks.push(k * step);
  return { lo, hi, ticks };
}

/** Days with the same two values share one dot, drawn bigger. */
export function groupPoints(xs: number[], ys: number[]): { x: number; y: number; n: number }[] {
  const map = new Map<string, { x: number; y: number; n: number }>();
  xs.forEach((x, i) => {
    const y = ys[i]!;
    const k = x + '|' + y;
    const p = map.get(k) || { x, y, n: 0 };
    p.n++;
    map.set(k, p);
  });
  return [...map.values()];
}
