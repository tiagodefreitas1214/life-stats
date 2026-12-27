// "How it will look on your Log" (session 3b, the Goal step): the ring and the line a goal has there, on a made-up day
// and never on the user's own, so it says the same for a metric with five years of days and for a new one. The day is
// in the middle of its week, month or year and the goal is going well, by the Log's own ring and words (log/line.ts).
import { logSource, rowLine, type RowLine } from '../log/line';
import { addDays, daysFrom, eachDay, periodOf } from '../metrics/calendar';
import { liveVersions, type MetricDef } from '../metrics/defs';
import { isDue, judgedOver, meets } from '../metrics/goals';
import type { DayLog, LoggedValue } from '../metrics/reading';
import { isGoal } from '../model/read';
import type { Day, MetricGoalRow, MetricLevelRow, MetricVersionRow } from '../model/types';

/** The made-up day: a Thursday, the 16th, in the middle of its week, its month and its year. */
const DAY: Day = '2026-07-16';
/** Days without, for "none at all": some, and short of the first week. */
const WITHOUT = 5;

/** What the metric measures now, with its goal, and nothing of what it was before. */
interface Now {
  version: MetricVersionRow;
  goal: MetricGoalRow;
  levels: readonly MetricLevelRow[];
}

/** A metric on the made-up day: what it measures now, as if it always had, and the days around that one. */
export interface OnMadeUpDay {
  def: MetricDef;
  day: Day;
  log: ReadonlyMap<Day, DayLog>;
}

/** The ring and the line of a metric's goal on the made-up day; null while it has no goal. */
export function goalLook(def: MetricDef, today: Day): RowLine | null {
  const made = onMadeUpDay(def, today);
  return made && rowLine(made.def, made.day, undefined, logSource(made.log, made.day));
}

/** The metric on that day; null while it has no goal. */
export function onMadeUpDay(def: MetricDef, today: Day): OnMadeUpDay | null {
  const now = nowOf(def);
  if (!now) return null;
  const { day, from, log } = madeUp(now, today);
  const since = <R extends { valid_from: Day }>(row: R): R => ({ ...row, valid_from: from });
  const made = {
    ...def,
    versions: [since(now.version)],
    goals: [since(now.goal)],
    levels: now.levels.map((l) => ({ ...l, from_day: null })),
    pauses: [],
    chains: [],
  };
  return { def: made, day, log };
}

function nowOf(def: MetricDef): Now | null {
  const version = liveVersions(def).at(-1);
  const goals = def.goals.filter((g) => g.deleted_at === null).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
  const goal = goals.at(-1);
  if (!version || !goal || !isGoal(goal)) return null;
  const levels = def.levels.filter((l) => l.deleted_at === null).sort((a, b) => a.score - b.score);
  return { version, goal, levels };
}

// ------------------------------------------------------------ the days

interface MadeUp {
  /** The open day, which is also "today" there. */
  day: Day;
  /** The metric's first day. */
  from: Day;
  log: ReadonlyMap<Day, DayLog>;
}

function madeUp({ version: v, goal, levels }: Now, today: Day): MadeUp {
  const log = new Map<Day, DayLog>();
  const put = (day: Day, n: number | null) => {
    if (n !== null) log.set(day, entryOf(v, levels, n));
  };
  if (goal.direction === 'none') {
    const from = addDays(DAY, -WITHOUT);
    for (const day of eachDay(from, DAY)) put(day, v.type === 'level' ? (levels[0]?.score ?? 0) : 0);
    return { day: DAY, from, log };
  }
  const good = goodValue(v, goal, levels);
  if (goal.every_days !== null) {
    // Half way to the next time. Its line says a date, so it is around today.
    const last = addDays(today, -Math.floor(goal.every_days / 2));
    put(last, good);
    return { day: today, from: last, log };
  }
  if (judgedOver(goal) === 'day') {
    // One of the week's days it asks for, the middle one: the days before were met, and this one is on its way.
    const asked = eachDay(...weekOf(DAY)).filter((day) => isDue(goal, day));
    const day = asked[Math.floor(asked.length / 2)] ?? DAY;
    for (const d of asked) if (d < day) put(d, good);
    put(day, v.type === 'number' ? onItsWay(v, goal, good) : good);
    return { day, from: addDays(day, -7), log };
  }
  const { start, end } = periodOf(DAY, goal.period);
  const over = eachDay(start, addDays(DAY, -1));
  const share = over.length / (daysFrom(start, end) + 1);
  const limit = goal.days_count === null ? goal.direction === 'at_most' : goal.days_limit === 'at_most';
  // A little ahead of the days gone by, or behind them for a limit, in tenths: 50 of 100 min on a Thursday.
  const pace = (limit ? Math.floor(share * 10) : Math.ceil(share * 10)) / 10;
  if (goal.days_count !== null) {
    const met = Math.min(over.length, Math.round(goal.days_count * share), limit ? goal.days_count - 1 : Infinity);
    const bad = badValue(v, goal, levels, good);
    over.forEach((day, i) => put(day, i < met ? good : bad));
  } else if (goal.measure === 'total') {
    const middle = goal.direction === 'between' ? (goal.target! + goal.target_high!) / 2 : goal.target!;
    let left = stepped(v, middle * pace, limit ? Math.floor : Math.ceil);
    for (const day of over) {
      const n = Math.min(left, v.max ?? left);
      put(day, near(v, n));
      left -= n;
    }
  } else for (const day of over) put(day, good);
  return { day: DAY, from: start, log };
}

const weekOf = (day: Day): [Day, Day] => {
  const { start, end } = periodOf(day, 'week');
  return [start, end];
};

// ------------------------------------------------------------ the values

/** `x` on the metric's step: the nearest one, or the one above or below. */
function stepped(v: MetricVersionRow, x: number, round: (n: number) => number = Math.round): number {
  const step = (v.input === 'increment' ? v.increment : v.step) ?? (v.decimals === null ? 0 : 10 ** -v.decimals);
  const from = v.input === 'increment' ? 0 : (v.min ?? 0);
  const n = step > 0 ? from + round(Math.round(((x - from) / step) * 1e6) / 1e6) * step : x;
  return Math.round(n * 1e6) / 1e6;
}

/** `x` as the metric could have it logged: on its step, and within its limits. */
const near = (v: MetricVersionRow, x: number): number =>
  Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, stepped(v, x)));

/** A value that meets the goal's condition: its number itself, or the middle of its range. */
function goodValue(v: MetricVersionRow, goal: MetricGoalRow, levels: readonly MetricLevelRow[]): number {
  const target = goal.target!;
  if (v.type === 'bool') return 1;
  if (v.type === 'level') return levels.find((l) => l.score === target)?.score ?? levels[0]?.score ?? 0;
  if (goal.direction !== 'between') return target;
  const middle = near(v, (target + goal.target_high!) / 2);
  return meets(goal, middle) ? middle : target;
}

/** The nearest value that doesn't, for the days that don't count; null when any value does. */
function badValue(v: MetricVersionRow, goal: MetricGoalRow, levels: readonly MetricLevelRow[], good: number) {
  const some =
    v.type === 'bool'
      ? [0]
      : v.type === 'level'
        ? levels.map((l) => l.score)
        : [near(v, good / 2), near(v, good * 1.5 + 1), near(v, v.min ?? 0), near(v, v.max ?? good * 2 + 10)];
  const bad = some.filter((n) => !meets(goal, n));
  return bad.sort((a, b) => Math.abs(a - good) - Math.abs(b - good))[0] ?? null;
}

/** An amount still being added to: most of the way to a goal, or half of a limit. */
function onItsWay(v: MetricVersionRow, goal: MetricGoalRow, good: number): number {
  if (goal.direction === 'at_least') return near(v, goal.target! * 0.75);
  const half = near(v, goal.target! * 0.5);
  return goal.direction === 'at_most' && meets(goal, half) ? half : good;
}

/** A day's value as it is logged: a level by its id, a +1 as one tap. */
function entryOf(v: MetricVersionRow, levels: readonly MetricLevelRow[], n: number): DayLog {
  if (v.type === 'number' && v.input === 'increment') return { taps: [{ amount: n, version_id: v.id }] };
  const level = v.type === 'level' ? levels.find((l) => l.score === n) : undefined;
  const value: LoggedValue = { value: level ? null : n, level_id: level?.id ?? null, version_id: v.id };
  return { value };
}
