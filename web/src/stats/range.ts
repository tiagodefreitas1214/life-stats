// The Stats range, with no DOM: a week, a month, 3 or 6 months, a year, all time or two dates; the days each one
// covers, never before the data starts or after today; the arrows, which follow the calendar; its words; and the period
// it is compared with.
import { t } from '../i18n';
import { periodOf } from '../metrics/calendar';
import { judgedOver } from '../metrics/goals';
import type { Day, MetricGoalRow } from '../model/types';
import {
  addDays,
  capital,
  dateSpan,
  daysInclusive,
  firstOfMonth,
  fromMs,
  lastOfMonth,
  monthName,
  monthOf,
  weekStartOf,
} from '../util';

/** The ranges that have a name, shortest first; each one's word is `range.<key>` in the locales. */
export const RANGES = ['week', 'month', '3m', '6m', 'year', 'all'] as const;

export type NamedRange = (typeof RANGES)[number];

/** The days of the longest three months: up to them a chart starts by day, and levels are a circle a day. */
export const THREE_MONTHS = 92;

/** The most days that are drawn as a month is, a day at a time: two picked dates, or all of a log in its first weeks. */
export const LIKE_A_MONTH = 45;

/** A range by name, or two dates picked by hand. */
export type RangeChoice = NamedRange | 'custom';

export const isNamedRange = (s: string | undefined): s is NamedRange => RANGES.some((r) => r === s);

/** Which days Stats is on. */
export interface RangeAt {
  range: RangeChoice;
  /** The first day of a week, months or a year that is over; '' for the one still running, which moves with today. */
  at: Day | '';
  /** The two dates of 'custom'; '' while one is not picked. */
  from: Day | '';
  to: Day | '';
}

/** The days a range covers today. */
export interface RangeShown {
  range: RangeChoice;
  /** Its days, never before the data starts or after today. */
  from: Day;
  to: Day;
  /** The whole week, months or year it is, from its first day to its last. */
  first: Day;
  last: Day;
}

const MONTHS: Partial<Record<RangeChoice, number>> = { month: 1, '3m': 3, '6m': 6 };

/** January to December of one year: Year, and all time while every day of the log is in one. */
export const isYear = ({ range, first, last }: RangeShown): boolean =>
  range === 'year' || (range === 'all' && first.endsWith('-01-01') && last === first.slice(0, 4) + '-12-31');

/** True for two dates picked by hand: their goal is worked out for that many days (ADR 0024). */
export const isPicked = (r: RangeShown): boolean => r.range === 'custom';

/** The last day a range keeps room for: a week or a month still running has its days to come. */
export const lastPlace = (r: RangeShown): Day => (r.range === 'week' || r.range === 'month' ? r.last : r.to);

/** First day of the month k months before the one containing s: "3 months" in October starts on 1 August. */
export function monthsBack(s: string, k: number): string {
  const [y = 0, m = 1] = s.split('-').map(Number);
  return fromMs(Date.UTC(y, m - 1 - k, 1));
}

/** The whole period of a named range: the one that starts on `at`, or the one today is in. */
function wholePeriod(range: NamedRange, at: Day | '', today: Day, start: Day): [Day, Day] {
  const months = MONTHS[range];
  if (months) {
    const first = at ? firstOfMonth(at) : monthsBack(today, months - 1);
    return [first, lastOfMonth(monthsBack(first, 1 - months))];
  }
  if (range === 'all') {
    // A log that is all in one year has that year's frame, once it is past its first weeks.
    const oneYear = start.slice(0, 4) === today.slice(0, 4) && daysInclusive(start, today) > LIKE_A_MONTH;
    return oneYear ? wholePeriod('year', '', today, start) : [start, today];
  }
  const { start: first, end } = periodOf(at || today, range as 'week' | 'year');
  return [first, end];
}

/** The ranges two picked dates can be. Up to a week they are only dates: any range judges those day by day. */
const LONGER_THAN_A_WEEK = ['month', '3m', '6m', 'year', 'all'] as const;

/**
 * The range with a name that two picked dates are, so the same days never have two answers: a whole month, three or six
 * of them or a year; or the very days one of those shows, or all time does. Null for any other two dates.
 */
function namedFor(first: Day, last: Day, today: Day, start: Day): RangeShown | null {
  const [from, to] = [first < start ? start : first, last > today ? today : last];
  if (daysInclusive(from, to) <= 7) return null;
  const named = LONGER_THAN_A_WEEK.map((range) => {
    const months = MONTHS[range];
    // The one that holds the last day: of three months, its third.
    const at = months ? monthsBack(to, months - 1) : range === 'year' ? periodOf(to, range).start : '';
    return shownRange(at ? starting(range, at, today, start) : { range, at, from: '', to: '' }, today, start)!;
  });
  return (
    named.find((r) => r.first === first && r.last === last) ?? named.find((r) => r.from === from && r.to === to) ?? null
  );
}

/**
 * The days Stats shows, or null while a date is still to pick. Two dates in either order work; days before the data
 * starts are left out, because they would only read as "missed". Two dates that are a month, or the days of another
 * range with a name, are that range.
 */
export function shownRange(r: RangeAt, today: Day, start: Day): RangeShown | null {
  let first: Day;
  let last: Day;
  if (r.range === 'custom') {
    if (!r.from || !r.to) return null;
    [first, last] = r.from > r.to ? [r.to, r.from] : [r.from, r.to];
    const named = namedFor(first, last, today, start);
    if (named) return named;
  } else {
    [first, last] = wholePeriod(r.range, r.at, today, start);
    if (first > today) [first, last] = wholePeriod(r.range, '', today, start); // an address from the future
  }
  const to = last > today ? today : last;
  const from = first < start ? start : first;
  return { range: r.range, from: from > to ? to : from, to, first, last };
}

/** The named range that starts on `first`: by its day, or as the one running while today is in it. */
function starting(range: NamedRange, first: Day, today: Day, start: Day): RangeAt {
  const [, last] = wholePeriod(range, first, today, start);
  return { range, at: last >= today ? '' : first, from: '', to: '' };
}

/**
 * Where an arrow goes: to the whole week, months or year before or after, from one still running too; two picked dates
 * move by their own length. Null where there is nothing to see: all time, before the data starts, and after today.
 */
export function stepRange(r: RangeShown, by: -1 | 1, today: Day, start: Day): RangeAt | null {
  if (r.range === 'all') return null;
  if (by < 0 ? r.first <= start : r.last >= today) return null;
  if (r.range !== 'custom') {
    const months = MONTHS[r.range];
    const next = addDays(r.last, 1);
    const before = months
      ? monthsBack(r.first, months)
      : periodOf(addDays(r.first, -1), r.range as 'week' | 'year').start;
    return starting(r.range, by < 0 ? before : next, today, start);
  }
  // The same number of days, up to where there are days to show.
  const n = daysInclusive(r.from, r.to);
  let from = addDays(r.from, by * n);
  if (addDays(from, n - 1) > today) from = addDays(today, 1 - n);
  if (from < start) from = start;
  return { range: 'custom', at: '', from, to: addDays(from, n - 1) };
}

/**
 * The days Stats opens on from a metric's ring on the Log: the ones its goal is read in, around the open day. Its week
 * for a goal by day or by week; its month for a goal by month, every N days, "none at all" or no goal; its year for a
 * goal by year.
 */
export function rangeAround(goal: MetricGoalRow | null, day: Day, today: Day): RangeAt {
  const unit = !goal || goal.direction === 'none' || goal.every_days !== null ? 'month' : judgedOver(goal);
  const range = unit === 'day' ? 'week' : unit;
  return starting(range, periodOf(day, range).start, today, day);
}

/** "12 months", a range until session 3a, in an old address: the year its last month is in. */
export function yearOfTwelve(at: Day | '', today: Day): RangeAt {
  const last = at ? monthsBack(at, -11) : today;
  return starting('year', periodOf(last, 'year').start, today, last);
}

/** A whole month, by any of its days. */
export const monthRange = (day: Day, today: Day): RangeAt => starting('month', firstOfMonth(day), today, day);

/** Its days in a few words: "This week", "December 2026", "Oct – Dec 2026", "2026", "1 Mar – 24 Dec 2026". */
export function rangeLabel(r: RangeShown, today: Day): string {
  if (r.range === 'week') {
    if (r.last >= today) return t('range.thisWeek');
    if (r.last === addDays(weekStartOf(today), -1)) return t('range.lastWeek');
    return dateSpan(r.first, r.last);
  }
  if (r.range === 'month') return capital(monthName(monthOf(r.first)));
  if (r.range === 'year') return r.first.slice(0, 4);
  if (r.range === 'all' || r.range === 'custom') return dateSpan(r.from, r.to);
  return capital(dateSpan(r.first, r.last, { month: 'short', year: 'numeric' }));
}

export interface Previous {
  from: Day;
  to: Day;
  /** "same days last week", "previous 30 days": what a card's change is measured against. */
  label: string;
}

/**
 * The period to compare with: the one the arrow goes back to, up to as many days while this one is still running; for
 * two picked dates, as many days just before. Null for all time, or when it would reach back before the data starts.
 */
export function previousRange(r: RangeShown, today: Day, start: Day | null = null): Previous | null {
  if (r.range === 'all') return null;
  const n = daysInclusive(r.first, r.to);
  let from: Day;
  let to: Day;
  let label: string;
  if (r.range === 'custom') {
    const days = daysInclusive(r.from, r.to);
    [from, to] = [addDays(r.from, -days), addDays(r.from, -1)];
    label = t('previous.days', { count: days });
  } else {
    const months = MONTHS[r.range];
    to = addDays(r.first, -1);
    from = months ? monthsBack(r.first, months) : periodOf(to, r.range as 'week' | 'year').start;
    const running = r.last >= today;
    if (running && addDays(from, n - 1) < to) to = addDays(from, n - 1);
    const by = months && months > 1 ? 'months' : r.range;
    label = t((running ? 'previous.same.' : 'previous.whole.') + by, { count: months ?? 1 });
  }
  if (start !== null && from < start) return null;
  return { from, to, label };
}
