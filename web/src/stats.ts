/* How each metric is summarised: goals, statuses, per-range stats and day / week / month buckets. No DOM. */
import {
  daysInclusive,
  fmt,
  fmt1,
  isSet,
  listDays,
  longDate,
  mean,
  mondayOf,
  monthName,
  monthOf,
  monthShort,
  numText,
  plural,
  shortDate,
} from './util.js';
import { firstLogged, isYes, levelBreakdown, levelName, numOf, valueOf } from './data.js';
import type { Metric, Value, ValueGetter } from './types';

/** How a value compares with its goal: target reached, floor reached, below the floor, no goal, nothing logged. */
export type Status = 'good' | 'ok' | 'low' | 'neutral' | 'empty';
export type Gran = 'day' | 'week' | 'month';

/** A goal in the units of one range or chart: weekly goals already scaled to the days in it. */
export interface ScaledGoal {
  floor: number | null;
  target: number | null;
  lower: boolean;
}

/** A floor or target line on a chart: 'ok' is the floor, 'good' the target. */
export interface Ref {
  v: number;
  cls: 'ok' | 'good';
  lower?: boolean;
  label: string;
}

// Status is never colour alone: gold ★ target, green ✓ floor, red ! below floor.
const STATUS_LABEL: Record<Status, string> = {
  good: '★ Target',
  ok: '✓ Floor',
  low: '! Below floor',
  neutral: 'Logged',
  empty: 'No data',
};
// "Lower is better" goals (screen time): the target is a limit to stay under.
const LIMIT_LABEL: Record<Status, string> = {
  good: '★ Within limit',
  ok: '✓ Near limit',
  low: '! Over limit',
  neutral: 'Logged',
  empty: 'No data',
};
/** The status in words. A goal with a target and no floor (steps) has no floor to be below. */
export const statusWord = (status: Status, goal: ScaledGoal | null): string =>
  goal && goal.lower
    ? LIMIT_LABEL[status]
    : status === 'low' && goal && goal.floor == null && goal.target != null
      ? '! Below target'
      : STATUS_LABEL[status];

// ------------------------------------------------------------ statistics
/** Weekly goals are scaled to the number of days in the range; average goals are not. */
function goalFor(m: Metric, n: number): ScaledGoal | null {
  const g = m.goal;
  if (!g) return null;
  const k = g.per === 'week' ? n / 7 : 1;
  return {
    floor: g.floor != null ? g.floor * k : null,
    target: g.target != null ? g.target * k : null,
    lower: !!g.lowerIsBetter,
  };
}

function statusOf(v: number | null | undefined, goal: ScaledGoal | null): Status {
  if (v === null || v === undefined) return 'empty';
  if (!goal || (goal.floor == null && goal.target == null)) return 'neutral';
  if (goal.lower) {
    // a limit: at or under the target is best, at or under the floor is still fine
    if (goal.target != null && v <= goal.target + 1e-9) return 'good';
    if (goal.floor != null && v <= goal.floor + 1e-9) return goal.target == null ? 'good' : 'ok';
    return 'low';
  }
  if (goal.target != null && v >= goal.target - 1e-9) return 'good';
  if (goal.floor != null && v >= goal.floor - 1e-9) return goal.target == null ? 'good' : 'ok';
  return 'low';
}

function streaks(vals: (Value | undefined)[]): { best: number; current: number } {
  let best = 0,
    run = 0;
  for (const v of vals) {
    if (v === true) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  let current = 0,
    i = vals.length - 1;
  if (i >= 0 && !isSet(vals[i])) i--; // today not logged yet doesn't break the streak
  for (; i >= 0 && vals[i] === true; i--) current++;
  return { best, current };
}

/** Earliest day a metric has a value, counting an unsaved draft through `get`. */
function firstAnswered(m: Metric, from: string, to: string, get: ValueGetter): string | null {
  let first = firstLogged[m.key] || null;
  if (get !== valueOf) {
    for (const d of listDays(from, to))
      if (isSet(get(d, m.key))) {
        if (first === null || d < first) first = d;
        break;
      }
  }
  return first;
}

export interface Stat {
  value: number | null;
  main: string;
  sub: string;
  goal: ScaledGoal | null;
  status: Status;
  /** Days in the range since the metric's first entry. */
  n: number;
  logged: number;
  unitWord: string;
}

/** Summarise one metric over [from, to]. `get(day, key)` supplies values. */
export function computeStat(m: Metric, from: string, to: string, get: ValueGetter): Stat {
  // Every metric counts from its first entry, so days before it existed aren't "missed"
  // and a weekly goal isn't scaled to days when the metric wasn't tracked yet.
  const first = firstAnswered(m, from, to, get);
  const start = first === null || first > to ? null : first > from ? first : from;
  const days = start === null ? [] : listDays(start, to);
  const n = days.length;
  const vals = days.map((d) => get(d, m.key));
  const logged = vals.filter(isSet);
  const u = m.unit ? ' ' + m.unit : '';
  let value: number | null = null,
    main = '—',
    sub = '',
    unitWord = '';

  if (!n) {
    sub = 'Not tracked yet in this range';
    unitWord = m.stat === 'sum' ? m.unit || '' : m.stat === 'count' ? 'day' : m.stat === 'countAtLeast' ? 'night' : '';
  } else if (m.stat === 'sum') {
    const sum = (logged as number[]).reduce((a, b) => a + b, 0);
    value = sum;
    main = fmt(sum) + u;
    const perDay = logged.length ? sum / logged.length : 0; // over saved days, like the charts
    sub = !logged.length
      ? 'Nothing logged'
      : n >= 14
        ? fmt1(perDay * 7) + u + ' per week on average'
        : fmt(perDay) + u + ' per day on average';
    unitWord = m.unit || '';
  } else if (m.stat === 'count') {
    const count = logged.filter((v) => isYes(m, v)).length;
    value = count;
    unitWord = 'day';
    if (m.plainCount) {
      main = plural(count, 'day');
      if (m.type === 'level' && count) sub = levelBreakdown(m, logged);
    } else {
      main = count + ' of ' + plural(n, 'day');
      const s = streaks(vals);
      sub = 'Best streak ' + plural(s.best, 'day') + ' · current ' + s.current;
    }
  } else if (m.stat === 'countAtLeast') {
    const nums = logged as number[];
    value = nums.filter((v) => v >= m.threshold!).length;
    main = value + ' of ' + plural(n, 'night');
    const avg = mean(nums);
    sub = 'with ' + m.threshold + u + ' or more' + (avg !== null ? ' · average ' + fmt(avg) + u : '');
    unitWord = 'night';
  } else if (m.stat === 'avg') {
    const avg = mean(logged as number[]);
    value = avg;
    main = avg === null ? '—' : m.type === 'scale' ? fmt(avg) + ' / ' + m.max : numText(m, avg);
    sub = plural(logged.length, 'day') + (m.type === 'scale' ? ' rated' : ' logged');
    unitWord = m.unit || '';
  }

  const goal = n ? goalFor(m, n) : null;
  const status = logged.length ? statusOf(value, goal) : 'empty';
  return { value, main, sub, goal, status, n, logged: logged.length, unitWord };
}

/** "5 days", "1 day", "8 h" — counted words are pluralised, units like h are not. */
export function withUnit(v: number, word: string): string {
  if (!word) return fmt(v);
  if (word === 'day' || word === 'night') return fmt(v) + ' ' + word + (Math.abs(v - 1) < 1e-9 ? '' : 's');
  return fmt(v) + ' ' + word;
}

export const goalNum = (v: number, word: string): number =>
  word === 'day' || word === 'night' ? Math.round(v) : Math.round(v * 10) / 10;

export function goalText(_m: Metric, goal: ScaledGoal | null, unitWord: string): string {
  if (!goal) return 'No goal set';
  const parts: string[] = [];
  const words = goal.lower ? ['limit ', 'at most '] : ['target ', 'floor '];
  if (goal.target != null) parts.push(words[0] + withUnit(goalNum(goal.target, unitWord), unitWord));
  if (goal.floor != null) parts.push(words[1] + withUnit(goalNum(goal.floor, unitWord), unitWord));
  const s = parts.join(' · ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ------------------------------------------------------------ buckets (day / week / month)
export const granFor = (from: string, to: string): Gran => {
  const n = daysInclusive(from, to);
  return n <= 45 ? 'day' : n <= 200 ? 'week' : 'month';
};
export const isAverage = (m: Metric): boolean => m.stat === 'avg' || m.stat === 'countAtLeast';

/** A day, a calendar week (keyed by its Monday) or a calendar month ('YYYY-MM'), with its days. */
export interface Bucket {
  key: string;
  days: string[];
}

export function bucketsOf(from: string, to: string, gran: Gran): Bucket[] {
  const out: Bucket[] = [],
    index = new Map<string, Bucket>();
  for (const d of listDays(from, to)) {
    const k = gran === 'day' ? d : gran === 'week' ? mondayOf(d) : monthOf(d);
    let b = index.get(k);
    if (!b) {
      b = { key: k, days: [] };
      index.set(k, b);
      out.push(b);
    }
    b.days.push(d);
  }
  return out;
}

export const bucketShort = (b: Bucket, gran: Gran): string => (gran === 'month' ? monthShort(b.key) : shortDate(b.key));
export const bucketLong = (b: Bucket, gran: Gran): string =>
  gran === 'day' ? longDate(b.key) : gran === 'week' ? 'Week of ' + shortDate(b.key) : monthName(b.key);

export interface BucketValue {
  v: number | null;
  lo: number | null;
  hi: number | null;
  logged: number;
  n: number;
}

/**
 * One metric over one bucket. Totals and yes/no habits become a per-week rate (the day's value for
 * single days), counted over the days you logged since the metric existed, so a half-finished month
 * or a forgotten day doesn't drag the rate down. Ratings and sleep become the average, with the
 * lowest and highest day.
 */
export function bucketValue(m: Metric, days: string[], gran: Gran): BucketValue {
  const r: BucketValue = { v: null, lo: null, hi: null, logged: 0, n: days.length };
  if (isAverage(m)) {
    const vals = days.map((d) => numOf(d, m)).filter((v): v is number => v !== undefined);
    r.logged = vals.length;
    if (vals.length) {
      r.v = mean(vals);
      r.lo = Math.min(...vals);
      r.hi = Math.max(...vals);
    }
    return r;
  }
  const has = days.filter((d) => isSet(valueOf(d, m.key)));
  r.logged = has.length;
  if (!has.length) return r;
  // A level counts as one day with any (alcohol: drinking days per week); on a single day it shows the level.
  const one = (d: string) =>
    m.type === 'level' && gran !== 'day' ? (isYes(m, valueOf(d, m.key)) ? 1 : 0) : numOf(d, m) || 0;
  const total = has.reduce((a, d) => a + one(d), 0);
  r.v = gran === 'day' ? total : (total / has.length) * 7;
  return r;
}

/** Floor / target lines in the chart's own units (weekly goals become per-day goals on the Day view). */
export function refsFor(m: Metric, gran: Gran): Ref[] {
  if (m.stat === 'countAtLeast')
    return [{ v: m.threshold!, cls: 'good', label: m.threshold + (m.unit ? ' ' + m.unit : '') }];
  const g = m.goal;
  if (!g || (m.stat === 'count' && gran === 'day')) return [];
  const k = g.per === 'week' && gran === 'day' ? 1 / 7 : 1;
  const lower = !!g.lowerIsBetter,
    u = lower && m.unit ? ' ' + m.unit : '';
  const refs: Ref[] = [];
  if (g.floor != null)
    refs.push({ v: g.floor * k, cls: 'ok', lower, label: (lower ? 'at most ' : 'floor ') + fmt1(g.floor * k) + u });
  if (g.target != null)
    refs.push({ v: g.target * k, cls: 'good', lower, label: (lower ? 'limit ' : 'target ') + fmt1(g.target * k) + u });
  return refs;
}

/** True when the goal lines are limits to stay under (screen time) instead of marks to reach. */
export const isLimit = (refs: Ref[]): boolean => refs.some((r) => r.lower);

/** Status words for a bucket; a metric with only a target (sleep) has no floor to be below. */
export const statusLabel = (st: Status, refs: Ref[]): string =>
  isLimit(refs)
    ? LIMIT_LABEL[st]
    : st === 'low' && !refs.some((r) => r.cls === 'ok') && refs.length
      ? '! Below ' + refs[0]!.label
      : STATUS_LABEL[st];

export function refStatus(v: number | null, refs: Ref[]): Status {
  if (v === null) return 'empty';
  if (!refs.length) return 'neutral';
  const t = refs.find((r) => r.cls === 'good'),
    f = refs.find((r) => r.cls === 'ok');
  return statusOf(v, { target: t ? t.v : null, floor: f ? f.v : null, lower: isLimit(refs) });
}

/** What one unit on the y-axis means. */
export function yLabelFor(m: Metric, gran: Gran): string {
  const per = gran === 'day' ? 'per day' : 'per week';
  if (m.type === 'level') return gran === 'day' ? 'level' : 'days with any, per week';
  if (m.stat === 'sum') return (m.unit || 'times') + ' ' + per;
  if (m.stat === 'count') return m.plainCount ? 'days per week' : 'days done per week';
  if (m.stat === 'countAtLeast')
    return gran === 'day' ? (m.unit || '') + ' slept' : 'average ' + (m.unit || '') + ' per night';
  if (m.type !== 'scale') {
    const unit = m.unit === 'h' ? 'hours' : m.unit || (m.short || m.label).toLowerCase();
    return gran === 'day' ? unit : 'average ' + unit + ' per day';
  }
  return (gran === 'day' ? 'rating' : 'average rating') + ' (' + m.min + '–' + m.max + ')';
}

/** "6.5 h / week", "3.2 days / week", "7.4 h", "3 h 45 min", "7.25". */
export function valueText(m: Metric, v: number, gran: Gran): string {
  const per = gran === 'day' ? '' : ' / week';
  if (m.type === 'level' && gran === 'day') return levelName(m, v);
  if (m.stat === 'sum') return fmt1(v) + ' ' + (m.unit || 'times') + per;
  if (m.stat === 'count') return fmt1(v) + ' days' + per;
  return m.unit ? numText(m, v) : fmt(v);
}

/** Short unit for the months table row headers. */
export function unitShort(m: Metric): string {
  if (m.stat === 'sum') return (m.unit || '×') + ' / wk';
  if (m.stat === 'count') return 'days / wk';
  return 'average' + (m.unit ? ' ' + m.unit : '');
}

/** Trailing 7-day average for each day, over the days that were logged; null with fewer than 4 of them. */
export function rollingAverage(m: Metric, days: string[]): (number | null)[] {
  const vals = days.map((d) => numOf(d, m));
  return vals.map((_, i) => {
    const w = vals.slice(Math.max(0, i - 6), i + 1).filter((v): v is number => v !== undefined);
    return w.length >= 4 ? mean(w) : null;
  });
}
