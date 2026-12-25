// A Stats card's pieces, with no DOM: the big number, the change against the period before, and the small drawing.
import { t } from '../i18n';
import {
  bucketValue,
  bucketsOf,
  dayValues,
  isAverage,
  startIn,
  statOf,
  type Gran,
  type Shown,
  type Stat,
} from '../stats';
import { addDays, fmt, isHM, numText, plural } from '../util';
import { firstDay } from '../metrics/defs';
import { dotsOf, type Dot } from './calendar';
import type { Previous } from './range';

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
export function splitMain(s: Shown, text: string): [string, string] {
  const m = !isHM(s.version) && text.match(/^(\S+)\s+(.+)$/);
  return m ? [m[1]!, m[2]!] : [text, ''];
}

/** "+1.5 h" against the period before. The arrow stays neutral: up isn't good for every metric. */
export interface Delta {
  text: string;
  icon: 'trending-up' | 'trending-down' | null;
  /** " vs same days last week" */
  against: string;
}

/** A difference in the card's own words: "1.5 h", "3 days", "0.4". */
function differenceText(s: Shown, d: number): string {
  if (s.summary === 'yes' || s.summary === 'level') return plural(Math.round(d), 'day');
  return s.version.unit ? numText(s.version, d) : fmt(d);
}

/** Null until the period before is one the metric was there for: 12 days against 3 would say nothing. */
export function deltaOf(s: Shown, stat: Stat, prev: Previous | null): Delta | null {
  if (!prev || stat.value === null || (firstDay(s.def) ?? prev.to) > prev.from) return null;
  const p = statOf(s, prev.from, prev.to);
  if (p.value === null) return null;
  // 6,514 is written whole, so its change is too: never "+943.22".
  const whole = Math.abs(stat.value) >= 1000;
  return changeOf(stat.value - p.value, (d) => differenceText(s, whole ? Math.round(d) : d), prev);
}

function changeOf(d: number, words: (d: number) => string, prev: Previous): Delta {
  const same = Math.abs(d) < 0.005;
  const text = same ? t('stats.noChange') : (d > 0 ? '+' : '−') + words(Math.abs(d));
  const icon = same ? null : d > 0 ? 'trending-up' : 'trending-down';
  return { text, icon, against: ' ' + t('stats.vs', { label: prev.label }) };
}

/** A number of days more or fewer, for the Logging card. */
export const daysChange = (d: number, prev: Previous): Delta => changeOf(d, (n) => plural(n, 'day'), prev);

/**
 * The small drawing at the foot of a card: a line for what is averaged, columns for what adds up, and, day by day, the
 * dots of the main chart's calendar for a yes or no and for levels. It is only a shape: the main chart is where a day is
 * read.
 */
export type Spark =
  | { kind: 'line'; values: (number | null)[]; joined: boolean }
  | { kind: 'cols'; values: (number | null)[] }
  | { kind: 'dots'; dots: Dot[] };

export function sparkOf(s: Shown, from: string, to: string, gran: Gran): Spark | null {
  const start = startIn(s.def, from, to); // it starts where the metric does
  if (start === null) return null;
  const dv = dayValues(s, start, to);
  if (!dv.v.some((v) => v !== null)) return null;
  if ((s.summary === 'level' || s.summary === 'yes') && gran === 'day') return { kind: 'dots', dots: dotsOf(s, dv) };
  const values = bucketsOf(start, to, gran).map((b) => bucketValue(s, dv, b, gran).v);
  if (!isAverage(s)) return { kind: 'cols', values };
  // What keeps its last value (a weight) is one line, however far apart it is measured, as in the main chart.
  return { kind: 'line', values, joined: s.version.when_blank === 'last' };
}

/** The Logging card's: a dot for each day fully logged, or how many a week or a month. */
export function loggingSpark(days: readonly (boolean | undefined)[], from: string, gran: Gran): Spark {
  if (gran === 'day') {
    return {
      kind: 'dots',
      dots: days.map((v) => ({ dot: v ? 'full' : v === false ? 'tiny' : 'none', size: v ? 1 : 0, text: '' })),
    };
  }
  let i = 0;
  const buckets = bucketsOf(from, addDays(from, days.length - 1), gran);
  return { kind: 'cols', values: buckets.map((b) => b.days.filter(() => days[i++]).length) };
}
