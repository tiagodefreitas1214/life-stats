/* How each metric is summed up over a range, on its readings (metrics/, ADR 0015): the version its values are shown
   with, its figure, how its goal did (from the store's kept judgements), the day / week / month buckets of the charts
   with their goal and ideal lines, and the words of its values and goals. No DOM.

   Defaults count once their day is over; a kept last value is only shown. Ratings are read by percentage on the
   range shown (today's). Only the days measured like the shown version count: a new type or a unit of another size
   starts afresh, so an average never mixes them. */
import type { MeterInput } from './components/meter';
import type { UiIconName } from './icons/interface';
import { catOf, colorOf, judgedOf, readingsIn, shortName, storeVersion, today, type CategoryWithSlot } from './data';
import { t } from './i18n';
import { daysFrom } from './metrics/calendar';
import {
  firstDay,
  goalOn,
  levelsOn,
  liveVersions,
  noneLevelOn,
  otherMeasure,
  sameMeasurement,
  segmentOf,
  segments,
  versionOn,
  type MetricDef,
} from './metrics/defs';
import { goalKind, goalValue, inGoalUnit, judgedOver, whichDays, type Judged } from './metrics/goals';
import type { Reading } from './metrics/reading';
import { convert } from './metrics/scale';
import { streaksOf, yesDays } from './metrics/streaks';
import type { Day, GoalPeriod, MetricGoalRow, MetricVersionRow } from './model/types';
import {
  addDays,
  daysInclusive,
  fmt,
  fmt1,
  listDays,
  longDate,
  mean,
  monthName,
  monthOf,
  monthShort,
  numText,
  plural,
  shortDate,
  weekdayAbbr,
  WEEKDAYS,
  weekStartOf,
  type Counted,
} from './util';

/** How a value compares with its goal: ideal reached, goal met, goal missed, no goal, nothing counted. */
export type Status = 'good' | 'ok' | 'low' | 'neutral' | 'empty';
export type Gran = 'day' | 'week' | 'month';
/** How a metric is summed up: a total, an average, the days with a yes, or the days above its "none" level. */
export type Summary = 'total' | 'average' | 'yes' | 'level';

// ------------------------------------------------------------ a metric as Stats shows it

/** A metric over a range, as Stats, the Timeline's month numbers and Correlations show it. */
export interface Shown {
  def: MetricDef;
  /** The metric's id: what the address and the page's lists name it by. */
  key: string;
  name: string;
  /** Its short name, or its name. */
  short: string;
  cat: CategoryWithSlot;
  color: string;
  /**
   * What its values are read and written with: today's version, or, when the range ends where it was measured another
   * way (another type, or a unit of another size), the one in force then.
   */
  version: MetricVersionRow;
  summary: Summary;
}

export function summaryOf(def: MetricDef, v: MetricVersionRow): Summary {
  if (v.type === 'bool') return 'yes';
  if (v.type === 'level') return 'level';
  return v.type === 'number' && def.metric.summary === 'total' ? 'total' : 'average';
}

/** A metric shown over a range that ends on `to`; null for a metric with no live version. */
export function shownOf(def: MetricDef, to: Day): Shown | null {
  const now = today();
  const end = versionOn(def, to < now ? to : now);
  const current = versionOn(def, now);
  const version = end && current && !sameMeasurement(end, current) ? end : current;
  if (!version) return null;
  return {
    def,
    key: def.metric.id,
    name: def.metric.name,
    short: shortName(def),
    cat: catOf(def),
    color: colorOf(def),
    version,
    summary: summaryOf(def, version),
  };
}

/** True when a metric is summed up as an average (drawn as a line), not as a total or a count (columns). */
export const isAverage = (s: Shown): boolean => s.summary === 'average';

// ------------------------------------------------------------ each day's value

/** A metric's values over a run of days, read once and kept while nothing in the store changes. */
export interface DayValues {
  from: Day;
  days: Day[];
  readings: readonly Reading[];
  /**
   * Each day's value as the shown version reads it (a rating on its range by percentage, a level by its score);
   * null where the day doesn't count: nothing counted, a kept last value, or measured another way.
   */
  v: (number | null)[];
  /** Yes/no and levels: 1 for a yes or a level above that day's "none", 0 otherwise, null where it doesn't count. */
  yes: (0 | 1 | null)[];
}

let VALUES_AT = '';
const VALUES = new Map<string, DayValues>();

/** The values of `s` from `from` to `to`; every chart, card, table and correlation of a range reads these once. */
export function dayValues(s: Shown, from: Day, to: Day): DayValues {
  const at = storeVersion() + '|' + today();
  if (VALUES_AT !== at || VALUES.size > 400) {
    VALUES.clear();
    VALUES_AT = at;
  }
  const key = s.key + '|' + s.version.id + '|' + from + '|' + to;
  let out = VALUES.get(key);
  if (!out) {
    const readings = readingsIn(s.def, from, to);
    const v = readings.map((r) => goalValue(r, s.version));
    const yes = readings.map((r, i): 0 | 1 | null => {
      const n = v[i]!;
      if (n === null) return null;
      if (s.summary === 'yes') return n === 1 ? 1 : 0;
      if (s.summary !== 'level') return null;
      const none = noneLevelOn(s.def, r.day);
      return none !== null && n > none.score ? 1 : 0;
    });
    out = { from, days: readings.map((r) => r.day), readings, v, yes };
    VALUES.set(key, out);
  }
  return out;
}

const counted = <T>(list: readonly (T | null)[]): T[] => list.filter((x): x is T => x !== null);
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Where a metric's days in [from, to] start: its first day, never before `from`; null when it starts after `to`. */
export function startIn(def: MetricDef, from: Day, to: Day): Day | null {
  const first = firstDay(def);
  if (first === null || first > to) return null;
  return first > from ? first : from;
}

// ------------------------------------------------------------ one metric over a range

export interface Stat {
  shown: Shown;
  /** The figure: the total, the average, the days with a yes, the days above "none"; null with nothing counted. */
  value: number | null;
  main: string;
  sub: string;
  goal: GoalSummary | null;
  status: Status;
  /** The days that count, measured like the shown version: a value logged, or a default once its day is over. */
  counted: number;
  /** The days of the range from the metric's first day. */
  days: number;
}

/** One metric over [from, to]: its figure, the line under it, and how its goal did. */
export function statOf(s: Shown, from: Day, to: Day): Stat {
  const start = startIn(s.def, from, to);
  if (start === null) {
    return {
      shown: s,
      value: null,
      main: '—',
      sub: t('stat.notTracked'),
      goal: null,
      status: 'empty',
      counted: 0,
      days: 0,
    };
  }
  const dv = dayValues(s, start, to);
  const vals = counted(dv.v);
  const n = dv.days.length;
  const v = s.version;
  let value: number | null;
  let main = '—';
  let sub = '';
  if (s.summary === 'total') {
    const total = sum(vals);
    value = vals.length ? total : null;
    main = numText(v, total);
    const perDay = vals.length ? total / vals.length : 0; // over the days that count, like the charts
    sub = !vals.length
      ? t('stat.nothingLogged')
      : n >= 14
        ? t('stat.perWeek', { v: numText(v, Math.round(perDay * 70) / 10) })
        : t('stat.perDay', { v: numText(v, perDay) });
  } else if (s.summary === 'average') {
    const avg = mean(vals);
    value = avg;
    if (avg !== null) main = v.type === 'scale' ? fmt(avg) + ' / ' + fmt(v.max ?? 0) : numText(v, avg);
    sub = t(v.type === 'scale' ? 'stat.daysRated' : 'stat.daysLogged', { count: vals.length });
  } else {
    const answered = counted(dv.yes);
    const yes = answered.filter((x) => x === 1).length;
    value = answered.length ? yes : null;
    if (s.summary === 'level' || s.def.metric.better === 'lower') {
      main = plural(yes, 'day');
      if (s.summary === 'level' && answered.length) sub = levelBreakdown(s, dv, to);
    } else {
      main = t('stat.ofDays', { done: yes, count: answered.length });
      sub = streakText(s, dv, from, to);
    }
  }
  const goal = goalSummary(s, from, to);
  const status: Status = !vals.length ? 'empty' : goal ? goal.status : 'neutral';
  return { shown: s, value, main, sub, goal, status, counted: vals.length, days: n };
}

/** How many days had each level above the lowest in use: "1 low · 2 moderate · 0 high". */
function levelBreakdown(s: Shown, dv: DayValues, to: Day): string {
  const levels = levelsOn(s.def, to)
    .sort((a, b) => a.score - b.score)
    .slice(1);
  return levels.map((l) => dv.v.filter((x) => x === l.score).length + ' ' + l.name.toLowerCase()).join(' · ');
}

/**
 * "Best streak 3 weeks · current 1": in the goal's own period since its unit last changed, or days with a yes without
 * a goal.
 */
function streakText(s: Shown, dv: DayValues, from: Day, to: Day): string {
  const now = today();
  const judgeDay = to < now ? to : now;
  const goal = goalOn(s.def, judgeDay);
  if (goal && goal.direction !== 'none') {
    const unit: Counted = goal.every_days !== null ? 'time' : (judgedOver(goal) as Counted);
    const streaks = streaksOf(inGoalUnit(s.def, overlapping(judgedOf(s.def).results, from, to), judgeDay));
    return t('stat.streak', { best: plural(streaks.best?.count ?? 0, unit), current: streaks.current?.count ?? 0 });
  }
  const streaks = streaksOf(yesDays(s.def, dv.readings, now));
  return t('stat.streak', { best: plural(streaks.best?.count ?? 0, 'day'), current: streaks.current?.count ?? 0 });
}

// ------------------------------------------------------------ how the goal did

/** A goal over a range, as the cards, the months and the Timeline say it (the spec's "Goal status in Stats"). */
export interface GoalSummary {
  /** The goal in force on the range's last day (or today), and the version its numbers are in. */
  goal: MetricGoalRow;
  version: MetricVersionRow;
  /** "Goal met in 3 of 4 weeks", "1 of 3 days so far", "No slips". */
  text: string;
  status: Status;
  /** True while the range sits inside one period still running: its progress so far, not yet decided. */
  open: boolean;
  /** The bar: the share of periods met, or the progress so far; null when there is nothing to draw. */
  meter: MeterInput | null;
}

/** The results that overlap [from, to], oldest first. They are sorted by their last day (judgeGoal). */
function overlapping(results: readonly Judged[], from: Day, to: Day): Judged[] {
  let lo = 0;
  let hi = results.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (results[mid]!.end < from) lo = mid + 1;
    else hi = mid;
  }
  const out: Judged[] = [];
  const far = addDays(to, 366); // no period is longer than a year
  for (let i = lo; i < results.length && results[i]!.end <= far; i++) {
    if (results[i]!.start <= to) out.push(results[i]!);
  }
  return out;
}

const DECIDED = new Set(['met', 'missed', 'undecided']);

/**
 * How the goal did over [from, to], never scaled to the range's length: every period it overlaps that was judged
 * met, missed or undecided counts once ("goal met in 3 of 4 weeks"), in the unit of the goal at the range's end and
 * only since that unit last changed; open periods and those with nothing to judge don't. ★ when the ideal was reached
 * in at least half of them, ✓ when the goal was met in at least half, ! when not.
 * A range inside one period still running shows its progress so far, and says "missed" only once that is certain.
 */
export function goalSummary(s: Shown, from: Day, to: Day): GoalSummary | null {
  const now = today();
  const judgeDay = to < now ? to : now;
  const goal = goalOn(s.def, judgeDay);
  const version = versionOn(s.def, judgeDay);
  if (!goal || !version) return null;
  if (goal.direction === 'none') return slipsSummary(s, goal, version, from, to);
  const results = inGoalUnit(s.def, overlapping(judgedOf(s.def).results, from, to), judgeDay);
  const only = results.length === 1 ? results[0]! : null;
  const running = only && only.start <= from && only.end >= to && only.end >= now;
  if (running && (judgedOver(only.goal) !== 'day' || only.goal.every_days !== null)) {
    return progressSummary(s, only, version);
  }
  const judged = results.filter((j) => DECIDED.has(j.verdict));
  const met = judged.filter((j) => j.verdict === 'met').length;
  const ideal = judged.filter((j) => j.ideal).length;
  if (!judged.length) return { goal, version, text: t('goal.notJudged'), status: 'neutral', open: false, meter: null };
  const status: Status =
    goal.ideal !== null && ideal * 2 >= judged.length ? 'good' : met * 2 >= judged.length ? 'ok' : 'low';
  const unit = goal.every_days !== null ? 'time' : judgedOver(goal);
  const text =
    t('goal.met.' + unit, { met, count: judged.length }) +
    (goal.ideal !== null ? ' · ' + t('goal.idealIn', { count: ideal }) : '');
  const meter: MeterInput = {
    value: met,
    goal: judged.length / 2,
    ideal: null,
    lower: false,
    status,
    max: judged.length,
    label: () => '',
  };
  return { goal, version, text, status, open: false, meter };
}

/** A period still running: how far it got, against the whole goal. */
function progressSummary(s: Shown, j: Judged, version: MetricVersionRow): GoalSummary {
  const goal = j.goal;
  const kind = goalKind(goal);
  const status: Status = j.verdict === 'met' ? (j.ideal ? 'good' : 'ok') : j.verdict === 'missed' ? 'low' : 'neutral';
  const open = j.verdict === 'open' || j.verdict === 'undecided';
  const base = { goal, version, status, open };
  if (goal.every_days !== null) return { ...base, text: t('goal.dueBy', { date: shortDate(j.end) }), meter: null };
  const lower = goal.direction === 'at_most' || goal.days_limit === 'at_most';
  const done = j.value ?? 0;
  if (kind === 'days') {
    const need = goal.days_count!;
    const text = lower
      ? t('goal.soFarAtMost', { v: plural(done, 'day'), of: plural(need, 'day') })
      : t('goal.soFar', { v: done, of: plural(need, 'day') });
    const meter = { value: done, goal: need, ideal: goal.ideal, lower, status, label: (n: number) => fmt(n) };
    return { ...base, text, meter };
  }
  const amount = (n: number) => numText(s.version, onShown(s, version, n));
  const target = onShown(s, version, goal.target ?? 0);
  const ideal = goal.ideal === null ? null : onShown(s, version, goal.ideal);
  const value = onShown(s, version, done);
  const meter = { value, goal: target, ideal, lower, status, label: (n: number) => fmt(n) };
  if (kind === 'average') {
    const text = j.value === null ? t('goal.nothingYet') : t('goal.averageSoFar', { v: amount(done) });
    return { ...base, text, meter: j.value === null ? null : meter };
  }
  const text = lower
    ? t('goal.soFarAtMost', { v: amount(done), of: amount(goal.target ?? 0) })
    : t('goal.soFar', { v: amount(done), of: amount(goal.target ?? 0) });
  return { ...base, text, meter };
}

/** "None at all": the slips in the range; ✓ while none of them broke a streak. */
function slipsSummary(s: Shown, goal: MetricGoalRow, version: MetricVersionRow, from: Day, to: Day): GoalSummary {
  const slips = judgedOf(s.def).slips;
  const inRange = (d: Day) => d >= from && d <= to;
  const count = slips?.slips.filter(inRange).length ?? 0;
  const broke = slips?.breaks.some(inRange) ?? false;
  let text = count ? t('goal.slips', { count }) : t('goal.noSlips');
  if (to === today() && slips?.daysSinceSlip != null)
    text += ' · ' + t('goal.sinceSlip', { count: slips.daysSinceSlip });
  return { goal, version, text, status: broke ? 'low' : 'ok', open: false, meter: null };
}

/** A goal's number on the shown version: a rating's by percentage, on the range shown. */
function onShown(s: Shown, goalVersion: MetricVersionRow, n: number): number {
  if (s.version.type !== 'scale' || goalVersion.type !== 'scale') return n;
  return convert(n, goalVersion, s.version) ?? n;
}

// ------------------------------------------------------------ the words of a goal

/** A goal's number in words: an amount with its unit, or a level's name. */
function goalAmount(s: Shown, goalVersion: MetricVersionRow, n: number, day: Day): string {
  if (s.version.type === 'level') {
    return levelsOn(s.def, day).find((l) => l.score === n)?.name ?? fmt(n);
  }
  return numText(s.version, onShown(s, goalVersion, n));
}

/** What one day must be: "7.5 h or more", "at most 2", "70 to 75 kg", "Good or higher". */
export function conditionText(s: Shown, goal: MetricGoalRow, goalVersion: MetricVersionRow, day: Day): string {
  const n = (x: number | null) => goalAmount(s, goalVersion, x ?? 0, day);
  const level = s.version.type === 'level';
  if (goal.direction === 'between') return t('goal.between', { low: n(goal.target), high: n(goal.target_high) });
  if (goal.direction === 'at_most') return t(level ? 'goal.levelAtMost' : 'goal.atMost', { v: n(goal.target) });
  return t(level ? 'goal.levelAtLeast' : 'goal.atLeast', { v: n(goal.target) });
}

/** The weekdays a goal asks for, in the week's order: "Mon, Wed, Fri". */
function weekdaysText(bits: number): string {
  return WEEKDAYS.filter((i) => (bits & (1 << i)) !== 0)
    .map(weekdayAbbr)
    .join(', ');
}

/**
 * A goal in words: "Goal: at most 2 a day", "Goal: on 3 days a week · ideal 5 days", "Goal: average 7 or more a
 * week", "Goal: every 14 days", "Goal: none at all". Its numbers are shown like the metric's (a rating on the range
 * shown).
 */
export function goalText(s: Shown, goal: MetricGoalRow, goalVersion: MetricVersionRow, day: Day = today()): string {
  return t('goal.label', { text: goalWords(s, goal, goalVersion, day) });
}

/** A goal in words, without "Goal:": "at most 2 a day", "every 14 days" (the creator's examples). */
export function goalWords(s: Shown, goal: MetricGoalRow, goalVersion: MetricVersionRow, day: Day = today()): string {
  const kind = goalKind(goal);
  const per = (p: GoalPeriod) => t('goal.per.' + p);
  const bool = s.version.type === 'bool';
  const condition = () => conditionText(s, goal, goalVersion, day);
  let text: string;
  if (kind === 'none') text = t('goal.noneAtAll');
  else if (kind === 'total') text = condition() + ' ' + per(goal.period);
  else if (kind === 'average') {
    // The amount is for one day, the average over the period: "at most 4 h a day on average, each week".
    const words = s.version.type === 'number' ? 'goal.averageAmount' : 'goal.averageRating';
    text = t(words, { text: condition(), each: t('goal.each.' + goal.period) });
  } else if (kind === 'days') {
    const days = { days: plural(goal.days_count ?? 0, 'day'), per: per(goal.period) };
    text = t(goal.days_limit === 'at_most' ? 'goal.onAtMost' : 'goal.onDays', days);
    if (!bool) text += ' (' + condition() + ')';
  } else {
    const which = whichDays(goal);
    const when =
      which === 'every_n'
        ? t('goal.everyDays', { count: goal.every_days ?? 0 })
        : which === 'weekdays'
          ? t('goal.onWeekdays', { days: weekdaysText(goal.weekdays ?? 0) })
          : bool
            ? t('goal.everyDay')
            : per('day');
    text = bool ? when : condition() + ' ' + when;
  }
  if (goal.ideal !== null) {
    const ideal = kind === 'days' ? plural(goal.ideal, 'day') : goalAmount(s, goalVersion, goal.ideal, day);
    text += ' · ' + t('goal.ideal', { v: ideal });
  }
  return text;
}

/** "Ideal", "Goal met", "Goal missed", "In progress", "Logged", "No data". */
export const statusWord = (status: Status, open = false): string => t(open ? 'status.open' : 'status.' + status);

const STATUS_ICONS: Record<Status, UiIconName | null> = {
  good: 'star',
  ok: 'circle-check',
  low: 'circle-exclamation-point',
  neutral: null,
  empty: 'circle-dashed',
};
/** The sign that goes with a status' word, so its colour never says it alone; null for "Logged", which is no result. */
export const statusIcon = (status: Status, open = false): UiIconName | null =>
  open ? 'hourglass' : STATUS_ICONS[status];

// ------------------------------------------------------------ buckets (day / week / month)
export const granFor = (from: string, to: string): Gran => {
  const n = daysInclusive(from, to);
  return n <= 45 ? 'day' : n <= 200 ? 'week' : 'month';
};

/** A day, a calendar week (keyed by its first day) or a calendar month ('YYYY-MM'), with its days. */
export interface Bucket {
  key: string;
  days: string[];
}

/** The days from `from` to `to` by day, calendar week or month. */
export function bucketsOf(from: string, to: string, gran: Gran): Bucket[] {
  const out: Bucket[] = [],
    index = new Map<string, Bucket>();
  for (const d of listDays(from, to)) {
    const k = gran === 'day' ? d : gran === 'week' ? weekStartOf(d) : monthOf(d);
    let b = index.get(k);
    if (!b) {
      b = { key: k, days: [] };
      index.set(k, b);
      out.push(b);
    }
    b.days.push(d);
  }
  return out;
}

export const bucketShort = (b: Bucket, gran: Gran): string => (gran === 'month' ? monthShort(b.key) : shortDate(b.key));
export const bucketLong = (b: Bucket, gran: Gran): string =>
  gran === 'day' ? longDate(b.key) : gran === 'week' ? t('stat.weekOf', { date: shortDate(b.key) }) : monthName(b.key);

export interface BucketValue {
  v: number | null;
  lo: number | null;
  hi: number | null;
  /** The days in it that count. */
  counted: number;
  n: number;
}

/**
 * One metric over one bucket of `dv`. Totals and yes/no habits become a per-week rate (the day's value for single
 * days), over the days that count, so a half-finished month doesn't drag the rate down; levels, the days above
 * "none" per week (the level itself on single days). Averages become the average, with the lowest and highest day.
 */
export function bucketValue(s: Shown, dv: DayValues, b: Bucket, gran: Gran): BucketValue {
  const i0 = Math.max(0, daysFrom(dv.from, b.days[0]!));
  const i1 = Math.max(i0, daysFrom(dv.from, b.days.at(-1)!) + 1);
  const r: BucketValue = { v: null, lo: null, hi: null, counted: 0, n: b.days.length };
  if (s.summary === 'average' || (s.summary === 'level' && gran === 'day')) {
    const vals = counted(dv.v.slice(i0, i1));
    r.counted = vals.length;
    if (vals.length) [r.v, r.lo, r.hi] = [mean(vals), Math.min(...vals), Math.max(...vals)];
    return r;
  }
  const vals: number[] = s.summary === 'total' ? counted(dv.v.slice(i0, i1)) : counted(dv.yes.slice(i0, i1));
  r.counted = vals.length;
  if (vals.length) r.v = gran === 'day' ? sum(vals) : (sum(vals) / vals.length) * 7;
  return r;
}

/** How many days each goal period has, to put a goal per month or year on a chart per day or per week. */
const PERIOD_DAYS: Record<GoalPeriod, number> = { day: 1, week: 7, month: 30.44, year: 365.25 };

/** A goal and its ideal in a chart's units, for one bucket: only a reference line, never a judgement. */
export interface GoalLine {
  goal: number;
  /** The upper bound of "between". */
  high: number | null;
  ideal: number | null;
  /** A limit to stay under. */
  lower: boolean;
}

/**
 * The goal in force at the end of a bucket (or today), as a line on the chart: a daily mark or an average as it is
 * (a rating's converted to the range shown); a total, or a number of days, per day or per week as the chart counts.
 * Null where it has no line: no goal, "none at all", a level, or measured another way.
 */
export function goalLineOf(s: Shown, b: Bucket, gran: Gran): GoalLine | null {
  const now = today();
  const last = b.days.at(-1)!;
  const day = last < now ? last : now;
  const goal = goalOn(s.def, day);
  const gv = versionOn(s.def, day);
  if (!goal || !gv || goal.direction === 'none' || s.summary === 'level' || !sameMeasurement(gv, s.version))
    return null;
  const kind = goalKind(goal);
  const lower = goal.direction === 'at_most' || goal.days_limit === 'at_most';
  const on = (n: number | null) => (n === null ? null : onShown(s, gv, n));
  const line = (g: number | null, high: number | null, ideal: number | null): GoalLine | null =>
    g === null ? null : { goal: g, high, ideal, lower };
  const perChart = gran === 'day' ? 1 : 7;
  if (s.summary === 'average') {
    if (kind === 'total') return null;
    // A number of days asks something of each day: a week's or a month's average isn't what it judges.
    if (kind === 'days') return gran === 'day' ? line(on(goal.target), on(goal.target_high), null) : null;
    return line(on(goal.target), on(goal.target_high), on(goal.ideal));
  }
  if (s.summary === 'total') {
    if (kind === 'days') return null;
    const k = (kind === 'total' ? 1 / PERIOD_DAYS[goal.period] : 1) * perChart;
    const scaled = (n: number | null) => (n === null ? null : n * k);
    return line(scaled(goal.target), scaled(goal.target_high), scaled(goal.ideal));
  }
  // A yes/no: days per week.
  if (kind === 'days') {
    const k = 7 / PERIOD_DAYS[goal.period];
    return line((goal.days_count ?? 0) * k, null, goal.ideal === null ? null : goal.ideal * k);
  }
  if (kind === 'total' || kind === 'average') return null;
  const which = whichDays(goal);
  const perWeek =
    which === 'every_n'
      ? 7 / (goal.every_days ?? 7)
      : which === 'weekdays'
        ? [0, 1, 2, 3, 4, 5, 6].filter((i) => ((goal.weekdays ?? 0) & (1 << i)) !== 0).length
        : 7;
  return line(perWeek, null, null);
}

/** How a bucket's value stands against its line: the ideal reached, the goal met, or missed. */
export function lineStatus(v: number | null, line: GoalLine | null): Status {
  if (v === null) return 'empty';
  if (!line) return 'neutral';
  const e = 1e-9;
  if (line.high !== null) return v >= line.goal - e && v <= line.high + e ? 'ok' : 'low';
  if (line.lower) {
    if (line.ideal !== null && v <= line.ideal + e) return 'good';
    return v <= line.goal + e ? 'ok' : 'low';
  }
  if (line.ideal !== null && v >= line.ideal - e) return 'good';
  return v >= line.goal - e ? 'ok' : 'low';
}

/** A day the measurement changed inside a chart: a rating's new range, or another type or unit. */
export interface Change {
  day: Day;
  /** True when the values before it are measured another way (not drawn); false for a rating's new range. */
  otherWay: boolean;
  label: string;
}

/** The days from `from` to `to` where a live version measures otherwise than the one before it. */
export function changesIn(s: Shown, from: Day, to: Day): Change[] {
  const out: Change[] = [];
  const live = liveVersions(s.def);
  for (let i = 1; i < live.length; i++) {
    const [before, v] = [live[i - 1]!, live[i]!];
    if (v.valid_from < from || v.valid_from > to || !otherMeasure(before, v)) continue;
    const otherWay = !sameMeasurement(before, v);
    const label = otherWay
      ? t('series.otherWayBefore')
      : t('series.rangeFrom', { min: fmt(v.min ?? 0), max: fmt(v.max ?? 0) });
    out.push({ day: v.valid_from, otherWay, label });
  }
  return out;
}

/**
 * The part of [from, to] measured another way before the shown version's run began (a new type or a unit of another
 * size): those days are left out of the chart, and a button shows them. Null when the range has none.
 */
export function measuredBefore(s: Shown, from: Day, to: Day): { from: Day; to: Day } | null {
  const run = segmentOf(s.def, s.version);
  if (!run || run.from <= from) return null;
  const all = segments(s.def);
  const before = all[all.findIndex((x) => x.from === run.from) - 1];
  if (!before || before.to === null || before.to < from) return null;
  return { from: before.from > from ? before.from : from, to: before.to < to ? before.to : to };
}

/** What one unit on the y-axis means. */
export function yLabelFor(s: Shown, gran: Gran): string {
  const v = s.version;
  if (s.summary === 'level') return t(gran === 'day' ? 'axis.level' : 'axis.levelWeek');
  if (s.summary === 'total')
    return t(gran === 'day' ? 'axis.perDay' : 'axis.perWeek', { unit: v.unit || t('axis.times') });
  if (s.summary === 'yes') return t(s.def.metric.better === 'lower' ? 'axis.daysPerWeek' : 'axis.daysDonePerWeek');
  if (v.type !== 'scale') {
    const unit = v.unit === 'h' ? t('axis.hours') : v.unit || s.short.toLowerCase();
    return gran === 'day' ? unit : t('axis.averagePerDay', { unit });
  }
  return t(gran === 'day' ? 'axis.rating' : 'axis.averageRating', { min: fmt(v.min ?? 0), max: fmt(v.max ?? 0) });
}

/** A level's name by its score: one in use on `day` first, else a retired one with that score. */
export function levelNameOf(s: Shown, score: number, day: Day = today()): string {
  const inUse = levelsOn(s.def, day).find((l) => l.score === score);
  return (inUse ?? s.def.levels.find((l) => l.score === score && l.deleted_at === null))?.name ?? fmt(score);
}

/** "6.5 h / week", "3.2 days / week", "7.4 h", "3 h 45 min", "7.25", "Moderate". */
export function valueText(s: Shown, v: number, gran: Gran): string {
  const day = gran === 'day';
  if (s.summary === 'level' && day) return levelNameOf(s, v);
  if (s.summary === 'total')
    return t(day ? 'value.amount' : 'value.amountPerWeek', { v: fmt1(v), unit: s.version.unit || t('axis.times') });
  if (s.summary === 'yes' || s.summary === 'level') return t(day ? 'value.days' : 'value.daysPerWeek', { v: fmt1(v) });
  return s.version.unit ? numText(s.version, v) : fmt(v);
}

/** Short unit for the months table row headers. */
export function unitShort(s: Shown): string {
  if (s.summary === 'total') return t('value.unitPerWeek', { unit: s.version.unit || '×' });
  if (s.summary === 'yes' || s.summary === 'level') return t('value.daysPerWk');
  return s.version.unit ? t('value.averageUnit', { unit: s.version.unit }) : t('value.average');
}

/** Trailing 7-day average for each day, over the days that count; null with fewer than 4 of them. */
export function rollingAverage(vals: readonly (number | null)[]): (number | null)[] {
  return vals.map((_, i) => {
    const w = counted(vals.slice(Math.max(0, i - 6), i + 1));
    return w.length >= 4 ? mean(w) : null;
  });
}
