/* How each metric is summed up over a range, on its readings (metrics/, ADR 0015): the version its values are shown
   with, its figure, how its goal did (from the store's kept judgements), the day / week / month buckets of the charts
   with their goal and ideal lines, and the words of its values and goals. No DOM.

   Defaults count once their day is over; a kept last value is only shown. Ratings are read by percentage on the
   range shown (today's). Only the days measured like the shown version count: a new type or a unit of another size
   starts afresh, so an average never mixes them. */
import type { UiIconName } from './icons/interface';
import {
  catOf,
  colorOf,
  dataStartDay,
  judgedOf,
  readingsIn,
  shortName,
  storeVersion,
  today,
  type CategoryWithSlot,
} from './data';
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
import {
  askedInAll,
  isJudgedByDays,
  isJudgedByTotal,
  totalOver,
  type AskedInAll,
  type RangeTotal,
  type TotalState,
} from './metrics/total';
import { isLimit } from './metrics/ring';
import type { Reading } from './metrics/reading';
import { convert } from './metrics/scale';
import { streaksOf, yesDays } from './metrics/streaks';
import { askedBy, askedOne, bothBeside, figureBeside, numBeside, type Asked } from './stats/apart';
import type { Day, GoalPeriod, MetricGoalRow, MetricVersionRow } from './model/types';
import {
  addDays,
  daysInclusive,
  fmt,
  listDays,
  mean,
  monthOf,
  monthShort,
  numText,
  plural,
  shortDate,
  uncapital,
  weekdayAbbr,
  WEEKDAYS,
  weekStartOf,
  type Counted,
} from './util';

/**
 * How a value or a range did against its goal: the ideal reached, the goal met, below it (or over a limit), half of it
 * or less (or a limit passed by half or more); 'missed', one day or period alone that wasn't reached; no goal or
 * nothing judged; nothing counted.
 */
export type Status = 'good' | 'ok' | 'low' | 'far' | 'missed' | 'neutral' | 'empty';
/**
 * Which way it fell short, for its sign and its words: below a goal, over a limit, a slip where nothing at all was asked,
 * outside "stay between", on either side of it, or 'off', "every N days" that didn't come in time.
 */
export type Side = 'below' | 'over' | 'slip' | 'outside' | 'off';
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
  /** What adds up, by day or by week, as `sub` says it; null for the others. */
  rate: number | null;
  /** The days that count, measured like the shown version: a value logged, or a default once its day is over. */
  counted: number;
  /** The days of the range from the metric's first day. */
  days: number;
}

/**
 * What a number for a day, or for a whole week, month or year, is read against: the goal's own number, when it asks
 * for that very thing, and how it went. Null when nothing is to be told apart (stats/apart.ts).
 */
export function askedPer(s: Shown, how: GoalSummary | null, per: GoalPeriod, n: number): Asked | null {
  const bounds = how && boundsPer(s, how.goal, how.version, per);
  return bounds && { ...bounds, met: isMet(how.status) ?? askedBy(n, bounds.low, bounds.high).met };
}

/** What a whole range adds up to, against what was asked of it. */
export function askedWhole(s: Shown, how: GoalSummary | null, n: number): Asked | null {
  if (!how) return null;
  const { total, period, goal, status } = how;
  if (total) {
    if (total.asked === null || total.measure !== (s.summary === 'total' ? 'total' : 'days')) return null;
    const asked = askedOne(n, total.asked, total.limit);
    return { ...asked, met: isMet(status) ?? asked.met };
  }
  return period ? askedPer(s, how, goal.period, n) : null;
}

/** How a judged status reads: met or not; null for one that says neither. */
const isMet = (status: Status): boolean | null =>
  status === 'good' || status === 'ok' ? true : status === 'neutral' || status === 'empty' ? null : false;

/** A goal's own number for a day, or for a whole week, month or year; null when it asks for something else. */
export function boundsPer(
  s: Shown,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  per: GoalPeriod,
): Pick<Asked, 'low' | 'high'> | null {
  const kind = goalKind(goal);
  if (kind === 'none' || goal.every_days !== null || !sameMeasurement(version, s.version)) return null;
  if (kind === 'days') {
    if (s.summary !== 'yes' || goal.period !== per || goal.days_count === null) return null;
    return goal.days_limit === 'at_most' ? { low: null, high: goal.days_count } : { low: goal.days_count, high: null };
  }
  if ((s.summary !== 'total' && s.summary !== 'average') || goal.target === null) return null;
  // An average is of days, whatever it is worked out over.
  if ((kind === 'total' ? goal.period : 'day') !== per) return null;
  const [target, high] = [goal.target, goal.target_high].map((n) => (n === null ? null : onShown(s, version, n)));
  if (goal.direction === 'between') return { low: target!, high: high! };
  return goal.direction === 'at_most' ? { low: null, high: target! } : { low: target!, high: null };
}

/** A goal for what a whole week comes to, not for a day's average: what adds up is then said by week too, beside it. */
export function isByWeek(s: Shown, to: Day): boolean {
  const now = today();
  const goal = goalOn(s.def, to < now ? to : now);
  return (
    !!goal &&
    goal.direction !== 'none' &&
    goal.every_days === null &&
    judgedOver(goal) === 'week' &&
    goalKind(goal) !== 'average'
  );
}

/** What adds up over some days: over the ones that count, by day or, for a goal by week, by week. */
export function rateOf(total: number, counted: number, byWeek: boolean): number {
  const perDay = counted ? total / counted : 0;
  return byWeek ? perDay * 7 : perDay;
}

/**
 * One metric over [from, to]: its figure, the line under it, and how its goal did. `long` is a range of two weeks or
 * more once it is over: a month on its third day says "a week" for a goal by week too, as it will at its end.
 */
export function statOf(s: Shown, from: Day, to: Day, long = daysInclusive(from, to) >= 14): Stat {
  const start = startIn(s.def, from, to);
  if (start === null) {
    return {
      shown: s,
      value: null,
      main: '—',
      sub: t('stat.notTracked'),
      goal: null,
      status: 'empty',
      rate: null,
      counted: 0,
      days: 0,
    };
  }
  const dv = dayValues(s, start, to);
  const vals = counted(dv.v);
  const n = dv.days.length;
  const v = s.version;
  const goal = goalSummary(s, from, to);
  let value: number | null;
  let main = '—';
  let sub = '';
  let rate: number | null = null;
  if (s.summary === 'total') {
    const total = sum(vals);
    value = vals.length ? total : null;
    main = numBeside(v, total, askedWhole(s, goal, total));
    const byWeek = long && isByWeek(s, to);
    if (vals.length) rate = rateOf(total, vals.length, byWeek);
    sub = rate === null ? t('stat.nothingLogged') : rateText(s, goal, rate, byWeek);
  } else if (s.summary === 'average') {
    const avg = mean(vals);
    value = avg;
    if (avg !== null) {
      const asked = askedPer(s, goal, 'day', avg);
      main = v.type === 'scale' ? figureBeside(avg, asked, 2) + ' / ' + fmt(v.max ?? 0) : numBeside(v, avg, asked);
    }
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
  const status: Status = !vals.length ? 'empty' : goal ? goal.status : 'neutral';
  return { shown: s, value, main, sub, goal, status, rate, counted: vals.length, days: n };
}

/** "2.03 cups a day on average", "6.3 h per week on average". */
export const rateText = (s: Shown, how: GoalSummary | null, rate: number, byWeek: boolean): string =>
  t(byWeek ? 'stat.perWeek' : 'stat.perDay', {
    v: numBeside(s.version, rate, askedPer(s, how, byWeek ? 'week' : 'day', rate), byWeek ? 1 : undefined),
  });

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

/** What a range has of what it is asked. A limit's ring empties, any other's fills. */
export interface Reached {
  value: number;
  asked: number;
  ideal: number | null;
  limit: boolean;
  /** Where the counting starts: the lowest a day can be for an average ("−5 to 5"), 0 for anything that adds up. */
  from: number;
}

/**
 * A goal over a range, as the cards, the months and the Timeline say it (ADR 0022; design/judging.md, "A period that is
 * over, in Stats").
 */
export interface GoalSummary {
  /** The goal in force on the range's last day (or today), and the version its numbers are in. */
  goal: MetricGoalRow;
  version: MetricVersionRow;
  /** "12 of 12 days · goal met in 3 of 4 weeks", "1 of 3 days so far", "No slips". */
  text: string;
  /** Its first part alone, for a label with little room: "12 of 12 days". */
  brief: string;
  status: Status;
  side: Side;
  /** True while nothing is decided and a period still running could: its progress so far. */
  open: boolean;
  /** The goal's one period that covers the whole range, running or over; null for a goal by day, or for several. */
  period: Judged | null;
  /** What was reached against what was asked, or the periods met of those it takes: the card's ring. */
  reached: Reached | null;
  /** What was reached and asked, for a range judged by its total. */
  total: RangeTotal | null;
  /** The days that met it, of the ones it asked for; null for a goal that isn't counted in days, or with none judged. */
  days: { met: number; of: number } | null;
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

export function sideOf(g: MetricGoalRow): Side {
  if (g.direction === 'none') return 'slip';
  if (g.every_days !== null) return 'off';
  return g.direction === 'between' ? 'outside' : isLimit(g) ? 'over' : 'below';
}

/** "Stay between", "every N days" and "none at all" don't add up: they are read by their own periods. */
const addsUp = (g: MetricGoalRow): boolean => sideOf(g) === 'below' || sideOf(g) === 'over';

const OF_TOTAL: Record<TotalState, Status> = { ideal: 'good', met: 'ok', below: 'low', far: 'far' };

/**
 * How the goal did over [from, to], in one of two views (ADR 0022). Over two dates picked by hand, `picked`, it is
 * always by its total once they are more than a week: what they add up to, against the goal for that many days (ADR 0024).
 *
 * Close up, a week or a part of a month: each period it touches that was judged counts once ("goal met in 3 of 4
 * weeks"), in the unit of the goal at the range's end and only since that unit last changed. The ideal or the goal is
 * reached when at least half of them did; one period alone says its own result.
 *
 * From far away, a calendar month or longer: by its total, however it was spread (metrics/total.ts), with the periods
 * after it.
 *
 * In both, a range inside one period still running shows its progress so far, and says it was missed only once that is
 * certain; and one with no finished period missed never falls short: it is met, or not judged yet.
 */
export function goalSummary(s: Shown, from: Day, to: Day, picked = false): GoalSummary | null {
  const now = today();
  const judgeDay = to < now ? to : now;
  const goal = goalOn(s.def, judgeDay);
  const version = versionOn(s.def, judgeDay);
  if (!goal || !version) return null;
  if (goal.direction === 'none') return slipsSummary(s, goal, version, from, to);
  const results = inGoalUnit(s.def, overlapping(judgedOf(s.def).results, from, to), judgeDay);
  const only = results.length === 1 ? results[0]! : null;
  const covers = only && only.start <= from && only.end >= to;
  const period = covers && (judgedOver(only.goal) !== 'day' || only.goal.every_days !== null) ? only : null;
  const byDays = picked && isJudgedByDays(from, to) && addsUp(goal);
  if (period && period.end >= now && !byDays) return progressSummary(s, period, version);
  const byTotal = isJudgedByTotal(from, to, now, dataStartDay());
  if (byDays || (byTotal && addsUp(goal))) {
    const readings = readingsIn(s.def, from, judgeDay);
    const range = { def: s.def, from, to: judgeDay, today: now, goal, version, periods: results, readings };
    return totalSummary(s, goal, version, totalOver({ ...range, picked: byDays }), to >= now, byDays);
  }
  const judged = results.filter((j) => DECIDED.has(j.verdict));
  const met = judged.filter((j) => j.verdict === 'met').length;
  const ideal = judged.filter((j) => j.ideal).length;
  const byDay = judgedOver(goal) === 'day' && goal.every_days === null && judged.length > 0;
  const days = byDay ? { met, of: judged.length } : null;
  const base = { goal, version, side: sideOf(goal), period, total: null, days };
  const open = results.some((j) => j.end >= now);
  const nothing = { ...base, status: 'neutral', open, reached: null } as const;
  if (!judged.length) return { ...nothing, text: notJudged(open), brief: notJudged(open) };
  const text = periodsText(goal, judged);
  // One day or period alone is as the Log says it: reached or not. More of them, and a month of them, fall short.
  const missed = judged.length === 1 && !byTotal ? judged[0]!.verdict === 'missed' : false;
  const short = judged.some((j) => j.verdict === 'missed' && j.end < now);
  const status: Status | null =
    goal.ideal !== null && ideal * 2 >= judged.length
      ? 'good'
      : met * 2 >= judged.length
        ? 'ok'
        : missed
          ? 'missed'
          : short
            ? 'low'
            : null;
  if (!status) return { ...nothing, text: text + ' · ' + uncapital(notJudged(open)), brief: text };
  // Half of them are enough, so half of them close the ring.
  const reached = { value: met, asked: judged.length / 2, ideal: null, limit: false, from: 0 };
  return { ...base, text, brief: text, status, open: false, reached };
}

/** The days of a range up to today, `from` to `to`, and the whole of it, `first` to `last`. */
export interface WholeRange {
  from: Day;
  to: Day;
  first: Day;
  last: Day;
  /** Two dates picked by hand. */
  picked?: boolean;
}

/** What a whole range asks of what a total or a yes or no adds up to in it (metrics/total.ts); null with no line for it. */
export function askedOf(s: Shown, { from, to, first, last, ...whole }: WholeRange): AskedInAll | null {
  const now = today();
  const judgeDay = to < now ? to : now;
  const goal = goalOn(s.def, judgeDay);
  const version = versionOn(s.def, judgeDay);
  if (!goal || !version || !sameMeasurement(version, s.version)) return null;
  const periods = inGoalUnit(s.def, overlapping(judgedOf(s.def).results, from, judgeDay), judgeDay);
  const readings = readingsIn(s.def, from, judgeDay);
  const picked = !!whole.picked && isJudgedByDays(from, to);
  const range = { def: s.def, from, to: judgeDay, today: now, goal, version, periods, readings, picked };
  return askedInAll(range, first, last);
}

/** "Not judged yet" while a period could still decide it, "Not judged" once all are over. */
const notJudged = (open: boolean): string => t(open ? 'goal.notJudged' : 'goal.neverJudged');

/** "Goal met in 3 of 4 weeks · ideal in 1": the goal's own periods, each judged alone. */
function periodsText(goal: MetricGoalRow, judged: readonly Judged[]): string {
  const unit = goal.every_days !== null ? 'time' : judgedOver(goal);
  const met = judged.filter((j) => j.verdict === 'met').length;
  const ideal = goal.ideal === null ? '' : ' · ' + t('goal.idealIn', { count: judged.filter((j) => j.ideal).length });
  return t('goal.met.' + unit, { met, count: judged.length }) + ideal;
}

/**
 * What comes after the total of two picked dates: the ideal for that many days, as the goal's own words say a week's or
 * a month's, and the rule that decided where it wasn't the sum: "18.5 of 12.9 h · ideal 20.6 h", "8 of 12.9 h · every
 * week was met". How many weeks were met is left out: the dates cut them, and a week is judged with the days outside.
 */
function pickedWords(goal: MetricGoalRow, total: RangeTotal, ideal: string | null): string[] {
  const unit = judgedOver(goal);
  const words = ideal === null ? [] : [t('goal.ideal', { v: ideal })];
  if (total.rule === 'every') words.push(t((total.state === 'ideal' ? 'goal.everyIdeal.' : 'goal.every.') + unit));
  const decided = total.periods.some((j) => DECIDED.has(j.verdict));
  if (total.rule === 'none missed' && decided) words.push(t('goal.noneMissed.' + unit));
  return words;
}

/**
 * A month or longer: its total first, then its periods: "12 of 12 days · goal met in 3 of 4 weeks". Two picked dates say
 * those only when they decide by themselves, or beside an average.
 */
function totalSummary(
  s: Shown,
  goal: MetricGoalRow,
  version: MetricVersionRow,
  total: RangeTotal,
  soFar: boolean,
  picked: boolean,
): GoalSummary {
  const { measure, state, value, asked, limit } = total;
  const unit = judgedOver(goal);
  const open = state === null && total.running;
  const status = state === null ? 'neutral' : OF_TOTAL[state];
  // The goal's numbers are in its version's measure; the page shows them on the range shown.
  const shown = (n: number) => (measure === 'days' ? n : onShown(s, version, n));
  const words = (n: number) => (measure === 'days' ? plural(n, 'day') : numText(s.version, shown(n)));
  const told =
    value === null || asked === null || measure === 'days'
      ? null
      : bothBeside(s.version, shown(value), shown(asked), limit, isMet(status));
  const parts: string[] = [];
  if (value !== null && measure === 'average') {
    const said = { v: told?.full ?? words(value), days: plural(total.days, 'day') };
    parts.push(t(soFar && total.whole === null ? 'goal.averageOverSoFar' : 'goal.averageOver', said));
  } else if (value !== null && asked !== null) {
    const v = limit ? (told?.full ?? words(value)) : (told?.bare ?? fmt(value));
    const of = { v, of: told?.of ?? words(asked) };
    const running = soFar && total.whole === null;
    parts.push(
      limit ? t(running ? 'goal.soFarAtMost' : 'goal.sumAtMost', of) : t(running ? 'goal.soFar' : 'goal.sum', of),
    );
  }
  if (parts.length && total.whole !== null) parts[0] += ' ' + t('goal.whole.' + unit, { count: total.whole });
  const judged = total.periods.filter((j) => DECIDED.has(j.verdict));
  if (picked && parts.length && measure !== 'average') {
    parts.push(...pickedWords(goal, total, total.ideal === null ? null : words(total.ideal)));
  }
  // Its days are the periods of a yes or no asked for each day: they are said once.
  else if (judged.length && !(unit === 'day' && measure === 'days' && parts.length)) {
    parts.push(periodsText(goal, judged));
  }
  if (total.unanswered) parts.push(t('goal.unanswered', { count: total.unanswered }));
  if (state === null) parts.push(notJudged(total.running));
  const reached: Reached | null =
    value === null || asked === null
      ? null
      : { value, asked, ideal: total.ideal, limit, from: measure === 'average' ? (version.min ?? 0) : 0 };
  const text = parts.map((x, i) => (i ? uncapital(x) : x)).join(' · ');
  // The days that met a daily limit are counted to reach them all, so fewer are below it, not over.
  return {
    goal,
    version,
    text,
    brief: parts[0]!,
    status,
    side: limit ? 'over' : 'below',
    open,
    period: null,
    reached,
    total,
    days: measure === 'days' && value !== null && asked !== null ? { met: value, of: asked } : null,
  };
}

/** A period still running: how far it got, against the whole goal. */
function progressSummary(s: Shown, j: Judged, version: MetricVersionRow): GoalSummary {
  const goal = j.goal;
  const kind = goalKind(goal);
  const status: Status =
    j.verdict === 'met' ? (j.ideal ? 'good' : 'ok') : j.verdict === 'missed' ? 'missed' : 'neutral';
  const open = j.verdict === 'open' || j.verdict === 'undecided';
  const base = { goal, version, status, side: sideOf(goal), open, period: j, reached: null, total: null, days: null };
  const saying = (text: string): GoalSummary => ({ ...base, text, brief: text });
  if (goal.every_days !== null) return saying(t('goal.dueBy', { date: shortDate(j.end) }));
  const lower = goal.direction === 'at_most' || goal.days_limit === 'at_most';
  const done = j.value ?? 0;
  if (kind === 'days') {
    const need = goal.days_count!;
    const text = lower
      ? t('goal.soFarAtMost', { v: plural(done, 'day'), of: plural(need, 'day') })
      : t('goal.soFar', { v: done, of: plural(need, 'day') });
    return saying(text);
  }
  const on = (n: number) => onShown(s, version, n);
  const { full, of } = bothBeside(s.version, on(done), on(goal.target ?? 0), lower, open ? null : isMet(status));
  if (kind === 'average') return saying(j.value === null ? t('goal.nothingYet') : t('goal.averageSoFar', { v: full }));
  return saying(t(lower ? 'goal.soFarAtMost' : 'goal.soFar', { v: full, of }));
}

/** "None at all": the slips in the range; ✓ while none of them broke a streak. */
function slipsSummary(s: Shown, goal: MetricGoalRow, version: MetricVersionRow, from: Day, to: Day): GoalSummary {
  const slips = judgedOf(s.def).slips;
  const inRange = (d: Day) => d >= from && d <= to;
  const count = slips?.slips.filter(inRange).length ?? 0;
  const broke = slips?.breaks.some(inRange) ?? false;
  const brief = count ? t('goal.slips', { count }) : t('goal.noSlips');
  let text = brief;
  if (to === today() && slips?.daysSinceSlip != null)
    text += ' · ' + t('goal.sinceSlip', { count: slips.daysSinceSlip });
  const status = broke ? 'low' : 'ok';
  const days = daysInclusive(startIn(s.def, from, to) ?? from, to);
  const reached = { value: days - count, asked: days, ideal: null, limit: false, from: 0 };
  return {
    goal,
    version,
    text,
    brief,
    status,
    side: sideOf(goal),
    open: false,
    period: null,
    reached,
    total: null,
    days: null,
  };
}

/** A goal's number on the shown version: a rating's by percentage, on the range shown. */
export function onShown(s: Shown, goalVersion: MetricVersionRow, n: number): number {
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
export function weekdaysText(bits: number): string {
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

/** "Ideal", "Goal met", "Below the goal", "Far past the limit", "Not reached", "In progress", "Logged", "No data". */
export function statusWord(status: Status, open = false, side: Side = 'below'): string {
  if (open) return t('status.open');
  if (status === 'low' || status === 'missed') return t('status.' + status + '.' + side);
  if (status === 'far') return t(side === 'over' ? 'status.far.over' : 'status.far.below');
  return t('status.' + status);
}

/** A limit that was passed, or a slip: never an arrow down, which would say that it was too little. */
export const PAST_LIMIT: UiIconName = 'circle-exclamation-point';

const STATUS_ICONS: Record<Status, UiIconName | null> = {
  good: 'star',
  ok: 'circle-check',
  low: 'arrow-down',
  far: 'chevrons-down',
  missed: 'minus',
  neutral: null,
  empty: 'circle-dashed',
};
/** The sign that goes with a status' word, so its colour never says it alone; null for "Logged", which is no result. */
export function statusIcon(status: Status, open: boolean, side: Side): UiIconName | null {
  if (open) return 'hourglass';
  const short = status === 'low' || status === 'far' || status === 'missed';
  if (short && (side === 'over' || side === 'slip')) return PAST_LIMIT;
  // Outside a range several weeks can miss on both sides, so it has no direction.
  return short && side === 'outside' ? 'minus' : STATUS_ICONS[status];
}

// ------------------------------------------------------------ buckets (day / week / month)
export const granFor = (from: string, to: string): Gran => {
  const n = daysInclusive(from, to);
  return n <= 45 ? 'day' : n <= 200 ? 'week' : 'month';
};

/** A day, a calendar week (keyed by its first day) or a calendar month ('YYYY-MM'), with its days. */
export interface Bucket {
  readonly key: string;
  readonly days: readonly string[];
}

/** The last ranges split: every card of Stats asks for the same few, and with 200 metrics that was half its time. */
const SPLIT = new Map<string, readonly Bucket[]>();
const SPLITS_KEPT = 40;

/** The days from `from` to `to` by day, calendar week or month: the same list to whoever asks, never to be changed. */
export function bucketsOf(from: string, to: string, gran: Gran): readonly Bucket[] {
  const id = [from, to, gran].join(' ');
  let kept = SPLIT.get(id);
  if (!kept) {
    kept = split(from, to, gran);
    if (SPLIT.size >= SPLITS_KEPT) SPLIT.clear();
    SPLIT.set(id, kept);
  }
  return kept;
}

function split(from: string, to: string, gran: Gran): Bucket[] {
  const out: { key: string; days: string[] }[] = [];
  for (const d of listDays(from, to)) {
    const key = gran === 'day' ? d : gran === 'week' ? weekStartOf(d) : monthOf(d);
    const last = out.at(-1);
    if (last?.key === key) last.days.push(d);
    else out.push({ key, days: [d] });
  }
  return out;
}

export const bucketShort = (b: Bucket, gran: Gran): string => (gran === 'month' ? monthShort(b.key) : shortDate(b.key));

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

/** "6.5 h / week", "3.2 days / week", "7.4 h", "3 h 45 min", "7.25", "Moderate"; told apart from what is `asked`. */
export function valueText(s: Shown, v: number, gran: Gran, asked: Asked | null = null): string {
  const day = gran === 'day';
  if (s.summary === 'level' && day) return levelNameOf(s, v);
  if (s.summary === 'total')
    return t(day ? 'value.amount' : 'value.amountPerWeek', {
      v: figureBeside(v, asked, 1),
      unit: s.version.unit || t('axis.times'),
    });
  if (s.summary === 'yes' || s.summary === 'level')
    return t(day ? 'value.days' : 'value.daysPerWeek', { v: figureBeside(v, asked, 1) });
  return s.version.unit ? numBeside(s.version, v, asked) : figureBeside(v, asked, 2);
}

/** Trailing 7-day average for each day, over the days that count; null with fewer than 4 of them. */
export function rollingAverage(vals: readonly (number | null)[]): (number | null)[] {
  return vals.map((_, i) => {
    const w = counted(vals.slice(Math.max(0, i - 6), i + 1));
    return w.length >= 4 ? mean(w) : null;
  });
}
