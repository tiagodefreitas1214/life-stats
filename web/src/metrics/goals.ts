// Judging a goal (ADR 0015 and the spec's Clarifications): the seven kinds, which days, the ideal target, and each
// period judged by the goal in force on its last day, or on today for the period still open. "None at all" is in
// slips.ts. A period is met, missed, undecided (a required day left unanswered could still change it), open (still
// running, nothing decided yet) or none (nothing to judge). What is counted with a goal is only what was judged in its
// unit since that unit last changed (inGoalUnit).
import { isGoal } from '../model/read';
import type { Day, GoalPeriod, MetricGoalRow, MetricVersionRow } from '../model/types';
import { addDays, daysFrom, eachDay, periodOf, weekdayBit, type WeekStart } from './calendar';
import { firstDay, goalOn, sameMeasurement, versionOn, type MetricDef } from './defs';
import type { Reading } from './reading';
import { convert } from './scale';

export type Verdict = 'met' | 'missed' | 'undecided' | 'open' | 'none';

export interface Judged {
  /** The days judged together: one day, a week, a month, a year, or the days up to an "every N days" due day. */
  start: Day;
  end: Day;
  goal: MetricGoalRow;
  verdict: Verdict;
  /** True when the ideal target was reached too (only ever with 'met'). */
  ideal: boolean;
  /** The day's value, the total, the average, or the number of days that met the condition. */
  value: number | null;
  /** True when some of its days weren't judged: before the first day, paused, or measured another way. */
  partial: boolean;
}

/** The goal kinds of the spec's table, as a goal row fills them in. */
export type GoalKind = 'reach' | 'under' | 'between' | 'total' | 'average' | 'days' | 'none';
/** Which days a daily goal asks for. */
export type WhichDays = 'every' | 'weekdays' | 'every_n';

export function goalKind(g: MetricGoalRow): GoalKind {
  if (g.direction === 'none') return 'none';
  if (g.measure !== 'day') return g.measure;
  if (g.days_count !== null) return 'days';
  return g.direction === 'at_least' ? 'reach' : g.direction === 'at_most' ? 'under' : 'between';
}

export const whichDays = (g: MetricGoalRow): WhichDays =>
  g.every_days !== null ? 'every_n' : g.weekdays !== null ? 'weekdays' : 'every';

/** The period a goal is judged over: a day for daily goals (every day, set weekdays) and for "every N days" checks. */
export const judgedOver = (g: MetricGoalRow): GoalPeriod =>
  g.measure === 'day' && g.days_count === null ? 'day' : g.period;

/**
 * What a goal's results count: days, weeks, months or years, the times of "every N days" (a new N is a new unit), or
 * the days of "none at all", which slips.ts counts its own way.
 */
export const goalUnit = (g: MetricGoalRow): string =>
  g.direction === 'none' ? 'none' : g.every_days !== null ? 'every ' + g.every_days : judgedOver(g);

/**
 * The day the goal in force on `day` last changed unit: the start of the goals before it, back to the first one that
 * counted in another unit. A change of target alone keeps the unit; a stretch with no goal neither keeps nor changes
 * it. Null when there is no goal on `day`.
 */
export function unitSince(def: MetricDef, day: Day): Day | null {
  const goal = goalOn(def, day);
  if (!goal) return null;
  const unit = goalUnit(goal);
  const earlier = def.goals
    .filter((g) => g.deleted_at === null && g.valid_from < goal.valid_from && isGoal(g))
    .sort((a, b) => (a.valid_from > b.valid_from ? -1 : a.valid_from < b.valid_from ? 1 : 0));
  let since = goal.valid_from;
  for (const g of earlier) {
    if (goalUnit(g) !== unit) break;
    since = g.valid_from;
  }
  return since;
}

/**
 * The results that count with the goal in force on `day` (a range's last day, or today), oldest first: those in its
 * unit since that unit last changed. "1 a day" until November and "20 a week" since are never counted together, and
 * a streak starts again when the unit changes. No stored row changes: the results before stay as they were judged.
 */
export function inGoalUnit<J extends Pick<Judged, 'end' | 'goal'>>(
  def: MetricDef,
  results: readonly J[],
  day: Day,
): J[] {
  const goal = goalOn(def, day);
  const since = unitSince(def, day);
  if (!goal || since === null) return [];
  const unit = goalUnit(goal);
  return results.filter((j) => j.end >= since && goalUnit(j.goal) === unit);
}

const EPSILON = 1e-9;

/** True when `n` meets the goal's daily condition or its total or average: at least, at most, or between. */
export function meets(g: MetricGoalRow, n: number): boolean {
  const target = g.target ?? 0;
  if (g.direction === 'at_least') return n >= target - EPSILON;
  if (g.direction === 'at_most') return n <= target + EPSILON;
  if (g.direction === 'between') return n >= target - EPSILON && n <= (g.target_high ?? target) + EPSILON;
  return false;
}

/** True when `n` reaches the ideal target, beyond the goal in its direction; never for a goal without one. */
function reachesIdeal(g: MetricGoalRow, n: number, limit: 'at_least' | 'at_most' | null): boolean {
  if (g.ideal === null) return false;
  const direction = limit ?? g.direction;
  return direction === 'at_most' ? n <= g.ideal + EPSILON : n >= g.ideal - EPSILON;
}

/**
 * The number a reading is judged by against a goal made for `ref`: a rating on another range by its percentage; null
 * when it doesn't count (nothing counted, or a value of another type or unit: a goal belongs to its measurement).
 */
export function goalValue(r: Reading, ref: MetricVersionRow): number | null {
  if (!r.counts || r.value === null || !r.version || !sameMeasurement(r.version, ref)) return null;
  return ref.type === 'scale' ? convert(r.value, r.version, ref) : r.value;
}

/** True when the goal asks for `day`: every day, or one of its weekdays. */
export const isDue = (g: MetricGoalRow, day: Day): boolean =>
  g.weekdays === null || (g.weekdays & weekdayBit(day)) !== 0;

/**
 * Every day and period of `readings` that a goal judges, oldest first: daily goals day by day, the rest over their
 * week, month or year, "every N days" by each time it was due. `readings` run without a gap, from the metric's
 * first day or earlier (a period that starts before them is partial), to today or later.
 */
export function judgeGoal(def: MetricDef, readings: readonly Reading[], today: Day, weekStart: WeekStart): Judged[] {
  const first = firstDay(def);
  if (readings.length === 0 || first === null) return [];
  const byDay = new Map(readings.map((r) => [r.day, r]));
  const from = readings[0]!.day;
  const to = readings.at(-1)!.day;
  const out: Judged[] = [];
  for (const period of ['day', 'week', 'month', 'year'] as const) {
    for (let start = periodOf(from, period, weekStart).start; start <= to;) {
      const { end } = periodOf(start, period, weekStart);
      const judgeDay = end < today ? end : today < start ? start : today;
      const goal = goalOn(def, judgeDay);
      if (goal && goal.direction !== 'none' && goal.every_days === null && judgedOver(goal) === period) {
        const judged =
          period === 'day'
            ? judgeOneDay(def, first, goal, byDay.get(start), today)
            : judgePeriod(def, first, goal, { start, end, judgeDay }, byDay, today);
        if (judged) out.push(judged);
      }
      start = addDays(end, 1);
    }
  }
  out.push(...judgeEveryDays(def, readings, today));
  return out.sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0));
}

/** One day of a daily goal ("at least 2 L a day", set weekdays); null on a day it doesn't ask for. */
function judgeOneDay(
  def: MetricDef,
  first: Day,
  goal: MetricGoalRow,
  r: Reading | undefined,
  today: Day,
): Judged | null {
  if (!r || !isDue(goal, r.day) || r.day < first) return null;
  const at = (verdict: Verdict, value: number | null = null, ideal = false): Judged => ({
    start: r.day,
    end: r.day,
    goal,
    verdict,
    ideal,
    value,
    partial: false,
  });
  if (r.kind === 'later') return null;
  // A paused day neither adds nor breaks, even with a value logged on it (step 5.11a).
  if (r.paused) return at('none');
  if (r.kind === 'unanswered') return at(r.day < today ? 'undecided' : 'open');
  if (r.kind === 'default' && !r.counts) return at('open');
  const ref = versionOn(def, r.day);
  const n = ref && goalValue(r, ref);
  if (n === null) return at('none');
  return meets(goal, n) ? at('met', n, reachesIdeal(goal, n, null)) : at('missed', n);
}

/**
 * A week, month or year of a total, an average or a number of days. Only the days measured like the one it is
 * judged on count; with other days in it (the first period, a pause, a change of type or unit) it counts only if
 * met. A value logged on a paused day counts toward it, and the period still counts only if met. A required day left unanswered makes it undecided only when that day could still change the result
 * (reading 4).
 */
function judgePeriod(
  def: MetricDef,
  first: Day,
  goal: MetricGoalRow,
  { start, end, judgeDay }: { start: Day; end: Day; judgeDay: Day },
  byDay: ReadonlyMap<Day, Reading>,
  today: Day,
): Judged | null {
  const ref = versionOn(def, judgeDay);
  if (!ref) return null;
  let partial = false;
  let met = 0;
  let total = 0;
  let counted = 0;
  /** Days that could still be answered: unanswered ones, and those still to come in a period not over. */
  let open = 0;
  for (const day of eachDay(start, end)) {
    const r = byDay.get(day);
    if (day > today) {
      open++;
      continue;
    }
    const inForce = versionOn(def, day);
    if (!r || day < first || r.kind === 'before' || !inForce || !sameMeasurement(inForce, ref) || r.kind === 'paused') {
      partial = true;
      continue;
    }
    // A value logged on a paused day still counts toward its period, which then counts only if met (step 5.11a).
    if (r.paused) partial = true;
    if (r.kind === 'unanswered' || (r.kind === 'default' && !r.counts)) {
      open++;
      continue;
    }
    const n = goalValue(r, ref);
    if (n === null) continue;
    counted++;
    total += n;
    if (meets(goal, n)) met++;
  }
  const over = end < today;
  const kind = goalKind(goal);
  let verdict: Verdict;
  let value: number | null;
  let ideal: boolean;
  /** Not decided yet: undecided once the period is over, open while it runs. */
  const pending: Verdict = over ? 'undecided' : 'open';
  if (kind === 'days') {
    // A number of days: certain as soon as the days still open can't change it. A month shorter than the number
    // asked for needs all its days (reading 7).
    const need = Math.min(goal.days_count!, daysFrom(start, end) + 1);
    value = met;
    if (goal.days_limit === 'at_most') {
      verdict = met > need ? 'missed' : met + open <= need ? 'met' : pending;
      ideal = verdict === 'met' && reachesIdeal(goal, met + open, 'at_most');
    } else {
      verdict = met >= need ? 'met' : met + open < need ? 'missed' : pending;
      ideal = verdict === 'met' && reachesIdeal(goal, met, 'at_least');
    }
  } else if (kind === 'total') {
    // A total only grows: reached is met, over the top is missed, the rest waits for the period's end.
    value = total;
    const top =
      goal.direction === 'at_least' ? Infinity : goal.direction === 'between' ? goal.target_high! : goal.target!;
    if (goal.direction === 'at_least' && meets(goal, total)) verdict = 'met';
    else if (total > top + EPSILON) verdict = 'missed';
    else if (!over || open > 0) verdict = pending;
    else verdict = meets(goal, total) ? 'met' : 'missed';
    ideal = verdict === 'met' && reachesIdeal(goal, total, null);
  } else {
    // An average can move either way until the period is over and every day in it answered.
    value = counted > 0 ? total / counted : null;
    if (!over || open > 0) verdict = pending;
    else if (value === null) verdict = 'none';
    else verdict = meets(goal, value) ? 'met' : 'missed';
    ideal = verdict === 'met' && value !== null && reachesIdeal(goal, value, null);
  }
  if (partial && (verdict === 'missed' || verdict === 'undecided')) verdict = 'none';
  return { start, end, goal, verdict, ideal, value, partial };
}

/**
 * "Every N days" (reading 5): the next one is due on the Nth day after the last time it was done, paused and skipped
 * days not counted (a paused day's value neither). Done by then is met, one result per time; a due day that passes without it is missed, or
 * undecided while a required day before it is unanswered; the time still running is open. The first time counts,
 * like any first period, only once it is done.
 */
export function judgeEveryDays(def: MetricDef, readings: readonly Reading[], today: Day): Judged[] {
  const out: Judged[] = [];
  const first = firstDay(def);
  if (first === null) return out;
  let goal: MetricGoalRow | null = null;
  /** The day after the last time it was done, or null before the first time. */
  let since: Day | null = null;
  let counted = 0;
  let unanswered = 0;
  let late = false;
  for (const r of readings) {
    if (r.day < first || r.day > today) continue;
    const g = goalOn(def, r.day);
    if (!g || g.every_days === null) {
      goal = null;
      continue;
    }
    if (goal?.id !== g.id) {
      // A new goal starts its own clock.
      [goal, since, counted, unanswered, late] = [g, null, 0, 0, false];
    }
    const ref = versionOn(def, r.day);
    const n = ref && goalValue(r, ref);
    // A paused day is left out, even with a value logged on it: it neither counts toward the due day nor resets it.
    const done = !r.paused && n !== null && meets(g, n);
    const countable = !r.paused && r.kind !== 'skipped';
    if (countable) counted++;
    if (r.kind === 'unanswered' && r.day < today) unanswered++;
    if (done) {
      if (!late) {
        out.push({
          start: since ?? r.day,
          end: r.day,
          goal: g,
          verdict: 'met',
          ideal: false,
          value: n,
          partial: false,
        });
      }
      [since, counted, unanswered, late] = [addDays(r.day, 1), 0, 0, false];
      continue;
    }
    if (since !== null && !late && countable && counted >= g.every_days) {
      // The due day has passed without it: late until the next time it is done.
      const verdict = unanswered > 0 ? 'undecided' : r.day < today ? 'missed' : 'open';
      if (verdict !== 'open') {
        out.push({ start: since, end: r.day, goal: g, verdict, ideal: false, value: null, partial: false });
        late = true;
      }
    }
  }
  if (goal && since !== null && !late) {
    const due = addDays(today, Math.max(0, goal.every_days! - counted));
    out.push({ start: since, end: due, goal, verdict: 'open', ideal: false, value: null, partial: false });
  }
  return out;
}
