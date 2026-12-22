// Ratings are compared by percentage (ADR 0015): (value − lowest) ÷ (highest − lowest). A 4 is 80% from 0 to 5 and
// 40% from 0 to 10; from 1 to 5 it is 75%, because 1 is the bottom. The stored value never changes: the percentage is
// how a value of one range is read on another, today's or a goal's.
import type { MetricVersionRow } from '../model/types';

type Range = Pick<MetricVersionRow, 'min' | 'max'>;

/** The share of the range `value` reaches, 0 to 1 inside it; null without a range to measure on. */
export function percent(value: number, range: Range): number | null {
  if (range.min === null || range.max === null || range.max <= range.min) return null;
  return (value - range.min) / (range.max - range.min);
}

/** The value a share of the range stands for on `range`: 80% is 8 from 0 to 10. */
export function onRange(share: number, range: Range): number | null {
  if (range.min === null || range.max === null || range.max <= range.min) return null;
  return range.min + share * (range.max - range.min);
}

/** A rating's value read on another range, as averages, charts and goals compare it; null when either has none. */
export function convert(value: number, from: Range, to: Range): number | null {
  if (from.min === to.min && from.max === to.max) return value;
  const share = percent(value, from);
  return share === null ? null : onRange(share, to);
}
