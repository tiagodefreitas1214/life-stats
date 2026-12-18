// What the Records tests share: a series built by hand from a list of values, one per day from a Monday.
import { addDays } from '../util';

export const START = '2026-11-02'; // a Monday
/** A series from START: one item per day; `undefined` = nothing logged that day. */
export const ser = (values: (number | boolean | undefined)[], start = START) =>
  values.map((v, i) => ({ day: addDays(start, i), v }));
/** The day `i` days after START. */
export const day = (i: number) => addDays(START, i);

/** The value a calculation returned, or a clear failure when it found nothing (narrows the type, no cast). */
export function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a result, got ' + String(value));
  return value;
}
