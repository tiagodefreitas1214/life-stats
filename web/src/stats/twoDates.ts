// Two dates for Stats, as they are picked (design/stats.md, "Two dates in Stats"), with no DOM: what a press on a day,
// a date typed and an event of the Timeline give. The first gives "From" and the second "To"; a "To" is never before
// its "From", and the two are never swapped: what no longer fits is emptied. Stats changes only once both are there and
// the user asks for it.
import type { Day } from '../model/types';
import { isDay, readDate, type ReadOptions } from '../parts/readDate';
import { daysInclusive } from '../util';

export interface TwoDates {
  /** Each is a day, '' while there is none, or what was typed in its box and couldn't be read. */
  from: string;
  to: string;
  /** Which one the next press gives. */
  next: 'from' | 'to';
}

export interface Span {
  from: Day;
  to: Day;
}

/** What Stats is on, to begin with: the first press takes it away. */
export const startWith = ({ from, to }: Span): TwoDates => ({ from, to, next: 'from' });

/** True when `day` can be the "To" that is waited for. */
const endsAt = (at: TwoDates, day: Day): boolean => at.next === 'to' && isDay(at.from) && day >= at.from;

/** A day pressed on the calendar. With only a "To" typed, a day up to it is its "From". */
export function pressed(at: TwoDates, day: Day): TwoDates {
  if (endsAt(at, day)) return { ...at, to: day, next: 'from' };
  const keeps = !isDay(at.from) && isDay(at.to) && day <= at.to;
  return { from: day, to: keeps ? at.to : '', next: 'to' };
}

/** An event pressed: as its day, but for a "From" the "To" is today until another one is given. */
export function pressedEvent(at: TwoDates, day: Day, today: Day): TwoDates {
  return endsAt(at, day) ? { ...at, to: day, next: 'from' } : { from: day, to: today, next: 'to' };
}

/**
 * What the box of "From" or "To" holds once it is left. A "From" after the "To" empties it; a "To" that wasn't one yet
 * is read again, because the new "From" may make it one.
 */
export function typed(at: TwoDates, side: 'from' | 'to', value: string, options: ReadOptions): TwoDates {
  if (side === 'to') return waitingFor({ ...at, to: value }, isDay(value) ? 'from' : 'to');
  if (!isDay(value)) return { ...at, from: value, next: 'from' };
  const to = !at.to || isDay(at.to) ? at.to : (readDate(at.to, { ...options, min: value }).day ?? at.to);
  return { from: value, to: isDay(to) && to < value ? '' : to, next: 'to' };
}

/** A box pressed or reached: the next day pressed is for it. "To" waits for a "From". */
export const waitingFor = (at: TwoDates, side: 'from' | 'to'): TwoDates => ({
  ...at,
  next: side === 'to' && isDay(at.from) ? 'to' : 'from',
});

/** The days picked, once both dates are there. */
export const spanOf = ({ from, to }: TwoDates): Span | null =>
  isDay(from) && isDay(to) && from <= to ? { from, to } : null;

/** How many days they are; 0 while one is missing. */
export function daysPicked(at: TwoDates): number {
  const span = spanOf(at);
  return span ? daysInclusive(span.from, span.to) : 0;
}

/** The soft band: the days picked or, while "To" is waited for, up to the day pointed at. */
export function bandOf(at: TwoDates, pointed: Day | null): Span | null {
  if (pointed && endsAt(at, pointed)) return { from: at.from, to: pointed };
  return spanOf(at);
}
