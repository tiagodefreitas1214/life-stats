// What the main chart draws, with no DOM: how its days are grouped, each charted metric's days and the line over them,
// its goal and ideal lines, the months a goal by month is judged by, and the days its measurement changed. The words of
// one day, week or month are in read.ts; the calendar of things done on days in calendar.ts; what adds up, in capsules,
// in amounts.ts.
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
import { amountGran, amountsOf, grouped, placesIn, type AmountGran, type Amounts } from './amounts';
import type { CardRoom } from './cards';
import { isYear, lastPlace, LIKE_A_MONTH, THREE_MONTHS, type RangeShown } from './range';

/** What one bucket is, as a counted word. */
export const UNIT_WORD: Record<Gran, Counted> = { day: 'day', week: 'week', month: 'month' };

// ------------------------------------------------------------ by day, week or month

/** The days of the longest six months and year: with THREE_MONTHS, what a grouping is chosen by. */
const SIX_MONTHS = 184;
const YEAR = 366;

/** The grouping a range starts with: its days up to three months, its weeks up to a year, its months beyond. */
export function granOf(from: Day, to: Day): Gran {
  const n = daysInclusive(from, to);
  return n <= THREE_MONTHS ? 'day' : n <= YEAR ? 'week' : 'month';
}

/** How many capsules the chart has room for, each 3 px or more, in the narrowest window of each width. */
const MOST: Record<CardRoom, number> = { phone: 62, middle: 125, wide: 186 };

/** What adds up, alone in the chart, is drawn as capsules: an amount always, the days of a yes or no by week or month. */
export const inCapsules = (s: Shown, gran: AmountGran): boolean =>
  s.summary === 'total' || (!isAverage(s) && gran !== 'day');

/** What the chart is about: its days, the metric when it is alone, and how wide the window is. */
export interface ChartOf {
  range: RangeShown;
  alone: Shown | null;
  room: CardRoom;
}

/**
 * The groupings that can say something over a range: weeks or months once it touches two of them, and single days on a
 * phone up to six months (a year day by day is for the laptop), or a year in the small calendars of a yes or no and of
 * levels, which fit three a row. Capsules only while each has its 3 px.
 */
export function granOffered(gran: Gran, { range, alone, room }: ChartOf): boolean {
  if (alone && inCapsules(alone, gran)) {
    const n = placesIn(range, gran);
    return n <= MOST[room] && (n > 1 || gran === 'day');
  }
  const { from, to } = range;
  if (gran === 'day')
    return room !== 'phone' || daysInclusive(from, to) <= (alone && !isAverage(alone) ? YEAR : SIX_MONTHS);
  return gran === 'week' ? weekStartOf(from) !== weekStartOf(to) : monthOf(from) !== monthOf(to);
}

/**
 * The chart's grouping: the one picked while the range allows it, or the one the range starts with. That one is a
 * table's for an amount (amounts.ts). Things done on days have twelve small calendars for a year, and an average a line a
 * week, once there is more of it than a month's days. For the rest it comes from the length from the metric's first
 * day, `start`.
 */
export function chartGran(chosen: Gran | null, chart: ChartOf, start = chart.range.from): AmountGran {
  if (chosen && granOffered(chosen, chart)) return chosen;
  const { range, alone, room } = chart;
  if (alone?.summary === 'total') return grouped(range, amountGran(range), MOST[room]);
  const inYear = alone && isYear(range);
  if (inYear && !isAverage(alone)) return 'day';
  const own = inYear && isFramed(range, start) ? 'week' : granOf(start, range.to);
  if (alone && inCapsules(alone, own)) return grouped(range, own, MOST[room]);
  return granOffered(own, chart) ? own : 'week';
}

/**
 * Whether a line has the whole year around it, January to December, as the cards have. Its first weeks fill the chart
 * instead, a day at a time: in a year they would be a few pixels at one side.
 */
const isFramed = (range: RangeShown, start: Day): boolean =>
  isYear(range) && daysInclusive(start, range.to) > LIKE_A_MONTH;

/**
 * The range as the capsules of a metric that started inside it have it: a week, a month and a year keep their whole
 * frame, as a calendar does, and so do two dates the user picked, and all of a log that is in one year. Any other starts
 * with the metric.
 */
const fromItsStart = (range: RangeShown, start: Day): RangeShown =>
  isYear(range) || ['week', 'month', 'custom'].includes(range.range) || start <= range.first
    ? range
    : { ...range, first: start, from: start };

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
  buckets: readonly Bucket[];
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
function wholeBuckets(from: Day, to: Day, gran: Gran, first: Day): readonly Bucket[] {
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

/** The places across a line: how many come before its first one, how many there are, and where a year's months are. */
export interface Across {
  lead: number;
  slots: number;
  /** Where each month begins and ends, in places from the first one; null when each place says its own name. */
  months: { month: string; start: number; end: number }[] | null;
}

/** A line fills the chart from its first place to its last; in a year each month has its own part of it. */
export function acrossOf({ gran, list, start }: LineSeries, range: RangeShown): Across {
  const { buckets } = list[0]!;
  const first = buckets[0]!.days[0]!;
  if (!isFramed(range, start)) {
    const slots = gran === 'day' ? Math.max(buckets.length, daysInclusive(first, lastPlace(range))) : buckets.length;
    return { lead: 0, slots, months: null };
  }
  const weekly = gran === 'week';
  // Where a day begins, in places from the start of the year.
  const yearOf = (day: Day) => Number(day.slice(0, 4));
  const place = (day: Day) =>
    gran === 'month'
      ? (yearOf(day) - yearOf(range.first)) * 12 + Number(day.slice(5, 7)) - 1
      : daysFrom(weekly ? weekStartOf(range.first) : range.first, day) / (weekly ? 7 : 1);
  const lead = place(weekly ? weekStartOf(first) : first);
  const months = bucketsOf(range.first, range.last, 'month').map(({ key, days }) => ({
    month: key,
    start: place(days[0]!) - lead,
    end: place(addDays(days.at(-1)!, 1)) - lead,
  }));
  return { lead, slots: place(weekly ? addDays(weekStartOf(range.last), 7) : addDays(range.last, 1)), months };
}

/** The main chart over a range: one metric, or two each on its own scale. */
interface Main {
  /** Where it starts: the first day of the charted metrics, never before the range. */
  start: Day;
  shown: readonly Shown[];
  /** The groupings its range has room for. */
  offered: readonly Gran[];
}

/** A line, or two; or things done on days, by day and alone: a calendar in place of a line. */
export interface LineSeries extends Main {
  kind: 'line' | 'calendar';
  gran: Gran;
  list: Series[];
}

/** What adds up, in capsules; null with nothing logged that does. */
export interface AmountSeries extends Main {
  kind: 'amounts';
  gran: AmountGran;
  amounts: Amounts | null;
  /** The days they are read against. */
  range: RangeShown;
}

export type MainSeries = LineSeries | AmountSeries;

/** Null when none of the charted metrics was there yet in the range. */
export function mainSeries(
  range: RangeShown,
  shown: readonly Shown[],
  chosen: Gran | null,
  room: CardRoom = 'wide',
): MainSeries | null {
  const { from, to } = range;
  const starts = shown.map((s) => startIn(s.def, from, to)).filter((d): d is Day => d !== null);
  if (!starts.length) return null;
  const start = starts.reduce((a, b) => (b < a ? b : a));
  const alone = shown.length === 1 ? shown[0]! : null;
  const chart: ChartOf = { range: alone && !isAverage(alone) ? fromItsStart(range, start) : range, alone, room };
  const offered = GRANS.filter((g) => granOffered(g, chart));
  // By its own first day, not the range's: a year with ten days of a new metric starts with those days.
  const gran = chartGran(chosen, chart, start);
  if (alone && (gran === 'year' || inCapsules(alone, gran))) {
    const amounts = amountsOf(alone, chart.range, gran);
    return { kind: 'amounts', gran, start, shown, offered, amounts, range: chart.range };
  }
  const by = gran as Gran;
  // Weeks and months are whole, also before the range, from the day either metric began.
  const first = shown.map((s) => firstDay(s.def) ?? start).reduce((a, b) => (b < a ? b : a));
  const kind = alone && by === 'day' && !isAverage(alone) ? 'calendar' : 'line';
  const list = shown.map((s) => seriesOf(s, start, to, by, first, alone !== null));
  return { kind, gran: by, start, shown, offered, list };
}

const GRANS: readonly Gran[] = ['day', 'week', 'month'];

/** True when a chart has something to draw: a value in it, whatever the line leaves out. */
export const hasValues = (main: MainSeries): boolean =>
  main.kind === 'amounts' ? main.amounts !== null : main.list.some((x) => x.values.some((v) => v.v !== null));
