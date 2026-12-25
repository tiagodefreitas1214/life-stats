// What the main chart draws, with no DOM: how its days are grouped, each charted metric's days and the line over them,
// its goal and ideal lines, the months a goal by month is judged by, and the days its measurement changed. The words of
// one day, week or month are in read.ts; the calendar of things done on days in calendar.ts.
import { judgedOver } from '../metrics/goals';
import { firstDay, goalOn } from '../metrics/defs';
import { daysFrom, periodOf } from '../metrics/calendar';
import type { Day } from '../model/types';
import { today } from '../data';
import {
  bucketValue,
  bucketsOf,
  changesIn,
  dayValues,
  goalLineOf,
  goalSummary,
  isAverage,
  rollingAverage,
  startIn,
  type Bucket,
  type BucketValue,
  type Change,
  type DayValues,
  type GoalLine,
  type Gran,
  type Shown,
  type Side,
  type Status,
} from '../stats';
import { addDays, daysInclusive, lastOfMonth, monthOf, weekStartOf, type Counted } from '../util';

/** What one bucket is, as a counted word. */
export const UNIT_WORD: Record<Gran, Counted> = { day: 'day', week: 'week', month: 'month' };

// ------------------------------------------------------------ by day, week or month

/** The days of the longest three months, six months and year: what a grouping is chosen by. */
const THREE_MONTHS = 92;
const SIX_MONTHS = 184;
const YEAR = 366;

/** The grouping a range starts with: its days up to three months, its weeks up to a year, its months beyond. */
export function granOf(from: Day, to: Day): Gran {
  const n = daysInclusive(from, to);
  return n <= THREE_MONTHS ? 'day' : n <= YEAR ? 'week' : 'month';
}

/**
 * The groupings that can say something over a range: weeks or months once it touches two of them, and single days on a
 * `narrow` screen up to six months (a year day by day is for the laptop).
 */
export const granOffered = (gran: Gran, from: Day, to: Day, narrow: boolean): boolean =>
  gran === 'day'
    ? !narrow || daysInclusive(from, to) <= SIX_MONTHS
    : gran === 'week'
      ? weekStartOf(from) !== weekStartOf(to)
      : monthOf(from) !== monthOf(to);

/** The chart's grouping: the one picked while the range allows it, or the one its length starts with. */
export function chartGran(chosen: Gran | null, from: Day, to: Day, narrow = false): Gran {
  if (chosen && granOffered(chosen, from, to, narrow)) return chosen;
  const own = granOf(from, to);
  return granOffered(own, from, to, narrow) ? own : 'week';
}

// ------------------------------------------------------------ one metric over the range

/** The last value of a metric that keeps it, drawn on as dots to where nothing new was measured. */
export interface Kept {
  from: number;
  to: number;
  v: number;
}

/** A month a goal by month judges: where it lies on the chart, its value as the chart counts, and how it did. */
export interface MonthBand {
  month: string;
  /** Places from the left edge, in buckets, whole or not: a week can hold the end of one month and the next. */
  start: number;
  end: number;
  v: number | null;
  status: Status;
  open: boolean;
  side: Side;
}

export interface Series {
  s: Shown;
  gran: Gran;
  buckets: Bucket[];
  dv: DayValues;
  values: BucketValue[];
  /** A week or month that is over and that the metric was there for: only those can be judged, and are on the line. */
  whole: boolean[];
  /** By day: the 7-day average that ends on each day; null where the days themselves are the line. */
  average: (number | null)[] | null;
  /** What the line goes through. */
  line: (number | null)[];
  /** The goal and the ideal at each bucket: only reference lines, never a judgement. */
  goals: (GoalLine | null)[];
  /** False where the line isn't what the goal is judged by (a goal by month or year): then it has one colour. */
  zoned: boolean;
  months: MonthBand[];
  kept: Kept | null;
  changes: (Change & { i: number })[];
}

/** Fewer days than this are drawn as they are, with no average over them (the page's own rule since its first chart). */
const AVERAGE_FROM = 10;

/** The whole weeks or months a range touches, up to today: a week cut by the range's edge is still a week. */
function wholeBuckets(from: Day, to: Day, gran: Gran, first: Day): Bucket[] {
  if (gran === 'day') return bucketsOf(from, to, gran);
  const start = gran === 'week' ? weekStartOf(from) : monthOf(from) + '-01';
  const end = gran === 'week' ? addDays(weekStartOf(to), 6) : lastOfMonth(to);
  const now = today();
  return bucketsOf(start < first ? first : start, end > now ? now : end, gran);
}

/**
 * A metric over [from, to]. `alone` is false beside a second metric: then a yes or no, a total or a level by day is the
 * line of its last 7 days, never single days drawn as a line.
 */
export function seriesOf(s: Shown, from: Day, to: Day, gran: Gran, first: Day, alone = true): Series {
  const buckets = wholeBuckets(from, to, gran, first);
  const start = buckets[0]!.days[0]!;
  const end = buckets.at(-1)!.days.at(-1)!;
  // Six days more before the first, so its average is of 7 days too.
  const early = gran === 'day' ? addDays(start, -6) : start;
  const dv = dayValues(s, early, end);
  const values = buckets.map((b) => bucketValue(s, dv, b, gran));
  const now = today();
  const began = firstDay(s.def) ?? start;
  const whole = buckets.map((b) => {
    if (gran === 'day') return true;
    const { start: a, end: z } = periodOf(b.days[0]!, gran);
    return z < now && (gran === 'month' || a >= began);
  });
  const goals = buckets.map((b) => goalLineOf(s, b, gran));
  const zoned = isZoned(s, end, gran);
  const place = (day: Day) => buckets.findIndex((b) => b.days[0]! <= day && b.days.at(-1)! >= day);
  const changes = changesIn(s, start, end).map((c) => ({ ...c, i: place(c.day) }));
  const months = monthsJudged(s, buckets, gran);
  const rest = { s, gran, buckets, dv, values, whole, goals, kept: null, zoned, months, changes };
  if (gran !== 'day') return { ...rest, average: null, line: values.map((v, i) => (whole[i] ? v.v : null)) };

  const days = values.map((v) => v.v);
  if (!isAverage(s)) {
    if (alone) return { ...rest, average: null, line: days };
    // Days done, or the amount, in the 7 days that end on each day.
    const daily = s.summary === 'total' ? dv.v : dv.yes;
    const rate = rollingAverage(daily).slice(6);
    return { ...rest, average: null, line: rate.map((v) => (v === null ? null : v * 7)) };
  }
  const average = buckets.length >= AVERAGE_FROM ? rollingAverage(dv.v).slice(6) : null;
  const any = !!average?.some((v) => v !== null);
  return {
    ...rest,
    average: any ? average : null,
    line: any ? average! : days,
    kept: any ? null : keptOf(dv, days),
  };
}

/** True when what the line shows is what the goal is judged by, so it can be pale below it and full once it is met. */
function isZoned(s: Shown, day: Day, gran: Gran): boolean {
  const goal = goalOn(s.def, day);
  if (!goal || goal.every_days !== null) return false;
  const over = judgedOver(goal);
  return over === 'day' || over === 'week' || (gran === 'month' && over === 'month');
}

/** The run of kept days the range ends with, from its last measured day. */
function keptOf(dv: DayValues, days: readonly (number | null)[]): Kept | null {
  let last = days.length - 1;
  while (last >= 0 && days[last] === null) last--;
  const v = days[last];
  if (last < 0 || last === days.length - 1 || v === null || v === undefined) return null;
  const after = dv.readings.slice(6 + last + 1);
  return after.length && after.every((r) => r.kind === 'last') ? { from: last, to: days.length - 1, v } : null;
}

/** Where a day begins on the chart, in buckets from its left edge. */
function placeOf(day: Day, buckets: readonly Bucket[], gran: Gran): number {
  const n = daysFrom(gran === 'week' ? weekStartOf(buckets[0]!.days[0]!) : buckets[0]!.days[0]!, day);
  return Math.max(0, Math.min(buckets.length, gran === 'week' ? n / 7 : n));
}

/** The months of a metric whose goal is judged by month, on a chart by day or by week: each with its own result. */
function monthsJudged(s: Shown, buckets: readonly Bucket[], gran: Gran): MonthBand[] {
  if (gran === 'month') return [];
  const [from, to] = [buckets[0]!.days[0]!, buckets.at(-1)!.days.at(-1)!];
  const now = today();
  const goal = goalOn(s.def, to);
  if (!goal || goal.direction === 'none' || goal.every_days !== null || judgedOver(goal) !== 'month') return [];
  return bucketsOf(from, to, 'month').map((b) => {
    const { start, end } = periodOf(b.days[0]!, 'month');
    const last = end < now ? end : now;
    const r = bucketValue(
      s,
      dayValues(s, start, last),
      { key: b.key, days: bucketsOf(start, last, 'month')[0]!.days },
      'month',
    );
    const how = goalSummary(s, start, end);
    return {
      month: b.key,
      start: placeOf(b.days[0]!, buckets, gran),
      end: placeOf(addDays(b.days.at(-1)!, 1), buckets, gran),
      v: r.v,
      status: r.v === null ? 'empty' : (how?.status ?? 'neutral'),
      open: !!how?.open,
      side: how?.side ?? 'below',
    };
  });
}

// ------------------------------------------------------------ the chart

/** The main chart over a range: one metric, or two each on its own scale. */
export interface MainSeries {
  gran: Gran;
  /** Where it starts: the first day of the charted metrics, never before the range. */
  start: Day;
  /** Things done on days, by day and alone: a calendar in place of a line. */
  calendar: boolean;
  list: Series[];
}

/** Null when none of the charted metrics was there yet in the range. */
export function mainSeries(
  from: Day,
  to: Day,
  shown: readonly Shown[],
  chosen: Gran | null,
  narrow = false,
): MainSeries | null {
  const starts = shown.map((s) => startIn(s.def, from, to)).filter((d): d is Day => d !== null);
  if (!starts.length) return null;
  const start = starts.reduce((a, b) => (b < a ? b : a));
  // By its own first day, not the range's: a year with ten days of a new metric starts with those days.
  const gran = chartGran(chosen, chosen ? from : start, to, narrow);
  const alone = shown.length === 1;
  const calendar = alone && gran === 'day' && !isAverage(shown[0]!);
  // Weeks and months are whole, also before the range, from the day either metric began.
  const first = shown.map((s) => firstDay(s.def) ?? start).reduce((a, b) => (b < a ? b : a));
  return { gran, start, calendar, list: shown.map((s) => seriesOf(s, start, to, gran, first, alone)) };
}

/** True when a chart has something to draw: a value in it, whatever the line leaves out. */
export const hasValues = (x: Series): boolean => x.values.some((v) => v.v !== null);
