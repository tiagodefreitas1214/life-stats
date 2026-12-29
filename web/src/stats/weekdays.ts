// By weekday (docs/specs/design/stats-patterns.md), with no DOM: on each day of the week, how often a metric's "it"
// happened and its usual amount, how much a weekday differs from any other day, and how sure that is. What "it" is
// depends on the metric, one rule for its seven days, worked out over the whole range, and the sentence says it. None
// of this judges a goal: it counts the days logged, by today's rule.
import { groupedDefs, isArchived, today, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import { goalOn, noneLevelOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalKind, meets } from '../metrics/goals';
import type { Day, MetricGoalRow } from '../model/types';
import { conditionText, dayValues, levelNameOf, onShown, shownOf, startIn, type Shown } from '../stats';
import { capital, fmt, fmt1, fmtClock, isHM, numText, plural, weekdayIndex, WEEKDAYS } from '../util';
import { shortened } from './months';

export const WEEKDAY = {
  /** A weekday has a number once it was logged this many times. */
  shown: 2,
  /** Fewer of a weekday than this is too few to trust yet. */
  trust: 6,
  /** How far a weekday is from any day, in standard errors: "a clear habit", and "probably a habit". */
  clear: 3.5,
  probable: 2.6,
  /**
   * The share of a normal curve beyond those two. With something rare, a few days by chance go further in standard
   * errors than they are strange, so its exact chance has to be as small too.
   */
  clearTail: 2.326e-4,
  probableTail: 4.661e-3,
  /** Closer to any day than this, in points, is "as on any day". */
  same: 3,
  /** The most habits, and metrics of a day, in the list beside the bars. */
  listed: 5,
} as const;

/** What counts as "it" on a day (design/stats-patterns.md, "By weekday"). */
export type Counts = 'goal' | 'yes' | 'without' | 'level' | 'average' | 'some';

/** The days of one weekday, or of all of them. */
export interface Group {
  /** The days that count, and those on which it happened. */
  n: number;
  hits: number;
  /** hits / n, and the usual amount (the share of days done for a yes or no and for levels); null with too few days. */
  chance: number | null;
  average: number | null;
}

export type Sure = 'clear' | 'probable' | 'alike';

/** The weekday furthest from any day, of those logged often enough. */
export interface Habit {
  i: number;
  more: boolean;
  /** In standard errors. */
  far: number;
  sure: Sure;
}

export interface WeekdayRow {
  s: Shown;
  cat: CategoryWithSlot;
  counts: Counts;
  /** What the days are held against, in words: the goal's condition, or the usual amount; '' for the others. */
  against: string;
  /** By weekday index, 0 = Monday (util.ts, WEEKDAYS). */
  days: Group[];
  any: Group;
  /** Null while no weekday was logged often enough to trust. */
  habit: Habit | null;
}

export interface Weekdays {
  rows: WeekdayRow[];
  /** The most any metric has of one weekday: under `WEEKDAY.shown` there is nothing to show yet. */
  weeks: number;
}

/** Yes or no and levels: their usual amount is the share of days done. */
export const isShare = (s: Shown): boolean => s.summary === 'yes' || s.summary === 'level';

/** The goal a day of `s` is asked, in force at the range's end: one that asks each day by itself. */
function dayGoal(s: Shown, to: Day): MetricGoalRow | null {
  const goal = goalOn(s.def, to < today() ? to : today());
  if (!goal || goal.every_days !== null) return null;
  return ['reach', 'under', 'between', 'none'].includes(goalKind(goal)) ? goal : null;
}

interface Rule {
  counts: Counts;
  against: string;
  hit: (value: number, yes: number | null) => boolean;
}

/** The one rule for a metric's seven days, from all its days in the range. */
function ruleOf(s: Shown, values: readonly number[], to: Day): Rule {
  const goal = dayGoal(s, to);
  const rule = (counts: Counts, hit: Rule['hit'], against = ''): Rule => ({ counts, against, hit });
  if (goal?.direction === 'none') return rule('without', (v, yes) => (isShare(s) ? yes === 0 : v === 0));
  if (s.summary === 'yes') return rule('yes', (_, yes) => yes === 1);
  const day = to < today() ? to : today();
  const version = goal && versionOn(s.def, day);
  if (goal && version) {
    const on = (n: number | null) => (n === null ? null : onShown(s, version, n));
    const asked = { ...goal, target: on(goal.target), target_high: on(goal.target_high) };
    return rule('goal', (v) => meets(asked, v), conditionText(s, goal, version, day));
  }
  if (s.summary === 'level') return rule('level', (_, yes) => yes === 1);
  const usual = values.reduce((a, b) => a + b, 0) / values.length;
  const above = (v: number) => v > usual + 1e-9;
  const far = (hit: (v: number) => boolean) => Math.abs(values.filter(hit).length / values.length - 0.5);
  const some = (v: number) => v > 0;
  // Coffee every day would say 100% seven times: what adds up counts by whichever tells its days apart better.
  if (s.summary === 'total' && far(some) <= far(above)) return rule('some', some);
  return rule('average', above, amountText(s, usual));
}

const amountText = (s: Shown, v: number): string => (s.version.unit ? numText(s.version, v) : fmt(v));
export const shareText = (v: number): string => Math.round(v * 100) + '%';

/** A weekday's usual amount in the metric's own words: "70%" for a yes or no, "7.5 h", "3 h 45 min", "6.8". */
export const averageText = (s: Shown, v: number): string => (isShare(s) ? shareText(v) : amountText(s, v));

const logFactorials: number[] = [0, 0];
/** The logarithm of n!, kept: the exact chances below need many. */
function logFactorial(n: number): number {
  for (let i = logFactorials.length; i <= n; i++) logFactorials.push(logFactorials[i - 1]! + Math.log(i));
  return logFactorials[n]!;
}
const logChoose = (n: number, k: number) => logFactorial(n) - logFactorial(k) - logFactorial(n - k);

/**
 * How likely it is, by chance alone, that `n` days picked from the `all.n` hold as many of its `all.hits` as `hits`, or
 * more (or as few, or fewer).
 */
export function tailOf(hits: number, n: number, all: { n: number; hits: number }): number {
  const more = hits * all.n >= all.hits * n;
  const [from, to] = more ? [hits, Math.min(n, all.hits)] : [Math.max(0, n - (all.n - all.hits)), hits];
  const of = logChoose(all.n, n);
  let sum = 0;
  for (let k = from; k <= to; k++) sum += Math.exp(logChoose(all.hits, k) + logChoose(all.n - all.hits, n - k) - of);
  return Math.min(1, sum);
}

/** How far some days are from all of them, in standard errors, and what that says. */
export function farOf(hits: number, n: number, all: { n: number; hits: number }): { far: number; sure: Sure } {
  const p = all.hits / all.n;
  const error = Math.sqrt((p * (1 - p)) / n);
  if (!(error > 0)) return { far: 0, sure: 'alike' };
  const far = Math.abs(hits / n - p) / error;
  if (far < WEEKDAY.probable) return { far, sure: 'alike' };
  const tail = tailOf(hits, n, all);
  const sure =
    far >= WEEKDAY.clear && tail <= WEEKDAY.clearTail ? 'clear' : tail <= WEEKDAY.probableTail ? 'probable' : 'alike';
  return { far, sure };
}

const RANK: Record<Sure, number> = { clear: 2, probable: 1, alike: 0 };
/** The surer habit first, and of two alike the one further from any day. */
const surer = (a: Habit, b: Habit) => RANK[b.sure] - RANK[a.sure] || b.far - a.far;

export function habitOf(days: readonly Group[], any: Group): Habit | null {
  const found = days.flatMap((d, i): Habit[] =>
    d.n < WEEKDAY.trust ? [] : [{ i, more: d.hits * any.n > any.hits * d.n, ...farOf(d.hits, d.n, any) }],
  );
  return found.sort(surer)[0] ?? null;
}

/** One metric over [from, to]; null when none of its days there counts. */
function rowOf(def: MetricDef, cat: CategoryWithSlot, from: Day, to: Day): WeekdayRow | null {
  const s = shownOf(def, to);
  const start = s && startIn(def, from, to);
  if (!s || !start) return null;
  const { v, yes } = dayValues(s, start, to);
  const values = v.filter((x): x is number => x !== null);
  if (!values.length) return null;
  const { counts, against, hit } = ruleOf(s, values, to);
  const sums = WEEKDAYS.map(() => ({ n: 0, hits: 0, sum: 0 }));
  const first = weekdayIndex(start);
  v.forEach((value, k) => {
    if (value === null) return;
    const day = sums[(first + k) % 7]!;
    const done = yes[k] ?? null;
    day.n++;
    if (hit(value, done)) day.hits++;
    day.sum += isShare(s) ? (done ?? 0) : value;
  });
  const group = ({ n, hits, sum }: { n: number; hits: number; sum: number }): Group =>
    n < WEEKDAY.shown ? { n, hits, chance: null, average: null } : { n, hits, chance: hits / n, average: sum / n };
  const days = sums.map(group);
  const any = group(sums.reduce((a, b) => ({ n: a.n + b.n, hits: a.hits + b.hits, sum: a.sum + b.sum })));
  return { s, cat, counts, against, days, any, habit: habitOf(days, any) };
}

/** Every metric with something in [from, to], by category, the archived ones too. */
export function weekdays(from: Day, to: Day): Weekdays {
  const rows = groupedDefs().flatMap((g) =>
    g.metrics.map((def) => rowOf(def, g.cat, from, to)).filter((r): r is WeekdayRow => r !== null),
  );
  return { rows, weeks: Math.max(0, ...rows.flatMap((r) => r.days.map((d) => d.n))) };
}

/** The habits of all the metrics in use worth telling, the surest first. */
export const habitsOf = (rows: readonly WeekdayRow[]): (WeekdayRow & { habit: Habit })[] =>
  rows
    .filter((r): r is WeekdayRow & { habit: Habit } => !!r.habit && r.habit.sure !== 'alike' && !isArchived(r.s.def))
    .sort((a, b) => surer(a.habit, b.habit))
    .slice(0, WEEKDAY.listed);

/** The metric the bars open on: the one with the clearest habit, else the first with something to show. */
export function firstRow(rows: readonly WeekdayRow[]): WeekdayRow | null {
  const ready = rows.filter((r) => barsOf(r, 'chance').some((b) => b.v !== null));
  const inUse = ready.filter((r) => !isArchived(r.s.def));
  const from = inUse.length ? inUse : ready;
  const sure = from.filter((r): r is WeekdayRow & { habit: Habit } => r.habit !== null);
  return sure.sort((a, b) => surer(a.habit, b.habit))[0] ?? from[0] ?? null;
}

// ------------------------------------------------------------ the seven bars

/** What the bars show: how often it happened, or the usual amount. */
export type Show = 'chance' | 'average';

export interface Bar {
  i: number;
  v: number | null;
  /** Its number over the bar, with no unit; '' with too few days. */
  text: string;
  /** What it stands for, for a screen reader: "Tuesdays: 18 of 22 days, 82%"; and for the label beside it, in parts. */
  says: string;
  value: string;
  line: string;
  /** Where the bar goes from and to, as shares of the height, from the foot up. */
  from: number;
  to: number;
}

export interface BarsScale {
  low: number;
  high: number;
}

const valueOf = (g: Group, show: Show): number | null => (show === 'chance' ? g.chance : g.average);
const textOf = (s: Shown, show: Show, v: number): string => (show === 'chance' ? shareText(v) : averageText(s, v));

/** A number over a bar, where there is room for five or six letters. */
function barText(s: Shown, show: Show, v: number): string {
  if (show === 'chance' || isShare(s)) return shareText(v);
  if (isHM(s.version)) return fmtClock(v);
  const size = Math.abs(v);
  return size >= 100_000 ? shortened(v) : size >= 1000 ? fmt(Math.round(v)) : size >= 100 ? fmt1(v) : fmt(v);
}

/**
 * What the bars stand on and reach. A share goes from 0 to 100%. A total starts at zero. An average starts a fifth
 * under its lowest weekday, or 7 and 8 hours of sleep would look the same, and the line under the bars says so.
 */
export function scaleOf(r: WeekdayRow, show: Show): BarsScale {
  if (show === 'chance' || isShare(r.s)) return { low: 0, high: 1 };
  const all = r.days.flatMap((d) => (d.average === null ? [] : [d.average]));
  if (!all.length) return { low: 0, high: 1 };
  const [low, high] = [Math.min(...all), Math.max(...all)];
  if (r.s.summary === 'total') return { low: Math.min(0, low), high: Math.max(0, high) };
  return { low: low - 0.2 * Math.abs(low), high };
}

const place = (v: number, { low, high }: BarsScale) => Math.max(0, Math.min(1, (v - low) / (high - low || 1)));

export function barsOf(r: WeekdayRow, show: Show): Bar[] {
  const scale = scaleOf(r, show);
  // An amount below zero hangs from the zero line, as everywhere.
  const foot = place(r.s.summary === 'total' && show === 'average' ? 0 : scale.low, scale);
  return r.days.map((d, i) => {
    const v = valueOf(d, show);
    const at = v === null ? foot : place(v, scale);
    return {
      i,
      v,
      text: v === null ? '' : barText(r.s, show, v),
      says: dayText(r, i, show),
      value: v === null ? '·' : textOf(r.s, show, v),
      line: v === null ? t('weekdays.few') : show === 'chance' ? doneOf(d) : plural(d.n, 'day'),
      from: Math.min(foot, at),
      to: Math.max(foot, at),
    };
  });
}

/** The dotted line: where any day is, and its number. */
export function anyDay(r: WeekdayRow, show: Show): { at: number; text: string } | null {
  const v = valueOf(r.any, show);
  return v === null ? null : { at: place(v, scaleOf(r, show)), text: textOf(r.s, show, v) };
}

/** What an average's bars stand on, in words; null where they start at zero. */
export function footText(r: WeekdayRow, show: Show): string | null {
  if (show === 'chance' || isShare(r.s) || r.s.summary === 'total') return null;
  const { low } = scaleOf(r, show);
  return low === 0 ? null : averageText(r.s, low);
}

/** The highest and the lowest weekday, the first of each. */
function ends(r: WeekdayRow, show: Show): { best: number; worst: number } | null {
  let [best, worst] = [-1, -1];
  r.days.forEach((d, i) => {
    const v = valueOf(d, show);
    if (v === null) return;
    if (best < 0 || v > valueOf(r.days[best]!, show)!) best = i;
    if (worst < 0 || v < valueOf(r.days[worst]!, show)!) worst = i;
  });
  return best < 0 ? null : { best, worst };
}

/** The bar in the strong colour while none is pressed: the weekday of the habit, or the highest one. */
export const brightest = (r: WeekdayRow, show: Show): number | null =>
  show === 'chance' && r.habit && r.habit.sure !== 'alike' ? r.habit.i : (ends(r, show)?.best ?? null);

// ------------------------------------------------------------ in words

export const dayNames = (i: number): string => t('weekday.many.' + i);
const doneOf = (d: Group): string => t('weekdays.ofDays', { done: d.hits, count: d.n });
const countOf = (i: number, n: number): string => t('weekday.count.' + i, { count: n });

/** "on 83% of Tuesdays, and on 13% of Fridays". */
function tail(r: WeekdayRow, show: Show): string {
  const at = ends(r, show);
  if (!at) return '';
  const share = (i: number) => shareText(valueOf(r.days[i]!, show)!);
  const [high, low] = [share(at.best), share(at.worst)];
  if (at.best === at.worst && r.days.filter((d) => d.chance !== null).length === 1)
    return t('weekdays.tail.one', { high, best: dayNames(at.best) });
  return high === low
    ? t('weekdays.tail.same', { high })
    : t('weekdays.tail.two', { high, best: dayNames(at.best), low, worst: dayNames(at.worst) });
}

/** The sentence over the bars: what is counted, on which weekday it is highest and on which lowest. */
export function sentence(r: WeekdayRow, show: Show): string {
  const { s } = r;
  const at = ends(r, show);
  if (!at) return '';
  const name = s.name;
  if (show === 'average' && !isShare(s)) {
    const [best, worst] = [r.days[at.best]!.average!, r.days[at.worst]!.average!];
    const [high, low] = [averageText(s, best), averageText(s, worst)];
    if (high === low) return t('weekdays.say.flat', { name, v: high });
    return t('weekdays.say.amount', { name, high, best: dayNames(at.best), low, worst: dayNames(at.worst) });
  }
  // The usual amount of a yes or no is its share of days done, also with "none at all", whose chance is the days without.
  const counts = show === 'average' ? (s.summary === 'level' ? 'level' : 'yes') : r.counts;
  const more = { name, tail: tail(r, show) };
  switch (counts) {
    case 'yes': {
      const word = s.version.yes_label;
      return word ? t('weekdays.say.word', { ...more, word }) : t('weekdays.say.yes', more);
    }
    case 'level':
      return t('weekdays.say.level', { ...more, level: firstLevel(s) });
    case 'average':
      return t(s.summary === 'total' ? 'weekdays.say.aboveADay' : 'weekdays.say.above', { ...more, v: r.against });
    default:
      return t('weekdays.say.' + counts, { ...more, what: r.against });
  }
}

/**
 * How sure the app is of it: "A clear habit: more often on Tuesdays. 22 Tuesdays logged." It is about the chance, so
 * over the averages, whose sentence doesn't say what that is of, it does.
 */
export function sureText(r: WeekdayRow, show: Show): string {
  const { habit } = r;
  if (!habit) {
    const most = Math.max(...r.days.map((d) => d.n));
    return t('weekdays.sure.few', { count: most, need: WEEKDAY.trust });
  }
  if (habit.sure === 'alike') return t('weekdays.sure.alike', { days: plural(r.any.n, 'day') });
  const it = show === 'average' ? itText(r) : '';
  const how = (it && it + ', ') + often(habit);
  return t('weekdays.sure.' + habit.sure, { how, days: countOf(habit.i, r.days[habit.i]!.n) });
}

/**
 * What a chance is of, for the lists, where there is no sentence to say it: "without it", "2.3 L or more", "above your
 * average"; '' for something done.
 */
export function itText({ s, counts, against }: WeekdayRow): string {
  if (counts === 'yes' || counts === 'some') return '';
  if (counts === 'goal') return against;
  return t('weekdays.it.' + counts, { level: firstLevel(s) });
}

/** The lowest level in use, whose days don't count. */
function firstLevel(s: Shown): string {
  const none = s.summary === 'level' ? noneLevelOn(s.def, today()) : null;
  return none ? levelNameOf(s, none.score) : '';
}

const saidOf = (r: WeekdayRow, what: string): string => {
  const it = itText(r);
  return it ? t('weekdays.itSays', { it, what }) : capital(what);
};

/** A habit in the list: "More often on Tuesdays", "without it: less often on Sundays, probably". */
export const habitText = (r: WeekdayRow, habit: Habit): string =>
  saidOf(r, habit.sure === 'clear' ? often(habit) : t('weekdays.maybe', { how: often(habit) }));

/** "more often on Tuesdays". */
export const often = (habit: Habit): string =>
  t(habit.more ? 'weekdays.more' : 'weekdays.less', { on: t('weekday.on.' + habit.i) });

/** One weekday in words: "Tuesdays: 18 of 22 days, 82%", "Tuesdays: 7.5 h on average over 22 days". */
export function dayText(r: WeekdayRow, i: number, show: Show): string {
  const d = r.days[i]!;
  const v = valueOf(d, show);
  const what =
    v === null
      ? t('weekdays.few')
      : show === 'chance'
        ? doneOf(d) + ', ' + shareText(v)
        : t('weekdays.overDays', { v: averageText(r.s, v), days: plural(d.n, 'day') });
  return t('weekdays.says', { day: capital(dayNames(i)), what });
}

/** One metric in the list of a pressed day: its chance then, and how that differs from any day. */
export interface OnDay {
  r: WeekdayRow;
  v: string;
  /** In points, rounded; null while that weekday has too few days to compare. */
  points: number | null;
  say: string;
}

/** The metrics in use on one weekday, those that change most on it first; the ones with too few days after them. */
export function onDay(rows: readonly WeekdayRow[], i: number): OnDay[] {
  const all = rows.flatMap((r): OnDay[] => {
    const d = r.days[i]!;
    if (d.chance === null || isArchived(r.s.def)) return [];
    const few = d.n < WEEKDAY.trust;
    const points = Math.round((d.chance - r.any.chance!) * 100);
    const say = few
      ? t('weekdays.onlyLogged', { days: countOf(i, d.n) })
      : Math.abs(points) < WEEKDAY.same
        ? t('weekdays.asAnyDay')
        : t(points > 0 ? 'weekdays.pointsMore' : 'weekdays.pointsLess', { count: Math.abs(points) });
    return [{ r, v: shareText(d.chance), points: few ? null : points, say: saidOf(r, say) }];
  });
  const size = (o: OnDay) => (o.points === null ? -1 : Math.abs(o.points));
  return all.sort((a, b) => size(b) - size(a)).slice(0, WEEKDAY.listed);
}

// ------------------------------------------------------------ every metric, in a grid

export interface GridCell {
  text: string;
  title: string;
  /** How far towards the row's highest weekday, 0 to 1: the cell's shade. */
  shade: number;
  none: boolean;
}

/** A row of "Compare every metric": darker is that metric's higher weekday. */
export function gridCells(r: WeekdayRow, show: Show): GridCell[] {
  const shown = r.days.map((d) => valueOf(d, show));
  const known = shown.filter((v): v is number => v !== null);
  const [low, high] = [Math.min(...known), Math.max(...known)];
  return shown.map((v, i) => ({
    text: v === null ? '·' : textOf(r.s, show, v),
    title: r.s.name + ' · ' + dayText(r, i, show),
    shade: v === null || high - low < 1e-9 ? 0 : (v - low) / (high - low),
    none: v === null,
  }));
}
