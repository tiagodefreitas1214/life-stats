// The Stats tab's range, with no DOM: the preset buttons, the days each one covers, the custom range kept between
// where the data starts and today, the period it is compared with, and the line that sums it up.
import { t } from '../i18n';
import { periodOf } from '../metrics/calendar';
import { judgedOver } from '../metrics/goals';
import type { Day, MetricGoalRow } from '../model/types';
import { addDays, daysInclusive, firstOfMonth, fromMs, lastOfMonth, longDate, plural, weekStartOf } from '../util';

/** The preset buttons, in order; each one's name is `presets.<key>` in the locales. */
export const PRESETS = ['week', 'lastweek', 'month', 'lastmonth', '3m', '6m', '12m', 'year', 'all'] as const;

export type Preset = (typeof PRESETS)[number];

/** "This week", "Esta semana". */
export const presetName = (p: Preset): string => t('presets.' + p);
/** A preset, or dates picked by hand. */
export type RangeChoice = Preset | 'custom';

export const isPreset = (s: string | undefined): s is Preset => PRESETS.some((p) => p === s);

/** First day of the month k months before the one containing s: "3 months" in October starts on 1 August. */
export function monthsBack(s: string, k: number): string {
  const [y = 0, m = 1] = s.split('-').map(Number);
  return fromMs(Date.UTC(y, m - 1 - k, 1));
}

/**
 * The days Stats opens on from a metric's ring on the Log: the ones its goal is read in, around the open day. Its week
 * for a goal by day or by week; its month for a goal by month, every N days, "none at all" or no goal; its year for a
 * goal by year. The one still running is its preset.
 */
export function rangeAround(
  goal: MetricGoalRow | null,
  day: Day,
  today: Day,
): { range: RangeChoice; from: string; to: string } {
  const unit = !goal || goal.direction === 'none' || goal.every_days !== null ? 'month' : judgedOver(goal);
  const period = unit === 'day' ? 'week' : unit;
  const { start, end } = periodOf(day, period);
  return today >= start && today <= end
    ? { range: period, from: '', to: '' }
    : { range: 'custom', from: start, to: end };
}

/**
 * The days a preset covers, up to today. "All time" starts on `start`, where the data starts. This and last week are
 * calendar weeks, from Monday.
 */
export function presetRange(p: Preset, today: string, start: string): [string, string] {
  switch (p) {
    case 'week':
      return [weekStartOf(today), today];
    case 'lastweek': {
      const first = addDays(weekStartOf(today), -7);
      return [first, addDays(first, 6)];
    }
    case 'month':
      return [firstOfMonth(today), today];
    case 'lastmonth': {
      const end = addDays(firstOfMonth(today), -1);
      return [firstOfMonth(end), end];
    }
    case '3m':
      return [monthsBack(today, 2), today];
    case '6m':
      return [monthsBack(today, 5), today];
    case '12m':
      return [monthsBack(today, 11), today];
    case 'year':
      return [today.slice(0, 4) + '-01-01', today];
    case 'all':
      return [start, today];
  }
}

export interface RangeInputs {
  choice: RangeChoice;
  /** The dates picked by hand, used when the choice is 'custom'; '' when not picked. */
  from: string;
  to: string;
  today: string;
  /** Where the data starts (derived: the earliest first day or logged day), for "All time" and as the earliest. */
  start: string;
}

/**
 * The days Stats shows: never after today, never before the data starts (days before you started would only read
 * as "missed"). Dates picked in either order work; null while one of them is still empty.
 */
export function shownRange(r: RangeInputs): [string, string] | null {
  let from: string, to: string;
  if (r.choice === 'custom') {
    if (!r.from || !r.to) return null;
    [from, to] = r.from > r.to ? [r.to, r.from] : [r.from, r.to];
  } else {
    [from, to] = presetRange(r.choice, r.today, r.start);
  }
  if (to > r.today) to = r.today;
  if (from < r.start) from = r.start;
  if (from > to) from = to;
  return [from, to];
}

// The presets compared with a calendar period of their own; the rest with the days just before.
const NAMED_PREVIOUS: RangeChoice[] = ['week', 'lastweek', 'month', 'lastmonth', 'year'];

export interface Previous {
  from: string;
  to: string;
  /** "same days last week", "previous 30 days": what a card's change is measured against. */
  label: string;
}

/** The period to compare with, or null for All time or when it would reach back before the data starts. */
export function previousRange(
  choice: RangeChoice,
  from: string,
  to: string,
  start: string | null = null,
): Previous | null {
  const n = daysInclusive(from, to);
  let pf: string, pt: string;
  switch (choice) {
    case 'all':
      return null;
    case 'week':
    case 'lastweek':
      pf = addDays(from, -7);
      pt = addDays(to, -7);
      break;
    case 'month':
      pf = firstOfMonth(addDays(from, -1));
      pt = addDays(pf, n - 1);
      if (pt > lastOfMonth(pf)) pt = lastOfMonth(pf);
      break;
    case 'lastmonth':
      pt = addDays(from, -1);
      pf = firstOfMonth(pt);
      break;
    case 'year':
      pf = Number(from.slice(0, 4)) - 1 + from.slice(4);
      pt = addDays(pf, n - 1);
      break;
    default:
      pt = addDays(from, -1);
      pf = addDays(from, -n);
  }
  if (start !== null && pf < start) return null;
  const label = NAMED_PREVIOUS.includes(choice) ? t('previous.' + choice) : t('previous.days', { count: n });
  return { from: pf, to: pt, label };
}

/** The line under the range buttons. */
export function rangeSummary(from: string, to: string, loggedDays: number): string {
  return t('stats.summary', {
    from: longDate(from),
    to: longDate(to),
    days: plural(daysInclusive(from, to), 'day'),
    logged: loggedDays,
  });
}
