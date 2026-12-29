// What an amount adds up to over a range, and the days of a yes or no by week or month, with no DOM
// (docs/specs/design/charts.md, "Amounts that add up"): a capsule for each day, week or month, and for a month or a
// year "So far", the total growing. Each has the goal's line only where its scale is the goal's own, and the line never
// says something else than the app: what is asked comes from metrics/total.ts, and where the two differ there is no
// line.
import { readingOn, today } from '../data';
import { firstDay, goalOn, pausedOn, sameMeasurement, versionOn } from '../metrics/defs';
import { goalKind, goalValue, isDue, judgedOver } from '../metrics/goals';
import { isLimit } from '../metrics/ring';
import type { Day, MetricGoalRow } from '../model/types';
import {
  askedOf,
  dayValues,
  goalSummary,
  granFor,
  type DayValues,
  type GoalLine,
  type Gran,
  type Shown,
  type Status,
  type WholeRange,
} from '../stats';
import { addDays, daysInclusive, firstOfMonth, lastOfMonth, weekStartOf, WEEKDAYS } from '../util';
import { levelParts, type LevelParts } from './columns';
import { isPicked, isYear, LIKE_A_MONTH, type RangeShown } from './range';
import { TONE, toneOf } from './tones';

/** What a capsule can be: a year too, where there is no room for its months. */
export type AmountGran = Gran | 'year';

export interface Capsule {
  /** Its day, or its whole week, month or year, days outside the range and to come too. */
  first: Day;
  last: Day;
  /** What it adds up to, or a day's average (`each`); null with nothing that counts. */
  value: number | null;
  /** Its days that count. */
  counted: number;
  line: GoalLine | null;
  /** At its goal or beyond it, or over its limit: the strong part of the colour. */
  past: boolean;
  /** 0 to 1, from pale to strong (tones.ts). */
  tone: number;
}

export interface SoFar {
  gran: Gran;
  /** The total at the end of each day or month; null for one that isn't here yet. */
  points: { first: Day; last: Day; total: number | null }[];
  line: GoalLine | null;
  /** The first point at the line or past it. */
  crossed: number | null;
}

/** What is said of a goal the total is growing towards: when it was met, when its limit was passed, or what is left. */
export type Turn =
  { kind: 'met' | 'passed'; first: Day; last: Day } | { kind: 'left'; limit: boolean; value: number; days: number };

export interface Amounts {
  gran: AmountGran;
  /** What a capsule is: what its days add up to, or, by week with a goal for each day, their average. */
  each: 'sum' | 'average';
  capsules: Capsule[];
  soFar: SoFar | null;
  /** For a month, a year and a week whose goal is by week; null for the others. */
  turn: Turn | null;
  /** Levels: what each column is made of, in days, part by part; its capsule's value is all of them. */
  parts: (LevelParts & { days: number[][] }) | null;
}

const EPSILON = 1e-9;

/** Two picked dates have "So far" when they are about as long as a month: from these days, over a week, to LIKE_A_MONTH. */
const OVER_A_WEEK = 8;

/**
 * How an amount starts over a range (design/charts.md's table): by day for a week or a month, by week for 3 and 6
 * months, by month for a year and all time. Two dates follow their length, and so does a log in its first weeks.
 */
export function amountGran({ range, from, to }: RangeShown): Gran {
  if (range === 'week' || range === 'month') return 'day';
  if (range === '3m' || range === '6m') return 'week';
  if (range === 'custom') return granFor(from, to);
  return range === 'all' && daysInclusive(from, to) <= LIKE_A_MONTH ? 'day' : 'month';
}

/** The whole day, week, month or year that `day` is in. */
function placeOf(day: Day, gran: AmountGran): { first: Day; last: Day } {
  if (gran === 'day') return { first: day, last: day };
  if (gran === 'week') return { first: weekStartOf(day), last: addDays(weekStartOf(day), 6) };
  if (gran === 'month') return { first: firstOfMonth(day), last: lastOfMonth(day) };
  return { first: day.slice(0, 4) + '-01-01', last: day.slice(0, 4) + '-12-31' };
}

/** The days, weeks, months or years a range touches, each whole. */
function placesOf(first: Day, last: Day, gran: AmountGran): { first: Day; last: Day }[] {
  const out: { first: Day; last: Day }[] = [];
  for (let at = placeOf(first, gran); at.first <= last; at = placeOf(addDays(at.last, 1), gran)) out.push(at);
  return out;
}

const GRANS: readonly AmountGran[] = ['day', 'week', 'month', 'year'];

/** How many capsules a range has by day, week, month or year. */
export const placesIn = (range: RangeShown, gran: AmountGran): number => placesOf(range.first, range.last, gran).length;

/** The first grouping from `gran` on with no more than `most` capsules in the range: one is never too thin to see. */
export function grouped(range: RangeShown, gran: AmountGran, most: number): AmountGran {
  const from = GRANS.indexOf(gran);
  return GRANS.slice(from).find((g) => placesIn(range, g) <= most) ?? 'year';
}

/** What each day adds: its amount, 1 for a day done, or 1 for a day that is in a column of levels. */
function adds(s: Shown, dv: DayValues, parts: LevelParts | null): readonly (number | null)[] {
  if (parts) return dv.v.map((v, i) => (v === null ? null : parts.partOf[i] === null ? 0 : 1));
  return s.summary === 'total' ? dv.v : dv.yes;
}

const reaches = ({ goal, lower }: GoalLine, v: number) => (lower ? v <= goal + EPSILON : v >= goal - EPSILON);

/** True where a value is at its goal or beyond it, or over its limit. "Stay between" starts at the lower of its two. */
const isPast = (line: GoalLine, v: number): boolean => (line.lower ? !reaches(line, v) : reaches(line, v));

const isSaid = (status: Status, lower: boolean): boolean =>
  lower ? status === 'low' || status === 'far' || status === 'missed' : status === 'good' || status === 'ok';

/**
 * The line of a whole range on what it adds up to, or null where it would say something else than the app does: over,
 * it ends at or past its goal exactly when the app says met, and past its limit exactly when it says over. While it
 * runs, the line is what the whole of it asks, so only what is past it already can disagree.
 */
function lineOver(s: Shown, whole: WholeRange, total: number): GoalLine | null {
  // A column of levels has the days of all of them, and its goal is about some.
  if (s.summary === 'level') return null;
  const asked = askedOf(s, whole);
  if (!asked) return null;
  const summary = goalSummary(s, whole.from, whole.to, whole.picked);
  if (!summary) return null;
  const line: GoalLine = { goal: asked.asked, high: null, ideal: null, lower: isLimit(summary.goal) };
  const over = whole.last < today();
  const [past, said] = [isPast(line, total), isSaid(summary.status, line.lower)];
  if (over ? past !== said : past && !said) return null;
  // The ideal has its own line, by the same rule.
  if (asked.ideal !== null) {
    const ideal = reaches({ ...line, goal: asked.ideal }, total);
    if (over ? ideal === (summary.status === 'good') : !ideal || line.lower || summary.status === 'good')
      line.ideal = asked.ideal;
  }
  return line;
}

/** A goal that asks for each day by itself: "2 L or more a day", "at most 2 a day", "70 to 75 a day". */
const isDaily = (g: MetricGoalRow): boolean => judgedOver(g) === 'day' && g.every_days === null;

/** True when a week is best said as a day's average: its goal is for each day, and its limit is never added up. */
function weeksAreAverages(s: Shown, to: Day): boolean {
  const goal = s.summary === 'total' ? goalOn(s.def, to) : null;
  if (!goal || goal.direction === 'none') return false;
  return isDaily(goal) ? goal.weekdays === null : goalKind(goal) === 'average' && goal.period === 'week';
}

/** The line of one day or week: only where the goal is for that very day or week. */
function lineAt(s: Shown, day: Day, gran: 'day' | 'week', each: Amounts['each']): GoalLine | null {
  const goal = goalOn(s.def, day);
  const version = versionOn(s.def, day);
  if (!goal || goal.direction === 'none' || goal.every_days !== null || s.summary === 'level') return null;
  if (!version || !sameMeasurement(version, s.version)) return null;
  const kind = goalKind(goal);
  const line = (at: number | null, ideal: number | null = goal.ideal, lower = isLimit(goal)): GoalLine | null =>
    at === null ? null : { goal: at, high: goal.target_high, ideal, lower };
  if (gran === 'day') {
    // What makes a day count, for a goal that counts days: its ideal is a number of days, not of this.
    if (kind === 'days') return line(goal.target, null, goal.direction === 'at_most');
    return isDaily(goal) && isDue(goal, day) ? line(goal.target) : null;
  }
  if (s.summary === 'yes') {
    if (kind === 'days') return goal.period === 'week' ? line(goal.days_count) : null;
    return kind === 'reach'
      ? line(WEEKDAYS.filter((i) => ((goal.weekdays ?? 127) & (1 << i)) !== 0).length, null)
      : null;
  }
  if (each === 'average') {
    const own = isDaily(goal) ? goal.weekdays === null : kind === 'average' && goal.period === 'week';
    return own ? line(goal.target) : null;
  }
  return kind === 'total' && goal.period === 'week' ? line(goal.target) : null;
}

/**
 * Everything an amount says over a range, by day, week, month or year; a yes or no and levels, by week or longer, the
 * levels in columns. Null with nothing to add up yet.
 */
export function amountsOf(s: Shown, range: RangeShown, gran: AmountGran): Amounts | null {
  const now = today();
  const began = firstDay(s.def);
  const places = placesOf(range.first, range.last, gran);
  const end = places.at(-1)!.last < now ? places.at(-1)!.last : now;
  if (began === null || began > range.to) return null;
  const start = places[0]!.first < began ? began : places[0]!.first;
  const dv = dayValues(s, start, end);
  const each = gran === 'week' && weeksAreAverages(s, range.to) ? 'average' : 'sum';
  const inParts = s.summary === 'level' ? levelParts(s, dv, range.to) : null;
  const list = adds(s, dv, inParts);
  /** The places in `dv` of the days from `first` to `last`. */
  const placesAt = (first: Day, last: Day): [number, number] =>
    last < start || first > end
      ? [0, 0]
      : [first <= start ? 0 : daysInclusive(start, first) - 1, daysInclusive(start, last < end ? last : end)];
  const valuesIn = (first: Day, last: Day): number[] => list.slice(...placesAt(first, last)).filter((v) => v !== null);
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

  const capsules = places.map((p): Capsule => {
    const values = valuesIn(p.first, p.last);
    const value = values.length ? sum(values) / (each === 'average' ? values.length : 1) : null;
    let line: GoalLine | null = null;
    if (p.last >= start) {
      const from = p.first < start ? start : p.first;
      const to = p.last < now ? p.last : now;
      if (gran === 'day' || gran === 'week')
        line = lineAt(s, gran === 'day' ? p.first : p.last < now ? p.last : now, gran, each);
      else line = lineOver(s, { from, to: to < from ? from : to, ...p }, value ?? 0);
    }
    return { ...p, value, counted: values.length, line, past: false, tone: 0 };
  });
  if (!capsules.some((c) => c.value !== null)) return null;

  // One scale for all of them: up to the largest there is.
  const most = Math.max(...capsules.map((c) => Math.abs(c.value ?? 0)));
  const stepped = capsules.some((c) => c.line !== null);
  for (const c of capsules) {
    if (c.value === null) continue;
    if (c.line) c.past = isPast(c.line, c.value);
    else if (stepped && gran !== 'day' && gran !== 'week') c.past = isPlacePast(s, c, now);
    if (c.line) c.tone = toneOf(c.value, most, { line: c.line.goal, past: c.past });
    // Beside others that have a goal, one without is never as strong as one that reached it.
    else if (stepped) c.tone = c.past ? TONE.strong : toneOf(Math.abs(c.value), most, { line: most, past: false });
    else c.tone = toneOf(Math.abs(c.value), most, null);
  }

  const soFar = soFarOf(s, range, start, valuesIn);
  const turn = turnOf(s, range, soFar ?? weekSoFar(s, range, start, valuesIn));
  const parts = inParts && {
    ...inParts,
    days: places.map((p) => {
      const days = inParts.levels.map(() => 0);
      for (const at of inParts.partOf.slice(...placesAt(p.first, p.last))) if (at !== null) days[at]!++;
      return days;
    }),
  };
  return { gran, each, capsules, soFar, turn, parts };
}

/** Whether a month or a year with no line was met, or passed its limit, as the app says it. */
function isPlacePast(s: Shown, c: Capsule, now: Day): boolean {
  const summary = goalSummary(s, c.first, c.last < now ? c.last : now);
  return !!summary && isSaid(summary.status, isLimit(summary.goal));
}

/** The total growing over a month, a year, or two dates about as long as a month. */
function soFarOf(s: Shown, range: RangeShown, start: Day, valuesIn: ValuesIn): SoFar | null {
  if (s.summary !== 'total') return null;
  const days = daysInclusive(range.from, range.to);
  const year = isYear(range);
  const byLength = range.range === 'custom' || range.range === 'all';
  const aboutAMonth = byLength ? days >= OVER_A_WEEK && days <= LIKE_A_MONTH : range.range === 'month';
  if (!year && !aboutAMonth) return null;
  const whole = { ...range, picked: isPicked(range) };
  return growing(range, year ? 'month' : 'day', start, valuesIn, (total) => lineOver(s, whole, total));
}

type ValuesIn = (first: Day, last: Day) => number[];

/** The total at the end of each day or month from the metric's first one on, and where it reaches its line. */
function growing(
  range: RangeShown,
  gran: Gran,
  start: Day,
  valuesIn: ValuesIn,
  lineFor: (total: number) => GoalLine | null,
): SoFar {
  let total = 0;
  const points = placesOf(range.first, range.last, gran).map((p) => {
    if (p.first > range.to || p.last < start) return { ...p, total: null };
    for (const v of valuesIn(p.first, p.last < range.to ? p.last : range.to)) total += v;
    return { ...p, total };
  });
  const line = lineFor(total);
  const crossed = line ? points.findIndex((p) => p.total !== null && isPast(line, p.total)) : -1;
  return { gran, points, line, crossed: crossed < 0 ? null : crossed };
}

/** A week with a goal for the whole of it: never drawn, but the day it was met or what is left of it is said. */
function weekSoFar(s: Shown, range: RangeShown, start: Day, valuesIn: ValuesIn): SoFar | null {
  if (s.summary !== 'total' || range.range !== 'week') return null;
  return growing(range, 'day', start, valuesIn, (total) => {
    const line = lineAt(s, range.to, 'week', 'sum');
    const summary = line && goalSummary(s, range.from, range.to);
    if (!summary || line.high !== null) return null;
    const [past, said] = [isPast(line, total), isSaid(summary.status, line.lower)];
    return past === said ? line : null;
  });
}

function turnOf(s: Shown, range: RangeShown, soFar: SoFar | null): Turn | null {
  if (!soFar?.line) return null;
  const { line, crossed, points } = soFar;
  if (crossed !== null) {
    const { first, last } = points[crossed]!;
    return { kind: line.lower ? 'passed' : 'met', first, last };
  }
  const now = today();
  if (range.last < now) return null;
  const total = points.filter((p) => p.total !== null).at(-1)?.total ?? 0;
  // Today is one of the days left until it is answered.
  const r = readingOn(s.def, now);
  const answered = r?.kind === 'skipped' || goalValue(r, s.version) !== null;
  let days = 0;
  for (let d = answered ? addDays(now, 1) : now; d <= range.last; d = addDays(d, 1)) if (!pausedOn(s.def, d)) days++;
  return { kind: 'left', limit: line.lower, value: line.goal - total, days };
}
