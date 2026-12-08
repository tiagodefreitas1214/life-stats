// The Stats tab's range, with no DOM: the preset buttons, the days each one covers, the custom range kept between the
// start date and today, the period it is compared with, and the line that sums it up.
import { t } from '../i18n';
import {
  addDays,
  daysInclusive,
  firstOfMonth,
  fromMs,
  lastOfMonth,
  longDate,
  plural,
  weekStartOf,
  type WeekStart,
} from '../util';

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
 * The days a preset covers, up to today. "All time" starts on `firstDay`, the first day anything was logged. This and
 * last week are calendar weeks starting on `weekStart`.
 */
export function presetRange(p: Preset, today: string, firstDay: string, weekStart: WeekStart): [string, string] {
  switch (p) {
    case 'week':
      return [weekStartOf(today, weekStart), today];
    case 'lastweek': {
      const first = addDays(weekStartOf(today, weekStart), -7);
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
      return [firstDay, today];
  }
}

export interface RangeInputs {
  choice: RangeChoice;
  /** The dates picked by hand, used when the choice is 'custom'; '' when not picked. */
  from: string;
  to: string;
  today: string;
  startDate?: string;
  /** The first day anything was logged, for "All time". */
  firstDay: string;
  weekStart: WeekStart;
}

/**
 * The days Stats shows: never after today, never before the start date (days before you started would only read
 * as "missed"). Dates picked in either order work; null while one of them is still empty.
 */
export function shownRange(r: RangeInputs): [string, string] | null {
  let from: string, to: string;
  if (r.choice === 'custom') {
    if (!r.from || !r.to) return null;
    [from, to] = r.from > r.to ? [r.to, r.from] : [r.from, r.to];
  } else {
    [from, to] = presetRange(r.choice, r.today, r.firstDay, r.weekStart);
  }
  if (to > r.today) to = r.today;
  if (r.startDate && from < r.startDate) from = r.startDate;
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

/** The period to compare with, or null for All time or when it would reach back before the start date. */
export function previousRange(choice: RangeChoice, from: string, to: string, startDate?: string): Previous | null {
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
  if (startDate && pf < startDate) return null;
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
