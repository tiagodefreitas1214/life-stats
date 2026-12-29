// A calendar month, or anything as long, judged by its total (ADR 0022; docs/specs/design/judging.md, "A period that is
// over, in Stats"), with no DOM: what the range reached against what its goal asks over the whole weeks, months or days
// that fit in it, however it was spread. Two dates picked by hand add up every day in them, and their goal is worked
// out for that many days (ADR 0024; design/judging.md, "Two picked dates"). It is Stats' own view. It reads the
// judgements of goals.ts and changes none of them: each day and each week is still judged alone, and streaks and
// records read only that.
//
// Two rules keep it fair to whoever meets every period of the goal: a range whose periods were all met is met,
// whatever the sum says, and one with no finished period missed is never below its goal, only not judged yet.
import type { Day, GoalPeriod, MetricGoalRow, MetricVersionRow } from '../model/types';
import { addDays, daysFrom, eachDay, periodOf } from './calendar';
import { firstDay, pausedOn, segmentOf, versionOn, type MetricDef } from './defs';
import { goalKind, goalUnit, goalValue, isDue, judgedOver, meets, type Judged } from './goals';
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

/** True for two picked dates judged by their number of days; up to a week, each day and week is judged alone, as ever. */
export const isJudgedByDays = (from: Day, to: Day): boolean => daysFrom(from, to) >= WEEK;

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
  /** The weeks that what is asked is made of, for a goal by week that adds up; null for the others. */
  weeks: number | null;
  /** The required days nobody answered: they aren't asked for. */
  unanswered: number;
  /**
   * The rule that decided against the sum: every period was met, or none that is over was missed. Null when the sum says
   * the same.
   */
  rule: 'every' | 'none missed' | null;
  /**
   * The goal's own periods in it, each judged alone. When they decide by themselves, those that two picked dates only
   * touch in part and that missed are left out: they aren't judged by a few of their days.
   */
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
  /** How many days its whole period has: 7, 28 to 31, 365 or 366. */
  of: number;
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
type Compared = Pick<RangeTotal, 'measure' | 'value' | 'asked' | 'ideal' | 'days' | 'whole' | 'weeks'> & {
  low: number;
};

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
    weeks: null,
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
    weeks: null,
    low: 0,
  };
}

/** True when today's answer can't stop counting as one of the days: an amount "at most 30 min" can still grow. */
const isCertain = (d: DayIn): boolean => d.over || d.goal.direction === 'at_least' || d.ref.type !== 'number';

/** What a goal by week, month or year asks of some days. */
interface Asking {
  /** False when it asks nothing of them. */
  fits: boolean;
  /** What it asks, or its ideal, with that number of each goal read by `read`; null when no number says it. */
  added: (read: (g: MetricGoalRow) => number) => number | null;
  /** The whole weeks it is made of; null for the others. */
  weeks: number | null;
}

/** A month shorter than the number of days asked for needs all its days, as goals.ts has it. */
const atMost = (goal: MetricGoalRow, n: number, days: number): number =>
  goalKind(goal) === 'days' ? Math.min(n, days) : n;

/** The whole weeks that fit in the days, or the whole months or years. */
function askedOfWhole(days: readonly DayIn[], whole: readonly Judged[] | null, goal: MetricGoalRow): Asking {
  const units = whole
    ? whole.map((j) => ({ goal: j.goal, units: 1, days: daysFrom(j.start, j.end) + 1 }))
    : weeksOf(days, isLimit(goal)).map((u) => ({ ...u, days: WEEK }));
  const fits = units.some((u) => u.units > 0);
  return {
    fits,
    added: (read) => (fits ? sum(units.map((u) => u.units * atMost(u.goal, read(u.goal), u.days))) : null),
    weeks: !whole && fits ? sum(units.map((u) => u.units)) : null,
  };
}

/**
 * A number as the page writes it, so what it says is asked is what decides: a time to the minute, anything else with its
 * own decimals and at least one, and from 1,000 on whole.
 */
function asShown(v: MetricVersionRow, n: number): number {
  if (v.time_format === 'hm') return Math.round(n * 60) / 60;
  const k = 10 ** Math.max(1, v.decimals ?? 1);
  const shown = Math.round(n * k + EPSILON) / k;
  return Math.abs(shown) >= 1000 ? Math.round(shown) : shown;
}

/**
 * Two picked dates: of each day that counts, its share of its own week, month or year, added up first and rounded once.
 * A number of days goes to the nearest whole one, a half up. So few days that it comes to 0 have no number: "0 of 0"
 * says nothing, and a limit of 0 isn't what was asked. Today asks for nothing yet, but for a limit, which it can pass.
 */
function askedOfDays(days: readonly DayIn[], goal: MetricGoalRow, version: MetricVersionRow): Asking {
  const asking = days.filter((d) => d.asks && (isLimit(goal) || d.over));
  return {
    fits: asking.length > 0,
    added: (read) => {
      if (!asking.length) return null;
      const all = sum(asking.map((d) => atMost(d.goal, read(d.goal), d.of) / d.of));
      const shown = goalKind(goal) === 'days' ? Math.round(all + EPSILON) : asShown(version, all);
      return shown === 0 && Math.abs(all) > EPSILON ? null : shown;
    },
    weeks: null,
  };
}

/** What a goal by week, month or year asks for, and its ideal. */
const targetOf = (g: MetricGoalRow): number => (goalKind(g) === 'days' ? g.days_count! : g.target!);
const idealOf = (g: MetricGoalRow): number => g.ideal ?? targetOf(g);

/** A total, an average or a number of days, against what is asked of them. */
function periodsIn(days: readonly DayIn[], whole: number | null, goal: MetricGoalRow, asking: Asking): Compared {
  const kind = goalKind(goal);
  const limit = isLimit(goal);
  if (kind === 'average') return { ...averageIn(days, limit, asking.fits, goal.ideal !== null), whole };
  const worth = (d: DayIn) => (kind === 'total' ? d.n! : meets(d.goal, d.n!) ? 1 : 0);
  const has = days.filter((d) => d.n !== null && (kind === 'total' || !limit || isCertain(d)));
  const all = sum(has.map(worth));
  return {
    measure: kind === 'total' ? 'total' : 'days',
    // What was taken off today doesn't make a total to reach late either.
    value:
      has.length || kind === 'days' ? (limit ? all : Math.max(all, sum(has.filter((d) => d.over).map(worth)))) : null,
    asked: asking.added(targetOf),
    ideal: goal.ideal === null ? null : asking.added(idealOf),
    days: 0,
    whole,
    weeks: asking.weeks,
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
  /** Two dates picked by hand, judged by how many days they are. */
  picked?: boolean;
}

/** A goal by month or year adds up only what is inside its whole ones. */
const byLongPeriod = (goal: MetricGoalRow): boolean => judgedOver(goal) === 'month' || judgedOver(goal) === 'year';

/** Over, and not broken by a first day, a pause or a day nobody answered. */
const isWhole = (j: Judged, today: Day): boolean =>
  j.end < today && !j.partial && (j.verdict === 'met' || j.verdict === 'missed');

/** The days of a range that count for its goal, each read by the goal of its own period. */
function daysIn(
  { def, to, today, goal, readings }: RangeOf,
  periods: readonly Judged[],
  added: ReadonlySet<Judged>,
): { days: DayIn[]; unanswered: number } {
  const unit = judgedOver(goal);
  const days: DayIn[] = [];
  let unanswered = 0;
  const first = readings[0]?.day;
  for (const j of periods) {
    if (!first) break;
    const ref = versionOn(def, j.end < today ? j.end : today);
    if (!ref) continue;
    const until = j.end < to ? j.end : to;
    const of = daysFrom(j.start, j.end) + 1;
    for (let i = Math.max(0, daysFrom(first, j.start)); i < readings.length && readings[i]!.day <= until; i++) {
      const r = readings[i]!;
      const over = r.day < today;
      if (r.kind === 'unanswered' && over) unanswered++;
      if (!added.has(j) || ['before', 'later', 'paused', 'skipped', 'unanswered'].includes(r.kind)) continue;
      const n = goalValue(r, ref);
      if (unit === 'day' ? j.verdict !== 'met' && j.verdict !== 'missed' : r.paused && n === null) continue;
      days.push({ goal: j.goal, ref, n, asks: !r.paused, over, of });
    }
  }
  return { days, unanswered };
}

/** A range by its total. Only for a goal that adds up: not "stay between", "every N days" or "none at all". */
export function totalOver(range: RangeOf): RangeTotal {
  const { def, from, to, today, goal, version, picked = false } = range;
  const touching = sinceRule(def, goal, version, range.periods);
  const unit = judgedOver(goal);
  const isInside = (j: Judged) => j.start >= from && j.end <= to;
  const whole = byLongPeriod(goal) && !picked ? touching.filter((j) => isInside(j) && isWhole(j, today)) : null;
  const { days, unanswered } = daysIn(range, touching, new Set(whole ?? touching));
  const asking = picked ? askedOfDays(days, goal, version) : askedOfWhole(days, whole, goal);
  const at = unit === 'day' ? dailyIn(days, touching, goal) : periodsIn(days, whole?.length ?? null, goal, asking);
  const { measure, asked, ideal, low } = at;
  // Judged against the number shown, so what was reached is read as it is shown too.
  const value = picked && measure === 'total' && at.value !== null ? asShown(version, at.value) : at.value;
  // Too few days for a number: the goal's own periods decide, and none is missed for a few of its days.
  const alone = picked && asked === null && unit !== 'day' && measure !== 'average';
  const periods = alone ? touching.filter((j) => j.verdict !== 'missed' || isInside(j)) : touching;
  const daysMet = unit === 'day' && measure === 'days';
  const limit = !daysMet && isLimit(goal);

  const judged = periods.filter(
    (j) => j.verdict !== 'none' && !(alone && (j.verdict === 'open' || j.verdict === 'undecided')),
  );
  const every = (is: (j: Judged) => boolean) => judged.length > 0 && judged.every(is);
  const bySum = value === null || asked === null ? null : standing(limit, value, asked, ideal, low);
  let state = bySum;
  if (state !== 'ideal' && every((j) => j.verdict === 'met')) state = every((j) => j.ideal) ? 'ideal' : 'met';
  const missed = judged.some((j) => j.verdict === 'missed' && j.end < today);
  if ((state === 'below' || state === 'far') && !missed) state = null;
  const rule = state === bySum ? null : state === null ? 'none missed' : 'every';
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
    weeks: at.weeks,
    unanswered,
    rule,
    periods,
  };
}

/** What a whole range asks, for the line of its goal on a chart that adds its days up. */
export interface AskedInAll {
  asked: number;
  /** The ideal, added up the same way; null without one. */
  ideal: number | null;
}

/**
 * A goal that asks something of all a metric adds up to: an amount ("5 h a week", "at most 2 a day", "7 km a day on
 * average"), or the days of a yes or no.
 */
function asksOfTheSum(goal: MetricGoalRow, version: MetricVersionRow): boolean {
  if (goal.every_days !== null || (goal.direction !== 'at_least' && goal.direction !== 'at_most')) return false;
  if (version.type === 'bool')
    return goal.direction === 'at_least' && (goalKind(goal) === 'days' || goalKind(goal) === 'reach');
  // Of set weekdays the app averages those days alone, and of a number of days it counts them: the sum has it all.
  return version.type === 'number' && goal.weekdays === null && goalKind(goal) !== 'days';
}

/**
 * What the whole of a range asks of a metric's sum, its days to come too: a daily or an average goal once for each day
 * that counts, a weekly one by the whole weeks they make, one by month or year by its own. `first` and `last` are the
 * days of the whole range, those before the data starts and after today too. In a range that is over it is the
 * `asked` of totalOver.
 *
 * Null where the sum isn't what the goal is judged by, so its line would say something else than the app: a goal of
 * another kind or longer than the range, a month broken by a pause in a year of monthly goals, or a rule or a way of
 * measuring that changed inside the range.
 */
export function askedInAll(range: RangeOf, first: Day, last: Day): AskedInAll | null {
  const { def, from, today, goal, version, readings, picked = false } = range;
  if (!asksOfTheSum(goal, version)) return null;
  const run = segmentOf(def, version);
  if (run && run.from > from && run.from > (firstDay(def) ?? from)) return null;

  const unit = judgedOver(goal);
  const touching = sinceRule(def, goal, version, range.periods);
  let periods = touching;
  if (byLongPeriod(goal) && !picked) {
    const inside = touching.filter((j) => j.start >= first && j.end <= last);
    // A range that is one period of the goal asks what the goal says, a first month too: reached, it is met.
    const alone = inside.length === 1 && inside[0]!.end === last && inside[0]!.start <= from;
    periods = alone ? inside : inside.filter((j) => (j.end < today ? isWhole(j, today) : !j.partial));
  }
  // Everything the chart adds up is in a period this goal judges.
  let p = 0;
  for (const r of readings) {
    if (!goalValue(r, version)) continue; // a 0 adds nothing
    while (p < periods.length && periods[p]!.end < r.day) p++;
    if (p === periods.length || periods[p]!.start > r.day) return null;
  }

  // Today asks what any day does, once: answered, as the days before it; not yet, as the ones to come.
  const { days } = daysIn(range, periods, new Set(periods));
  const counts = goalKind(goal) === 'days';
  // The ideal of a daily yes or no asks each day for itself: it is no sum.
  const none = goal.ideal === null || (version.type === 'bool' && !counts);
  if (picked && (counts || goalKind(goal) === 'total')) {
    // The very number that decides, so the line, the words and the sign agree.
    const { added } = askedOfDays(days, goal, version);
    const asked = added(targetOf);
    return asked === null ? null : { asked, ideal: none ? null : added(idealOf) };
  }
  const answered = days.some((d) => !d.over && d.n !== null);
  const asking = days.filter((d) => d.over || d.n !== null).map((d) => ({ ...d, over: true }));
  const skipped = readings.at(-1)?.kind === 'skipped';
  const coming = eachDay(first > today ? first : today, last).filter(
    (day) => !pausedOn(def, day) && (day > today || !(answered || skipped)),
  );

  let units: { goal: MetricGoalRow; units: number; days: number }[];
  if (goalKind(goal) !== 'total' && goalKind(goal) !== 'days') {
    // One of each day that counts: with a value, or still to come, in a period that can be whole.
    const whole = (day: Day) => picked || !byLongPeriod(goal) || fitsWhole(def, day, unit, today, last, periods);
    units = asking.filter((d) => d.n !== null).map((d) => ({ goal: d.goal, units: 1, days: 1 }));
    units.push(...coming.filter((day) => isDue(goal, day) && whole(day)).map(() => ({ goal, units: 1, days: 1 })));
  } else if (unit === 'week') {
    const more = coming.map((): DayIn => ({ goal, ref: version, n: null, asks: true, over: true, of: WEEK }));
    units = weeksOf([...asking, ...more], isLimit(goal)).map((u) => ({ ...u, days: WEEK }));
  } else {
    const one = (g: MetricGoalRow, start: Day, end: Day) => ({ goal: g, units: 1, days: daysFrom(start, end) + 1 });
    units = periods.map((j) => one(j.goal, j.start, j.end));
    const next = addDays(periodOf(today, unit).end, 1);
    for (let at = next > first ? next : first; at <= last; at = addDays(periodOf(at, unit).end, 1))
      if (fitsWhole(def, at, unit, today, last, periods)) units.push(one(goal, at, periodOf(at, unit).end));
  }
  if (!units.some((u) => u.units > 0)) return null;
  const added = (read: (g: MetricGoalRow) => number) =>
    sum(units.map((u) => u.units * atMost(u.goal, read(u.goal), u.days)));
  return { asked: added(targetOf), ideal: none ? null : added(idealOf) };
}

/** True for a day of the goal's month or year running now, where it counts, or of one to come that no pause breaks. */
function fitsWhole(
  def: MetricDef,
  day: Day,
  unit: GoalPeriod,
  today: Day,
  last: Day,
  periods: readonly Judged[],
): boolean {
  const { start, end } = periodOf(day, unit);
  if (start <= today) return periods.some((j) => j.start === start);
  return end <= last && !eachDay(start, end).some((d) => pausedOn(def, d));
}
