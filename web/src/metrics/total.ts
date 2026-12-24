// A calendar month, or anything as long, judged by its total (ADR 0022; docs/specs/design.md, "A period that is over,
// in Stats"), with no DOM: what the range reached against what its goal asks over the whole weeks, months or days that
// fit in it, however it was spread. It is Stats' own view. It reads the judgements of goals.ts and changes none of
// them: each day and each week is still judged alone, and streaks and records read only that.
//
// Two rules keep it fair to whoever meets every period of the goal: a range whose periods were all met is met,
// whatever the sum says, and one with no finished period missed is never below its goal, only not judged yet.
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { daysFrom, periodOf } from './calendar';
import { segmentOf, versionOn, type MetricDef } from './defs';
import { goalKind, goalUnit, goalValue, judgedOver, meets, type Judged } from './goals';
import type { Reading } from './reading';
import { isLimit } from './ring';

/** The app's own numbers here: the same for every goal, and in this one place. */
export const TOTAL = {
  /** Half of what was asked or less is far below the goal. */
  far: 0.5,
  /** A limit passed by half of it or more is far over it. */
  farOver: 0.5,
} as const;

const WEEK = 7;
/** The days of the shortest month: a range as long is read as a month is. */
const SHORTEST_MONTH = 28;

/**
 * True for a range judged by its total: a whole calendar month, its days so far, or any range at least as long. Up to a
 * week, a month's first days too, every day and week is judged alone, and so is a part of a month. `start` is where
 * the data starts: nothing is before it, so a month cut there is whole.
 */
export function isJudgedByTotal(from: Day, to: Day, today: Day, start: Day | null): boolean {
  const days = daysFrom(from, to) + 1;
  if (days >= SHORTEST_MONTH) return true;
  const month = periodOf(to, 'month');
  return (
    days > WEEK && from >= month.start && (from === month.start || from === start) && (to === month.end || to === today)
  );
}

/** How a range stands against what its goal asked of it. */
export type TotalState = 'ideal' | 'met' | 'below' | 'far';

export interface RangeTotal {
  /** What is compared: a total, a number of days, or an average. */
  measure: 'total' | 'days' | 'average';
  /** A limit to stay under. */
  limit: boolean;
  /** Null when it isn't judged. */
  state: TotalState | null;
  /** True while a period of the goal that touches the range isn't over: "not judged yet". */
  running: boolean;
  /** What it reached, as the version given measures it; null with nothing that counts. */
  value: number | null;
  /** What the goal asks of it; null when not one whole period of the goal fits in its days. */
  asked: number | null;
  /** The ideal, added up the same way; null without one. */
  ideal: number | null;
  /** How many days an average comes from. */
  days: number;
  /** The whole months or years it adds up, for a goal by month or year; null for the others, which add every day. */
  whole: number | null;
  /** The required days nobody answered: they aren't asked for. */
  unanswered: number;
  /** The goal's own periods in it, each judged alone. */
  periods: readonly Judged[];
}

/** One day of the range as the goal of its period reads it. */
interface DayIn {
  goal: MetricGoalRow;
  ref: MetricVersionRow;
  /** Null with nothing that counts. */
  n: number | null;
  /** False for a value logged on a paused day: it adds, and the day asks for nothing. */
  asks: boolean;
  /** Today isn't over: it never makes anybody late. */
  over: boolean;
}

const EPSILON = 1e-9;
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** A rating by its place in its range, from 0 to 1, so two ranges compare; any other value as it is. */
const placeOf = (v: MetricVersionRow, n: number): number =>
  v.type === 'scale' ? (n - (v.min ?? 0)) / ((v.max ?? 1) - (v.min ?? 0)) : n;
const fromPlace = (v: MetricVersionRow, n: number): number =>
  v.type === 'scale' ? (v.min ?? 0) + n * ((v.max ?? 1) - (v.min ?? 0)) : n;

/** What a goal asks, and which way: a goal that changes it starts afresh, while a new number alone doesn't. */
const ruleOf = (g: MetricGoalRow): string => [goalUnit(g), goalKind(g), g.direction, g.days_limit].join('|');

/** The goal's periods under the rule in force at the range's end, since it, or the way of measuring, last changed. */
function sinceRule(
  def: MetricDef,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  periods: readonly Judged[],
): Judged[] {
  const run = segmentOf(def, version);
  const rule = ruleOf(goal);
  const same = (j: Judged) => ruleOf(j.goal) === rule && (!run || j.end >= run.from);
  let end = periods.length;
  while (end > 0 && !same(periods[end - 1]!)) end--; // judged by a goal that came after the range
  let start = end;
  while (start > 0 && same(periods[start - 1]!)) start--;
  return periods.slice(start, end);
}

/** Where a range stands, from `low`, the least a day can be. A goal that asks for nothing is amber at most. */
function standing(limit: boolean, value: number, asked: number, ideal: number | null, low: number): TotalState {
  const reaches = (n: number) => (limit ? value <= n + EPSILON : value >= n - EPSILON);
  if (ideal !== null && reaches(ideal)) return 'ideal';
  if (reaches(asked)) return 'met';
  const [has, whole] = [value - low, asked - low];
  if (whole <= EPSILON) return 'below';
  const far = limit ? has >= whole * (1 + TOTAL.farOver) - EPSILON : has <= whole * TOTAL.far + EPSILON;
  return far ? 'far' : 'below';
}

/** What the range has, what is asked of it, and its ideal, before the two rules that keep it fair. */
type Compared = Pick<RangeTotal, 'measure' | 'value' | 'asked' | 'ideal' | 'days' | 'whole'> & { low: number };

/** How many of the goal's own weeks fit in the days asked for, by the goal of each: up for a limit, down to reach. */
function weeksOf(days: readonly DayIn[], limit: boolean): { goal: MetricGoalRow; units: number }[] {
  const by = new Map<string, { goal: MetricGoalRow; units: number }>();
  for (const d of days) {
    if (!d.asks || !(limit || d.over)) continue;
    const at = by.get(d.goal.id) ?? { goal: d.goal, units: 0 };
    at.units++;
    by.set(d.goal.id, at);
  }
  const all = [...by.values()];
  if (sum(all.map((x) => x.units)) < WEEK) return [];
  return all.map(({ goal, units }) => ({ goal, units: limit ? Math.ceil(units / WEEK) : Math.floor(units / WEEK) }));
}

/** An average: of its values against its goals, each day's own. To reach, today counts only when it helps. */
function averageIn(days: readonly DayIn[], limit: boolean, judged: boolean, hasIdeal: boolean): Compared {
  const of = (list: readonly DayIn[], read: (d: DayIn) => number) => sum(list.map(read)) / list.length;
  const all = days.filter((d) => d.n !== null);
  const over = all.filter((d) => d.over);
  const value = (list: readonly DayIn[]) => of(list, (d) => placeOf(d.ref, d.n!));
  const target = (list: readonly DayIn[]) => of(list, (d) => placeOf(d.ref, d.goal.target!));
  const helps = !over.length || value(all) - target(all) >= value(over) - target(over);
  const used = limit || helps ? all : over;
  const none = !used.length;
  const last = used.at(-1);
  return {
    measure: 'average',
    value: none ? null : value(used),
    asked: none || !judged ? null : target(used),
    ideal: none || !hasIdeal ? null : of(used, (d) => placeOf(d.ref, d.goal.ideal ?? d.goal.target!)),
    days: used.length,
    whole: null,
    low: last && last.ref.type !== 'scale' ? (last.ref.min ?? 0) : 0,
  };
}

/** A daily goal: a yes or no, or a level, by the days that met it; an amount or a rating by its average. */
function dailyIn(days: readonly DayIn[], periods: readonly Judged[], goal: MetricGoalRow): Compared {
  const type = days[0]?.ref.type;
  const under = goal.direction === 'at_most';
  if (type === 'number' || type === 'scale') return averageIn(days, under, true, goal.ideal !== null);
  // Today counts once it is met, or, for a limit, passed.
  const asked = days.filter((d) => d.over || under || meets(d.goal, d.n!)).length;
  const ideals = periods.filter((j) => j.verdict === 'met' && j.ideal).length;
  return {
    measure: 'days',
    value: days.filter((d) => meets(d.goal, d.n!)).length,
    asked: asked || null,
    // The ideal asks every one of those days for itself.
    ideal: goal.ideal !== null && ideals >= asked ? asked : null,
    days: 0,
    whole: null,
    low: 0,
  };
}

/** True when today's answer can't stop counting as one of the days: an amount "at most 30 min" can still grow. */
const isCertain = (d: DayIn): boolean => d.over || d.goal.direction === 'at_least' || d.ref.type !== 'number';

/** A total, an average or a number of days, over the whole weeks, months or years of the goal. */
function periodsIn(days: readonly DayIn[], whole: readonly Judged[] | null, goal: MetricGoalRow): Compared {
  const kind = goalKind(goal);
  const limit = isLimit(goal);
  const units = whole
    ? whole.map((j) => ({ goal: j.goal, units: 1, days: daysFrom(j.start, j.end) + 1 }))
    : weeksOf(days, limit).map((u) => ({ ...u, days: WEEK }));
  const fits = units.some((u) => u.units > 0);
  if (kind === 'average') return { ...averageIn(days, limit, fits, goal.ideal !== null), whole: whole?.length ?? null };
  /** A month shorter than the number of days asked for needs all its days, as goals.ts has it. */
  const most = (u: { days: number }) => (kind === 'days' ? u.days : Infinity);
  const added = (read: (g: MetricGoalRow) => number) =>
    sum(units.map((u) => u.units * Math.min(read(u.goal), most(u))));
  const target = (g: MetricGoalRow) => (kind === 'days' ? g.days_count! : g.target!);
  const worth = (d: DayIn) => (kind === 'total' ? d.n! : meets(d.goal, d.n!) ? 1 : 0);
  const has = days.filter((d) => d.n !== null && (kind === 'total' || !limit || isCertain(d)));
  const all = sum(has.map(worth));
  return {
    measure: kind === 'total' ? 'total' : 'days',
    // What was taken off today doesn't make a total to reach late either.
    value:
      has.length || kind === 'days' ? (limit ? all : Math.max(all, sum(has.filter((d) => d.over).map(worth)))) : null,
    asked: fits ? added(target) : null,
    ideal: fits && goal.ideal !== null ? added((g) => g.ideal ?? target(g)) : null,
    days: 0,
    whole: whole?.length ?? null,
    low: 0,
  };
}

/** The range to judge: its days, its goal at the end, and what the store keeps of the metric. */
export interface RangeOf {
  def: MetricDef;
  from: Day;
  to: Day;
  today: Day;
  /** The goal in force on the range's last day (or today), and the version its numbers are in. */
  goal: MetricGoalRow;
  version: MetricVersionRow;
  /** The goal's periods that touch the range, in its unit, oldest first. */
  periods: readonly Judged[];
  /** The metric's readings from `from` to `to`. */
  readings: readonly Reading[];
}

/** A range by its total. Only for a goal that adds up: not "stay between", "every N days" or "none at all". */
export function totalOver({ def, from, to, today, goal, version, periods: touching, readings }: RangeOf): RangeTotal {
  const periods = sinceRule(def, goal, version, touching);
  const unit = judgedOver(goal);
  // A goal by month or year adds up only what is inside its whole ones: over, and not broken by a first day or a pause.
  const whole =
    unit === 'month' || unit === 'year'
      ? periods.filter(
          (j) =>
            j.start >= from &&
            j.end <= to &&
            j.end < today &&
            !j.partial &&
            (j.verdict === 'met' || j.verdict === 'missed'),
        )
      : null;
  const added = new Set(whole ?? periods);
  const days: DayIn[] = [];
  let unanswered = 0;
  const first = readings[0]?.day;
  for (const j of periods) {
    if (!first) break;
    const ref = versionOn(def, j.end < today ? j.end : today);
    if (!ref) continue;
    const until = j.end < to ? j.end : to;
    for (let i = Math.max(0, daysFrom(first, j.start)); i < readings.length && readings[i]!.day <= until; i++) {
      const r = readings[i]!;
      const over = r.day < today;
      if (r.kind === 'unanswered' && over) unanswered++;
      if (!added.has(j) || ['before', 'later', 'paused', 'skipped', 'unanswered'].includes(r.kind)) continue;
      const n = goalValue(r, ref);
      if (unit === 'day' ? j.verdict !== 'met' && j.verdict !== 'missed' : r.paused && n === null) continue;
      days.push({ goal: j.goal, ref, n, asks: !r.paused, over });
    }
  }
  const at = unit === 'day' ? dailyIn(days, periods, goal) : periodsIn(days, whole, goal);
  const { measure, value, asked, ideal, low } = at;
  const daysMet = unit === 'day' && measure === 'days';
  const limit = !daysMet && isLimit(goal);

  const judged = periods.filter((j) => j.verdict !== 'none');
  const every = (is: (j: Judged) => boolean) => judged.length > 0 && judged.every(is);
  let state = value === null || asked === null ? null : standing(limit, value, asked, ideal, low);
  if (state !== 'ideal' && every((j) => j.verdict === 'met')) state = every((j) => j.ideal) ? 'ideal' : 'met';
  const missed = judged.some((j) => j.verdict === 'missed' && j.end < today);
  if ((state === 'below' || state === 'far') && !missed) state = null;
  const shown = (n: number | null) => (n === null ? null : measure === 'average' ? fromPlace(version, n) : n);
  return {
    measure,
    limit,
    state,
    running: periods.some((j) => j.end >= today),
    value: shown(value),
    asked: shown(asked),
    ideal: daysMet ? null : shown(ideal),
    days: at.days,
    whole: at.whole,
    unanswered,
    periods,
  };
}
