// What an amount adds up to over a range, and the days of a yes or no by week or month, with no DOM
// (docs/specs/design.md, "Amounts that add up"): a capsule for each day, week or month, and for a month or a year "So
// far", the total growing. Each has the goal's line only where its scale is the goal's own, and the line never says
// something else than the app: what is asked comes from metrics/total.ts, and where the two differ there is no line.
import { today } from '../data';
import { firstDay, goalOn, sameMeasurement, versionOn } from '../metrics/defs';
import { goalKind, isDue, judgedOver } from '../metrics/goals';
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
import type { RangeShown } from './range';
import { TONE, toneOf } from './tones';

export interface Capsule {
  /** Its day, or its whole week or month, days outside the range and to come too. */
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

export interface Amounts {
  gran: Gran;
  /** What a capsule is: what its days add up to, or, by week with a goal for each day, their average. */
  each: 'sum' | 'average';
  capsules: Capsule[];
  soFar: SoFar | null;
}

const EPSILON = 1e-9;

/** Two picked dates have "So far" when they are as long as a month: over a week, and up to these days. */
const LIKE_A_MONTH = { least: 8, most: 45 };

/**
 * How an amount starts over a range (design.md's table): by day for a week or a month, by week for 3 and 6 months, by
 * month for a year, 12 months and all time. Two dates follow their length, and so does a log in its first weeks.
 */
export function amountGran({ range, from, to }: RangeShown): Gran {
  if (range === 'week' || range === 'month') return 'day';
  if (range === '3m' || range === '6m') return 'week';
  if (range === 'custom') return granFor(from, to);
  return range === 'all' && daysInclusive(from, to) <= LIKE_A_MONTH.most ? 'day' : 'month';
}

/** The days, weeks or months a range touches, each whole. */
function placesOf(first: Day, last: Day, gran: Gran): { first: Day; last: Day }[] {
  const out: { first: Day; last: Day }[] = [];
  let at = gran === 'day' ? first : gran === 'week' ? weekStartOf(first) : firstOfMonth(first);
  while (at <= last) {
    const end = gran === 'day' ? at : gran === 'week' ? addDays(at, 6) : lastOfMonth(at);
    out.push({ first: at, last: end });
    at = addDays(end, 1);
  }
  return out;
}

/** What each day adds: its amount, or 1 for a day done. */
const adds = (s: Shown, dv: DayValues): readonly (number | null)[] => (s.summary === 'total' ? dv.v : dv.yes);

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
  const asked = askedOf(s, whole);
  if (!asked) return null;
  const summary = goalSummary(s, whole.from, whole.to);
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
 * Everything an amount says over a range, by day, week or month; a yes or no and levels, by week or month. Null with
 * nothing to add up yet.
 */
export function amountsOf(s: Shown, range: RangeShown, gran: Gran): Amounts | null {
  const now = today();
  const began = firstDay(s.def);
  const places = placesOf(range.first, range.last, gran);
  const end = places.at(-1)!.last < now ? places.at(-1)!.last : now;
  if (began === null || began > range.to) return null;
  const start = places[0]!.first < began ? began : places[0]!.first;
  const dv = dayValues(s, start, end);
  const each = gran === 'week' && weeksAreAverages(s, range.to) ? 'average' : 'sum';
  const list = adds(s, dv);
  const valuesIn = (first: Day, last: Day): number[] => {
    if (last < start || first > end) return [];
    const at = first <= start ? 0 : daysInclusive(start, first) - 1;
    return list.slice(at, daysInclusive(start, last < end ? last : end)).filter((v) => v !== null);
  };
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

  const capsules = places.map((p): Capsule => {
    const values = valuesIn(p.first, p.last);
    const value = values.length ? sum(values) / (each === 'average' ? values.length : 1) : null;
    let line: GoalLine | null = null;
    if (p.last >= start) {
      const from = p.first < start ? start : p.first;
      const to = p.last < now ? p.last : now;
      if (gran !== 'month') line = lineAt(s, gran === 'day' ? p.first : p.last < now ? p.last : now, gran, each);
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
    else if (stepped && gran === 'month') c.past = isMonthPast(s, c, now);
    if (c.line) c.tone = toneOf(c.value, most, { line: c.line.goal, past: c.past });
    // Beside others that have a goal, one without is never as strong as one that reached it.
    else if (stepped) c.tone = c.past ? TONE.strong : toneOf(Math.abs(c.value), most, { line: most, past: false });
    else c.tone = toneOf(Math.abs(c.value), most, null);
  }

  return { gran, each, capsules, soFar: soFarOf(s, range, valuesIn) };
}

/** Whether a month with no line was met, or passed its limit, as the app says it. */
function isMonthPast(s: Shown, c: Capsule, now: Day): boolean {
  const summary = goalSummary(s, c.first, c.last < now ? c.last : now);
  return !!summary && isSaid(summary.status, isLimit(summary.goal));
}

/** The total growing over a month, a year, or two dates about as long as a month. */
function soFarOf(s: Shown, range: RangeShown, valuesIn: (first: Day, last: Day) => number[]): SoFar | null {
  if (s.summary !== 'total') return null;
  const days = daysInclusive(range.from, range.to);
  const picked = range.range === 'custom' || range.range === 'all';
  if (
    picked ? days < LIKE_A_MONTH.least || days > LIKE_A_MONTH.most : range.range !== 'month' && range.range !== 'year'
  )
    return null;
  const gran = range.range === 'year' ? 'month' : 'day';
  let total = 0;
  const points = placesOf(range.first, range.last, gran).map((p) => {
    if (p.first > range.to) return { ...p, total: null };
    for (const v of valuesIn(p.first, p.last < range.to ? p.last : range.to)) total += v;
    return { ...p, total };
  });
  const line = lineOver(s, range, total);
  const crossed = line ? points.findIndex((p) => p.total !== null && isPast(line, p.total)) : -1;
  return { gran, points, line, crossed: crossed < 0 ? null : crossed };
}
