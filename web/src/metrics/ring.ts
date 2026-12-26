// The goal ring (docs/specs/design.md, "The ring: how a goal is going"): how the goal in force on a day is going, as a
// fill, a second ring for the ideal, a state and the numbers its words need, with no DOM. It is a hint, never a result:
// it reads the judgements of goals.ts and slips.ts, and no streak, record or result reads it. What it adds to them is
// the pace, while a period runs: going well, behind or far behind, compared with the goal divided evenly over its days.
//
// A period goal (a total, an average, a number of days) is one ring over its week, month or year, as it stands today or
// as it ended. A daily goal is a ring in parts, one for each day its week asks for, and the state is the open day's.
// "Stay between" is a needle, "every N days" fills towards the next time, "none at all" counts the days since the last.
// A period that is the metric's first, or broken by a pause or another way of measuring, has no state until it is met.
import type { Day, GoalPeriod, MetricGoalRow, MetricVersionRow } from '../model/types';
import { addDays, daysFrom, eachDay, periodOf } from './calendar';
import { firstDay, goalOn, pausedOn, sameMeasurement, versionOn, type MetricDef } from './defs';
import {
  goalKind,
  goalValue,
  isDue,
  judgedOver,
  judgeGoal,
  meets,
  unitSince,
  type GoalKind,
  type Judged,
} from './goals';
import type { Reading } from './reading';

/** The app's own numbers in the ring: the same for every goal, and here only. */
export const RING = {
  /** Half of the pace or less is "far behind". */
  far: 0.5,
  /** An average that passed its limit by half of it or more is "far behind". */
  farOver: 0.5,
  /** "Every N days", late by more than half of N, is "far behind". */
  farLate: 0.5,
  /** The days "none at all" counts towards, one after the other. */
  marks: [1, 7, 30, 90, 365],
} as const;

/** How a goal is going. 'missed' is "Not reached": it can't be met any more, or it ended without it. */
export type RingState = 'going' | 'behind' | 'far' | 'met' | 'ideal' | 'missed';

/** Why there is no state: the ring has the palette's main colour, and no sign. */
export type RingWhy =
  /** The metric began inside the period. */
  | 'first'
  /** The period was paused, or measured another way, on some of its days. */
  | 'broken'
  /** The goal counts in another unit since inside the period, so nobody judges it. */
  | 'changed'
  /** A required day without an answer could still change it. */
  | 'undecided'
  /** It is over with nothing to judge. */
  | 'empty'
  | 'paused'
  | 'skipped'
  /** The goal doesn't ask for the open day. */
  | 'notAsked'
  | 'before'
  /** "Every N days" before its first time. */
  | 'notYet'
  /** "None at all" on the day of a slip: it starts again. */
  | 'slip';

export type RingShape =
  /** It fills towards the goal. */
  | 'fill'
  /** A limit: it empties, and shows what is left. */
  | 'drain'
  /** One part for each day asked for in the week. */
  | 'parts'
  /** "Stay between": a needle over the zone. */
  | 'needle'
  /** "Every N days": it fills towards the next time. */
  | 'next'
  /** "None at all": the days since the last time, towards the next mark. */
  | 'since';

/** One day of a daily goal's week. */
export interface RingPart {
  day: Day;
  /** Null: still to come, or with no answer. */
  state: 'met' | 'ideal' | 'missed' | null;
  /** 1 for a day that was judged; how far today has got; 0 for a day with nothing to show. */
  fill: number;
}

export interface Ring {
  shape: RingShape;
  kind: GoalKind;
  goal: MetricGoalRow;
  /** How the numbers below are measured. */
  version: MetricVersionRow;
  /** The days it covers: the goal's period, a daily goal's week, or the open day alone. */
  start: Day;
  end: Day;
  state: RingState | null;
  why: RingWhy | null;
  /** 0 to 1. For a limit, what is left of it. */
  fill: number;
  /** True when the ring is closed: the goal is met, or every part of a daily one. */
  closed: boolean;
  /** The second ring, only for a goal with an ideal. */
  ideal: { fill: number; closed: boolean } | null;
  /** A daily goal's days, oldest first; empty for the others. */
  parts: RingPart[];
  /** Where the needle points: 0 to 1, with the zone in the middle third. Null for the others, and with no value. */
  needle: number | null;
  /**
   * What it has: the total, the average, the days done, the open day's value, the last value of "between", or the days
   * since the last time. Null with nothing to say.
   */
  value: number | null;
  /** What is asked: the goal's number, its days, N, or the next mark. */
  target: number;
  /** What a limit has left, never below 0; null for the others. */
  left: number | null;
  /** How far past its limit it is; null while it isn't. */
  over: number | null;
  /** A running average that would reach the ideal if it ended now: "at the ideal so far". */
  idealSoFar: boolean;
  /** A daily goal's days met and judged in the week: "5 of 6 days". */
  met: number;
  judged: number;
  /** The days that can still change it, today included while it is open. */
  daysLeft: number;
  /** The day the first whole period starts, for a first or broken one; null when nobody knows. */
  wholeFrom: Day | null;
  /** "Every N days": the day it is due, and how many days late it is. */
  due: Day | null;
  late: number;
}

/** What a ring is worked out from. */
export interface RingSource {
  /** The metric's readings, one per day without a gap, to today or the open day (the store's, or with a draft in it). */
  readings: readonly Reading[];
  /** The slips of a "none at all" goal, oldest first (judgeSlips). */
  slips?: readonly Day[];
}

/** What a drawing of a ring needs of it. */
export type RingDrawing = Pick<Ring, 'shape' | 'state' | 'fill' | 'closed' | 'ideal' | 'parts' | 'needle'>;

const EPSILON = 1e-9;
const clamp = (n: number): number => (n > 0 ? Math.min(1, n) : 0);
const isMet = (state: RingState | null): boolean => state === 'met' || state === 'ideal';

/** The ring of the goal in force on `day`, as things stand today; null without one, or for a day still to come. */
export function ringOf(def: MetricDef, day: Day, today: Day, src: RingSource): Ring | null {
  const goal = goalOn(def, day);
  const version = versionOn(def, day);
  if (!goal || !version || day > today) return null;
  if (goal.direction === 'none') return sinceLast(def, goal, version, day, today, src);
  if (goal.every_days !== null) return towardsNext(def, goal, version, day, today, src.readings);
  if (judgedOver(goal) === 'day') return daysOfWeek(def, goal, version, day, today, src.readings);
  return overPeriod(def, goal, version, day, today, src.readings);
}

/** A ring with nothing in it yet, for each kind to fill in. */
const blank = (shape: RingShape, goal: MetricGoalRow, version: MetricVersionRow, start: Day, end: Day): Ring => ({
  shape,
  kind: goalKind(goal),
  goal,
  version,
  start,
  end,
  state: null,
  why: null,
  fill: 0,
  closed: false,
  ideal: null,
  parts: [],
  needle: null,
  value: null,
  target: goal.target ?? 0,
  left: null,
  over: null,
  idealSoFar: false,
  met: 0,
  judged: 0,
  daysLeft: 0,
  wholeFrom: null,
  due: null,
  late: 0,
});

/** The reading of `day`, or undefined outside them: they run without a gap, so its place is its distance. */
function readingAt(readings: readonly Reading[], day: Day): Reading | undefined {
  const first = readings[0];
  return first && day >= first.day ? readings[daysFrom(first.day, day)] : undefined;
}

/** The readings from `from` to `to`, both included, that there are. */
function readingsBetween(readings: readonly Reading[], from: Day, to: Day): readonly Reading[] {
  const first = readings[0];
  if (!first || to < first.day) return [];
  return readings.slice(Math.max(0, daysFrom(first.day, from)), daysFrom(first.day, to) + 1);
}

// ------------------------------------------------------------ a week, month or year

/** What a period holds, counted the way judgeGoal counts it, with what the pace needs besides. */
interface Tally {
  /** The days of the period, and of those the ones it asks for (not skipped, paused, before the first day…). */
  days: number;
  asked: number;
  /** The days asked for that are over: today isn't finished, so it never makes anybody late. */
  finished: number;
  /** The days up to today, whatever they ask for: a limit's pace. */
  elapsed: number;
  /** Days still open besides today: to come, or required and never answered. */
  open: number;
  /** Today's place in it. */
  today: 'out' | 'open' | 'answered';
  todayValue: number | null;
  /** The values that count of the days that are over, and the finished days asked for with none. */
  sum: number;
  counted: number;
  unlogged: number;
  /** The days that met the goal's condition: those that are over, and today. */
  done: number;
  doneToday: boolean;
  /** True when some of its days aren't judged: before the first day, paused (also later on), another measure. */
  partial: boolean;
}

function tallyOf(
  def: MetricDef,
  goal: MetricGoalRow,
  ref: MetricVersionRow,
  { start, end }: { start: Day; end: Day },
  today: Day,
  readings: readonly Reading[],
): Tally {
  const first = firstDay(def);
  const t: Tally = {
    days: daysFrom(start, end) + 1,
    asked: 0,
    finished: 0,
    elapsed: Math.min(daysFrom(start, today), daysFrom(start, end)) + 1,
    open: 0,
    today: 'out',
    todayValue: null,
    sum: 0,
    counted: 0,
    unlogged: 0,
    done: 0,
    doneToday: false,
    partial: false,
  };
  for (const day of eachDay(start, end)) {
    if (day > today) {
      // A pause already set for a day to come breaks the period then: it is broken now.
      if (pausedOn(def, day)) t.partial = true;
      else {
        t.open++;
        t.asked++;
      }
      continue;
    }
    const r = readingAt(readings, day);
    const inForce = versionOn(def, day);
    const measured = r && first !== null && day >= first && inForce && sameMeasurement(inForce, ref);
    if (!measured || r.kind === 'before' || r.kind === 'paused') {
      t.partial = true;
      continue;
    }
    if (r.paused) t.partial = true;
    if (r.kind === 'skipped') continue;
    t.asked++;
    const n = goalValue(r, ref);
    if (day === today) {
      t.today = n === null ? 'open' : 'answered';
      t.todayValue = n;
      t.doneToday = n !== null && meets(goal, n);
      continue;
    }
    t.finished++;
    if (r.kind === 'unanswered') t.open++;
    if (n === null) t.unlogged++;
    else {
      t.counted++;
      t.sum += n;
      if (meets(goal, n)) t.done++;
    }
  }
  return t;
}

/** The lowest and highest a day of this metric can be: an amount with no lowest has 0, the app refuses less. */
const lowestOf = (v: MetricVersionRow): number => v.min ?? 0;
const highestOf = (v: MetricVersionRow): number => v.max ?? Infinity;

/** An amount can still grow while its day lasts; a yes or no, a rating or a level answers for the whole day. */
const grows = (v: MetricVersionRow): boolean => v.type === 'number';

/** True for what is counted in whole things (cups, not litres): a limit's pace is rounded up for them. */
const isWhole = (v: MetricVersionRow): boolean =>
  v.type === 'number' &&
  v.decimals === 0 &&
  Number.isInteger(v.step ?? 1) &&
  (v.input !== 'increment' || Number.isInteger(v.increment ?? 1));

/** How a period goal stands while its period runs, besides what the judgement says. */
interface Standing extends Pick<Ring, 'fill' | 'value' | 'target' | 'left' | 'over' | 'idealSoFar'> {
  /** How full the second ring is; read only when the goal has an ideal. */
  idealFill: number;
  /** Going well, behind or far behind; 'missed' once no day left could still meet it; null with nothing to judge. */
  state: 'going' | 'behind' | 'far' | 'missed' | null;
}

/** A total, an average or a number of days over its week, month or year. */
function overPeriod(
  def: MetricDef,
  goalThen: MetricGoalRow,
  versionThen: MetricVersionRow,
  day: Day,
  today: Day,
  readings: readonly Reading[],
): Ring {
  const period = goalThen.period;
  const { start, end } = periodOf(day, period);
  const over = end < today;
  const judgeDay = over ? end : today;
  // The period is judged by the goal in force on its last day (or today). When that one counts in another unit,
  // nobody judges this period: the ring still shows the open day's own goal, with no state.
  const now = goalOn(def, judgeDay);
  const judges = now !== null && isPeriodGoal(now, period);
  const goal = judges ? now : goalThen;
  const ref = (judges && versionOn(def, judgeDay)) || versionThen;
  const judged = judges
    ? judgeGoal(def, readingsBetween(readings, start, judgeDay), today).find((j) => j.start === start && j.end === end)
    : undefined;
  const t = tallyOf(def, goal, ref, { start, end }, today, readings);
  const kind = goalKind(goal);
  const at = kind === 'days' ? daysStanding(goal, ref, t) : kind === 'total' ? totalStanding(goal, ref, t) : null;
  const { state: running, idealFill, ...numbers } = at ?? averageStanding(goal, ref, t);

  const ring: Ring = { ...blank(isLimit(goal) ? 'drain' : 'fill', goal, ref, start, end), ...numbers };
  ring.daysLeft = over
    ? 0
    : t.open + (t.today === 'open' || (t.today === 'answered' && canChange(ref, goal, t)) ? 1 : 0);
  if (judged?.verdict === 'met') ring.state = judged.ideal ? 'ideal' : 'met';
  else if (!judges) ring.why = 'changed';
  else if (t.partial || judged?.partial) {
    const first = firstDay(def);
    ring.why = first !== null && first > start && first <= end ? 'first' : 'broken';
    ring.wholeFrom = pausedOn(def, addDays(end, 1)) ? null : addDays(end, 1);
  } else if (!over && running) ring.state = running;
  else if (judged?.verdict === 'missed') ring.state = 'missed';
  else ring.why = judged?.verdict === 'undecided' ? 'undecided' : 'empty';
  if (over || ring.state !== 'going') ring.idealSoFar = false;
  ring.closed = isMet(ring.state);
  // A met goal is a closed ring, a limit's too; a passed one has nothing left.
  if (ring.closed) ring.fill = 1;
  if (goal.ideal !== null)
    ring.ideal = { fill: ring.state === 'ideal' ? 1 : idealFill, closed: ring.state === 'ideal' };
  return ring;
}

const isPeriodGoal = (g: MetricGoalRow, period: GoalPeriod): boolean =>
  g.direction !== 'none' && g.every_days === null && judgedOver(g) === period && period !== 'day';

/** True for a goal to stay under: a limit on the amount, or on the number of days. */
export const isLimit = (g: MetricGoalRow): boolean =>
  g.days_count !== null ? g.days_limit === 'at_most' : g.direction === 'at_most';

/** "Not reached" for a limit: it was passed, which has a sign and a word of its own. */
export const isPast = (ring: Pick<Ring, 'state' | 'goal'>): boolean => ring.state === 'missed' && isLimit(ring.goal);

/** True when an amount logged today may still move the goal: a day not done yet, or one more thing of a total. */
const canChange = (v: MetricVersionRow, g: MetricGoalRow, t: Tally): boolean =>
  grows(v) && (g.days_count === null || !t.doneToday);

/** What is left of a budget: all of an empty one until something is used, never a division by 0. */
export const leftOf = (budget: number, used: number): number =>
  budget > EPSILON ? clamp((budget - used) / budget) : used > EPSILON ? 0 : 1;

/** How far `n` got towards `target` from `from`; a target that asks for nothing is a full ring. */
export const shareOf = (n: number, target: number, from = 0): number =>
  target - from > EPSILON ? clamp((n - from) / (target - from)) : n >= target - EPSILON ? 1 : 0;

/** At the pace or above, going well; half of it or less, far behind; a pace below 0 is never far. */
function paced(have: number, pace: number): 'going' | 'behind' | 'far' {
  if (have >= pace - EPSILON) return 'going';
  return pace > 0 && have <= pace * RING.far + EPSILON ? 'far' : 'behind';
}

/** A total over its period: to reach, to stay under, or between the two. */
function totalStanding(g: MetricGoalRow, v: MetricVersionRow, t: Tally): Standing {
  const target = g.target!;
  const used = t.sum + (t.todayValue ?? 0);
  // What the days still open could add at most, and take away at most (only a metric with values below 0).
  const [low, high] = [Math.min(0, lowestOf(v)), Math.max(0, highestOf(v))];
  const today = t.today === 'out' || (t.today === 'answered' && !grows(v)) ? 0 : 1;
  const [todayLow, todayHigh] = [Math.min(0, low - (t.todayValue ?? 0)), Math.max(0, high - (t.todayValue ?? 0))];
  const most = used + (t.open ? t.open * high : 0) + (today ? todayHigh : 0);
  const least = used + t.open * low + (today && low < 0 ? todayLow : 0);
  const top = g.direction === 'at_least' ? Infinity : g.direction === 'between' ? g.target_high! : target;
  const lost = (g.direction !== 'at_most' && most < target - EPSILON) || least > top + EPSILON;
  const base = { value: used, target, idealSoFar: false };
  if (g.direction === 'at_most') {
    const even = (target * t.elapsed) / t.days;
    const pace = isWhole(v) ? Math.ceil(even - EPSILON) : even;
    const left = Math.max(0, target - used);
    const state =
      used <= pace + EPSILON ? 'going' : target > 0 && left <= EPSILON && t.elapsed < t.days ? 'far' : 'behind';
    return {
      ...base,
      fill: leftOf(target, used),
      idealFill: leftOf(g.ideal ?? 0, used),
      left,
      over: used > target + EPSILON ? used - target : null,
      state: lost ? 'missed' : state,
    };
  }
  return {
    ...base,
    fill: shareOf(used, target),
    idealFill: shareOf(used, g.ideal ?? target),
    left: null,
    over: used > top + EPSILON ? used - top : null,
    // With no day over yet nobody is late, not even below 0.
    state: lost ? 'missed' : t.finished === 0 ? 'going' : paced(used, (target * t.finished) / t.days),
  };
}

/**
 * A number of days. To reach, in the design's order: fewer days left than missing is not reached; at the pace, rounded
 * down, it goes well, unless every day left is needed; below it is behind, or far behind when every day left is needed.
 */
function daysStanding(g: MetricGoalRow, v: MetricVersionRow, t: Tally): Standing {
  // A month shorter than the number asked for needs all its days, as judgeGoal has it.
  const need = Math.min(g.days_count!, t.days);
  const base = { target: need, idealSoFar: false };
  if (g.days_limit === 'at_most') {
    // Today counts as used only once nothing it may still get can change that ("at most 30 min" on an amount).
    const certain = t.doneToday && !(grows(v) && (g.direction !== 'at_least' || lowestOf(v) < 0));
    const done = t.done + (t.doneToday ? 1 : 0);
    const used = t.done + (certain ? 1 : 0);
    const pace = Math.ceil((need * t.elapsed) / t.days - EPSILON);
    const state = used <= pace ? 'going' : used >= need && t.elapsed < t.days ? 'far' : 'behind';
    return {
      ...base,
      value: done,
      fill: leftOf(need, done),
      idealFill: leftOf(g.ideal ?? 0, done),
      left: Math.max(0, need - done),
      over: used > need ? used - need : null,
      state: used > need ? 'missed' : state,
    };
  }
  const done = t.done + (t.doneToday ? 1 : 0);
  const missing = need - done;
  // Today is a day left while it isn't done, except for finding out that there are too few: a "no" is an answer.
  const left = t.open + (t.today === 'out' || t.doneToday ? 0 : 1);
  const possible =
    t.open + (t.today === 'open' || (t.today === 'answered' && !t.doneToday && canStillDo(g, v, t)) ? 1 : 0);
  const pace = Math.floor((need * t.finished) / t.days + EPSILON);
  const needsAll = left <= missing;
  // Nobody is late on the first day, even when skipping it leaves no day to spare.
  const state =
    t.elapsed === 1 || (done >= pace && !(needsAll && need < t.days))
      ? 'going'
      : done < pace && needsAll
        ? 'far'
        : 'behind';
  return {
    ...base,
    value: done,
    fill: shareOf(done, need),
    idealFill: shareOf(done, g.ideal ?? need),
    left: null,
    over: null,
    state: missing > possible ? 'missed' : state,
  };
}

/** True when an amount logged today, not meeting the day's condition, still could: it grows, or can go below 0. */
const canStillDo = (g: MetricGoalRow, v: MetricVersionRow, t: Tally): boolean =>
  grows(v) && t.todayValue !== null && (lowestOf(v) < 0 || (g.direction !== 'at_most' && t.todayValue < g.target!));

/**
 * An average. To reach, it fills with the days counted times how close it is, and today counts only when it helps. With
 * a limit it empties like a budget: what each day may have above the metric's lowest value.
 */
function averageStanding(g: MetricGoalRow, v: MetricVersionRow, t: Tally): Standing {
  const target = g.target!;
  const [low, high] = [lowestOf(v), highestOf(v)];
  const counted = t.counted + (t.todayValue === null ? 0 : 1);
  const sum = t.sum + (t.todayValue ?? 0);
  const value = counted ? sum / counted : null;
  const finished = t.counted ? t.sum / t.counted : null;
  // The days left, at their best and at their worst: today's own amount can still grow, a rating is its answer.
  const todayLeft = t.today === 'open' ? 1 : 0;
  /** The days it could still be the average of; none when every one was skipped or left blank. */
  const n = counted + t.open + todayLeft;
  const todayMore = t.todayValue !== null && grows(v) ? Math.max(0, high - t.todayValue) : 0;
  const todayLess = t.todayValue !== null && grows(v) && low < 0 ? Math.min(0, low - t.todayValue) : 0;
  const openDays = t.open + todayLeft;
  const best = n ? (sum + (openDays ? openDays * high : 0) + todayMore) / n : null;
  const least = n ? (sum + openDays * low + todayLess) / n : null;
  const top = g.direction === 'at_least' ? Infinity : g.direction === 'between' ? g.target_high! : target;
  const lost =
    (g.direction !== 'at_most' && best !== null && best < target - EPSILON) ||
    (least !== null && least > top + EPSILON);
  const base = { target, value };
  const reaches = (x: number | null) =>
    x !== null && g.ideal !== null && (g.direction === 'at_most' ? x <= g.ideal + EPSILON : x >= g.ideal - EPSILON);
  if (g.direction === 'at_most') {
    /** What is left of the days' budget, when each may have up to `limit`; an unlogged day's share is gone. */
    const budget = (limit: number) =>
      leftOf((limit - low) * t.asked, sum - low * counted + Math.max(0, limit - low) * t.unlogged);
    const past = value !== null && value > target + EPSILON;
    const farOver = past && value - low >= (target - low) * (1 + RING.farOver) - EPSILON;
    return {
      ...base,
      fill: budget(target),
      idealFill: budget(g.ideal ?? target),
      left: Math.max(0, (target - low) * (t.asked - t.unlogged) - (sum - low * counted)),
      over: past ? value - target : null,
      idealSoFar: reaches(value),
      state: n === 0 ? null : lost ? 'missed' : !past ? 'going' : farOver ? 'far' : 'behind',
    };
  }
  // Only finished days make it late: with none of them logged there is nothing to compare.
  const standing = finished === null ? null : Math.max(finished, value ?? finished);
  const days = t.asked ? counted / t.asked : 0;
  const near = (goal: number) => (value === null ? 0 : days * shareOf(value, goal, Math.min(low, goal)));
  const tooHigh = value !== null && value > top + EPSILON;
  const pace = (x: number) => paced(x - low, target - low);
  return {
    ...base,
    fill: near(target),
    idealFill: near(g.ideal ?? target),
    left: null,
    over: tooHigh ? value - top : null,
    idealSoFar: reaches(value),
    state: n === 0 ? null : lost ? 'missed' : tooHigh ? 'behind' : standing === null ? 'going' : pace(standing),
  };
}

// ------------------------------------------------------------ a goal for each day

/** Every day, or set weekdays: one part for each day its week asks for, each with its own day's judgement. */
function daysOfWeek(
  def: MetricDef,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  day: Day,
  today: Day,
  readings: readonly Reading[],
): Ring {
  const { start, end } = periodOf(day, 'week');
  const between = goal.direction === 'between';
  const ring = blank(between ? 'needle' : 'parts', goal, version, start, end);
  const first = firstDay(def);
  const results = new Map<Day, Judged>();
  for (const j of judgeGoal(def, readingsBetween(readings, start, end < today ? end : today), today)) {
    if (j.start === j.end && j.goal.every_days === null && judgedOver(j.goal) === 'day') results.set(j.start, j);
  }
  for (const d of eachDay(start, end)) {
    // A day to come is asked for by today's goal: a later one isn't known.
    const g = goalOn(def, d <= today ? d : today);
    const r = d <= today ? readingAt(readings, d) : undefined;
    const asked = g && g.direction !== 'none' && g.every_days === null && judgedOver(g) === 'day' && isDue(g, d);
    if (!asked || first === null || d < first || pausedOn(def, d) || r?.kind === 'skipped') continue;
    ring.parts.push(partOf(d, results.get(d), today, versionOn(def, d)));
  }
  const n = ring.parts.length;
  const done = ring.parts.filter((p) => isMet(p.state)).length;
  const atIdeal = ring.parts.filter((p) => p.state === 'ideal').length;
  ring.met = done;
  ring.judged = ring.parts.filter((p) => p.state !== null).length;
  ring.closed = n > 0 && done === n;
  ring.fill = n ? ring.parts.reduce((sum, p) => sum + (p.state === 'missed' ? 0 : p.fill), 0) / n : 0;
  if (goal.ideal !== null) ring.ideal = { fill: n ? atIdeal / n : 0, closed: n > 0 && atIdeal === n };
  ring.daysLeft = ring.parts.filter((p) => p.day >= today && p.state === null).length;

  const r = readingAt(readings, day);
  const own = r ? goalValue(r, version) : null;
  // An amount added in taps starts each day at 0: yesterday's says nothing about today.
  ring.value = between && !adds(version) ? lastValue(version, day, readings) : own;
  if (between && ring.value !== null) ring.needle = needleOf(goal, ring.value);
  if (goal.direction === 'at_most' && version.type !== 'level') ring.left = Math.max(0, goal.target! - (own ?? 0));
  if (goal.direction !== 'at_least' && own !== null) {
    const top = between ? goal.target_high! : goal.target!;
    ring.over = own > top + EPSILON ? own - top : null;
  }
  ring.why = whyNotToday(def, goal, day, r);
  if (!ring.why) {
    const j = results.get(day);
    const part = ring.parts.find((p) => p.day === day);
    if (j?.verdict === 'met') ring.state = j.ideal ? 'ideal' : 'met';
    else if (between && day === today) ring.state = zoneState(goal, version, own, ring.value);
    else if (part?.state === 'missed') ring.state = 'missed';
    else if (day === today) ring.state = 'going';
    if (ring.state === null) ring.why = j?.verdict === 'undecided' ? 'undecided' : 'empty';
  }
  return ring;
}

/** One day's part: its own judgement; today, an amount short of the goal is still on its way to it. */
function partOf(day: Day, j: Judged | undefined, today: Day, version: MetricVersionRow | null): RingPart {
  if (j?.verdict === 'met') return { day, state: j.ideal ? 'ideal' : 'met', fill: 1 };
  if (j?.verdict !== 'missed') return { day, state: null, fill: 0 };
  const short = j.goal.direction !== 'at_most' && j.value !== null && j.value < j.goal.target!;
  if (day === today && short && version && grows(version) && (j.goal.direction === 'at_least' || adds(version))) {
    return { day, state: null, fill: shareOf(j.value!, j.goal.target!) };
  }
  return { day, state: 'missed', fill: 1 };
}

/** Why the goal says nothing about the open day; null when it does. */
function whyNotToday(def: MetricDef, goal: MetricGoalRow, day: Day, r: Reading | undefined): RingWhy | null {
  const first = firstDay(def);
  if (!r || first === null || day < first) return 'before';
  if (r.paused) return 'paused';
  if (r.kind === 'skipped') return 'skipped';
  return isDue(goal, day) ? null : 'notAsked';
}

/** True for an amount added up in taps: its day starts at 0 and only grows. */
const adds = (v: MetricVersionRow): boolean => v.type === 'number' && v.input === 'increment';

/**
 * "Stay between" today, its own value outside the zone or none yet: behind at most, by the last value. An amount added
 * in taps starts each day at 0, so below the zone it is only on its way.
 */
function zoneState(
  goal: MetricGoalRow,
  version: MetricVersionRow,
  own: number | null,
  last: number | null,
): RingState | null {
  if (adds(version)) return own !== null && own > goal.target_high! + EPSILON ? 'behind' : 'going';
  return last === null ? null : meets(goal, last) ? 'going' : 'behind';
}

/** The last value on or before `day` that counts, measured the same way: a weight stays until the next one. */
function lastValue(version: MetricVersionRow, day: Day, readings: readonly Reading[]): number | null {
  for (let d = day; ; d = addDays(d, -1)) {
    const r = readingAt(readings, d);
    if (!r) return null;
    const n = goalValue(r, version);
    if (n !== null) return n;
  }
}

/** Where a value falls: the zone is the middle third, and one zone's width is shown on each side. */
function needleOf(goal: MetricGoalRow, value: number): number {
  const [low, high] = [goal.target!, goal.target_high!];
  return clamp((value - (low - (high - low))) / (3 * (high - low)));
}

// ------------------------------------------------------------ every N days

/** "Every N days", as the open day stood: from the last time it was done, over the days neither paused nor skipped. */
function towardsNext(
  def: MetricDef,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  day: Day,
  today: Day,
  readings: readonly Reading[],
): Ring {
  const every = goal.every_days!;
  const ring = blank('next', goal, version, day, day);
  ring.target = every;
  /** The days that count since the last time, newest first. */
  const counted: Day[] = [];
  let unanswered = false;
  let last: Day | null = null;
  for (let d = day; d >= goal.valid_from; d = addDays(d, -1)) {
    const r = readingAt(readings, d);
    if (!r) break;
    const ref = r.counts && !r.paused ? versionOn(def, d) : null;
    const n = ref && goalValue(r, ref);
    if (n !== null && meets(goal, n)) {
      last = d;
      break;
    }
    if (!r.paused && r.kind !== 'skipped') counted.push(d);
    if (r.kind === 'unanswered' && d < today) unanswered = true;
  }
  const here = readingAt(readings, day);
  if (last === null) {
    ring.why = here?.paused ? 'paused' : 'notYet';
    return ring;
  }
  ring.start = last;
  ring.value = counted.length;
  if (last === day) {
    ring.end = day;
    ring.due = addDays(day, every);
    return { ...ring, state: 'met', fill: 1, closed: true };
  }
  ring.fill = clamp(counted.length / every);
  ring.due = counted.length >= every ? counted[counted.length - every]! : addDays(day, every - counted.length);
  // The day it is due isn't late until it is over.
  const passed = counted.filter((d) => d < today).length;
  ring.late = Math.max(0, passed - every + 1);
  if (here?.paused) ring.why = 'paused';
  else if (ring.late > 0 && unanswered) ring.why = 'undecided';
  else ring.state = ring.late === 0 ? 'going' : ring.late > every * RING.farLate ? 'far' : 'behind';
  return ring;
}

// ------------------------------------------------------------ none at all

/** "None at all", as the open day stood: the days since the last slip, or since the goal began, towards the next mark. */
function sinceLast(
  def: MetricDef,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  day: Day,
  today: Day,
  { readings, slips = [] }: RingSource,
): Ring {
  const ring = blank('since', goal, version, day, day);
  const first = firstDay(def) ?? goal.valid_from;
  const since = unitSince(def, day) ?? goal.valid_from;
  const began = since > first ? since : first;
  let last: Day | null = null;
  for (const s of slips) if (s <= day && s >= began) last = s;
  const from = last ?? began;
  const days = Math.max(0, daysFrom(from, day));
  const marks: readonly number[] = RING.marks;
  const mark = marks.find((m) => m >= Math.max(1, days)) ?? marks.at(-1)!;
  [ring.start, ring.value, ring.target, ring.fill] = [from, days, mark, clamp(days / mark)];
  const unanswered = readingsBetween(readings, from, day).some((r) => r.kind === 'unanswered' && r.day < today);
  if (readingAt(readings, day)?.paused) ring.why = 'paused';
  else if (last === day) ring.why = 'slip';
  // The app never says "40 days without" over a day nobody answered.
  else if (unanswered) ring.why = 'undecided';
  else ring.state = days >= mark ? 'met' : 'going';
  ring.closed = ring.state === 'met';
  return ring;
}
