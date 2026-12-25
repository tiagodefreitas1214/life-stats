// What the back of a card in Stats says, with no DOM: each metric's records as rows of words, from its readings and its
// goal judged (the store keeps both, data.ts), which of them the small back shows, the years to pick from, the range a
// choice covers, and the Logging card's own: the days that count as fully logged. The numbers of a series come from
// calc.ts; the goal's streaks from metrics/streaks.ts and slips.ts.
import { DEFS, judgedOf, loggedDay, loggedDays, readingOn, readingsIn, today, type Judgements } from '../data';
import { t } from '../i18n';
import { daysFrom } from '../metrics/calendar';
import { firstDay, goalOn, levelsOn, noneLevelOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalKind, goalValue, inGoalUnit, judgedOver, meets } from '../metrics/goals';
import type { Reading } from '../metrics/reading';
import { streaksOf as goalStreaks, type Streak } from '../metrics/streaks';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { addDays, fmt, fmtDate, monthName, monthOf, numText, plural, weekStartOf, type Counted } from '../util';
import {
  EPS,
  MIN_MONTH,
  MIN_WEEK,
  bestPeriod,
  extremeDay,
  mostFrequent,
  periodsOf,
  seriesOf,
  steadiestWeek,
  streaksOf,
  valuesIn,
  type BestPeriod,
  type Series,
  type Streaks,
} from './calc';

// ------------------------------------------------------------ dates and runs in words

const sameYear = (a: string, b: string) => a.slice(0, 4) === b.slice(0, 4);
const dayText = (d: string) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
/** "7 Nov 2026", "3–9 Nov 2026", "28 Oct – 3 Nov 2026", "28 Dec 2026 – 3 Jan 2027". */
export function spanText(from: string, to: string): string {
  const full = (d: string) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
  if (from === to) return full(from);
  if (!sameYear(from, to)) return full(from) + ' – ' + full(to);
  if (monthOf(from) === monthOf(to)) return fmtDate(from, { day: 'numeric' }) + '–' + full(to);
  return fmtDate(from, { day: 'numeric', month: 'short' }) + ' – ' + full(to);
}
const tiesText = (r: { ties: number } | null) =>
  r && r.ties > 1 ? ' · ' + t('records.reached', { times: plural(r.ties, 'time') }) : '';

type End = 'best' | 'worst' | 'highest' | 'lowest';

/** The two ends: best and worst where the metric says which way is better, otherwise highest and lowest. */
function ends(def: MetricDef): { high: End; low: End } {
  if (def.metric.better === 'higher') return { high: 'best', low: 'worst' };
  if (def.metric.better === 'lower') return { high: 'worst', low: 'best' };
  return { high: 'highest', low: 'lowest' };
}

/** "now 3 · best 12". */
const nowAndBest = (now: number, best: number) => t('records.nowBest', { now, best });
/** "best: 3–9 Nov 2026" while a current run is shown, otherwise just the span. */
const bestWhen = (span: string, now: boolean) => (now ? t('records.bestWhen', { span }) : span);

const runText = (s: Streaks, now: boolean, unit: Counted) =>
  now ? nowAndBest(s.current.len, s.longest!.len) : plural(s.longest!.len, unit);
const runWhen = (s: Streaks, now: boolean) =>
  s.longest ? bestWhen(spanText(s.longest.from, s.longest.to), now) + tiesText(s.longest) : '';

/** The longest of a goal's streaks, the most recent of equals, with how many reached its length. */
function longest(all: readonly Streak[]): (Streak & { ties: number }) | null {
  let best: (Streak & { ties: number }) | null = null;
  for (const s of all) {
    if (!best || s.count > best.count) best = { ...s, ties: 1 };
    else if (s.count === best.count) best = { ...s, ties: best.ties + 1 };
  }
  return best;
}

export interface RecordRow {
  label: string;
  value: string;
  when: string;
  /** `when` is a level's name, which the user wrote: shown as theirs, never as the page's words. */
  named?: true;
  /** What the back of a card shows before the rest: its two end days, then its streak (backRows). */
  first?: 'high' | 'low' | 'streak';
}

const HIGH = { first: 'high' } as const;
const LOW = { first: 'low' } as const;
const STREAK = { first: 'streak' } as const;
const FIRST = [HIGH.first, LOW.first, STREAK.first];

/**
 * The few records the back of a card has room for: its best and its worst day and its goal's streak, then the others in
 * their order. A worst day that is as good as the best one says nothing yet.
 */
export function backRows(rows: readonly RecordRow[], count: number): RecordRow[] {
  const of = (which: RecordRow['first']) => rows.find((r) => r.first === which);
  const first = FIRST.map(of).filter(
    (r): r is RecordRow => !!r && !(r.first === 'low' && r.value === of('high')?.value),
  );
  return [...first, ...rows.filter((r) => !r.first)].slice(0, count);
}

// ------------------------------------------------------------ one metric's records

/** Where a metric's records read its days: the store's, or a log of its own (the editor's preview of a goal). */
export interface RecordSource {
  readingsIn(def: MetricDef, from: Day, to: Day): Reading[];
  readingOn(def: MetricDef, day: Day): Reading;
  judged(def: MetricDef): Judgements;
}

const STORE: RecordSource = { readingsIn: (def, from, to) => readingsIn(def, from, to), readingOn, judged: judgedOf };

/** One metric over the range, and what its rows are made with; `add` puts a row in its card. */
interface Card {
  def: MetricDef;
  src: RecordSource;
  /** Today's version: what the values are measured and shown with. Days measured another way don't count. */
  ref: MetricVersionRow;
  /** Today's goal, or null. */
  goal: MetricGoalRow | null;
  range: { from: Day; to: Day; now: boolean };
  readings: readonly Reading[];
  /**
   * One item per day: its counted value on today's measurement (a rating on today's range, a yes/no's 1 or 0, a
   * level's score), undefined when it doesn't count (blank, skipped, paused, a kept last value, another measurement).
   */
  series: Series<number>;
  /**
   * The days a run of days walks: blank, skipped, paused (a value logged on one too) and kept-last days left out, as
   * they neither add nor break.
   */
  runDays: Series<number>;
  /** A value in the metric's own unit: "7.5 h", "3 h 45 min", "4,500"; a rating as a number. */
  val: (v: number) => string;
  add: (label: string, value: string, when?: string, more?: Pick<RecordRow, 'named' | 'first'>) => void;
}

/** What doesn't count and doesn't break a run of days either (the spec's "Streaks"). */
const QUIET = new Set<Reading['kind']>(['blank', 'skipped', 'paused', 'last']);

/**
 * A metric's record rows over the range: [{ label, value, when }], from its first day within the range; none when
 * nothing was logged in it. A rating is read on today's range, and only days measured as today count.
 */
export function metricRows(def: MetricDef, { from, to, now }: Range, src: RecordSource = STORE): RecordRow[] {
  const first = firstDay(def);
  const day = today();
  const ref = versionOn(def, day);
  if (from === undefined || first === null || !ref) return [];
  const start = first > from ? first : from;
  if (start > to) return [];
  const readings = src.readingsIn(def, start, to);
  const value = (r: Reading) => goalValue(r, ref) ?? undefined;
  if (!readings.some((r) => r.kind === 'logged' && value(r) !== undefined)) return [];
  const rows: RecordRow[] = [];
  const c: Card = {
    def,
    src,
    ref,
    goal: goalOn(def, to < day ? to : day),
    range: { from: start, to, now },
    readings,
    series: readings.map((r) => ({ day: r.day, v: value(r) })),
    runDays: readings.filter((r) => !QUIET.has(r.kind) && !r.paused).map((r) => ({ day: r.day, v: value(r) })),
    val: (v) => (ref.type === 'number' ? numText(ref, v) : fmt(v)),
    add: (label, value, when = '', more) => void rows.push({ label, value, when, ...more }),
  };
  if (c.goal && goalKind(c.goal) === 'none') quitRecords(c);
  else if (ref.type === 'bool') yesNoRecords(c);
  else if (ref.type === 'level') levelRecords(c);
  else if (ref.type === 'number' && def.metric.summary === 'total') totalRecords(c);
  else averageRecords(c);
  return rows;
}

/** Runs of days in the card where `ok` holds; a run reaching today, still open, is "through yesterday". */
const runsOf = (c: Card, ok: (v: number) => boolean) => streaksOf(c.runDays, ok, c.range.now);

/** A yes/no: days in a row with a yes (or without, when less is better and there is no goal), the most in a week and
    a month, the goal's streak, and the last time for one counted plainly. */
function yesNoRecords(c: Card) {
  const { def, goal, range } = c;
  if (def.metric.better === 'lower' && !goal) {
    const s = runsOf(c, (v) => v === 0);
    if (s.longest) c.add(t('records.daysWithout'), runText(s, range.now, 'day'), runWhen(s, range.now));
    mostInPeriods(c, c.series, (n) => plural(n, 'day'));
    lastTime(c, (v) => v === 1);
    return;
  }
  // Days in a row say something next to a goal of days a week; a daily, set-weekday or every-N goal has its own.
  if (!goal || goalKind(goal) === 'days') {
    const s = runsOf(c, (v) => v === 1);
    if (s.longest) {
      const open =
        range.now && s.current.throughYesterday && s.current.len ? ' · ' + t('records.throughYesterday') : '';
      c.add(t('records.daysInRow'), runText(s, range.now, 'day'), runWhen(s, range.now) + open);
    }
  }
  mostInPeriods(c, c.series, (n) => plural(n, 'day'));
  goalRecords(c);
}

/** True when a level reading is above the "none" level of its day: a day "with any". */
const above = (c: Card, day: Day, v: number) => v > (noneLevelOn(c.def, day)?.score ?? -Infinity);

/** Levels: without a goal, days in a row without, the most days with any and the last time; the goal's streak; and
    the days at each level in use today. */
function levelRecords(c: Card) {
  const { def, goal, range } = c;
  if (!goal && def.metric.better !== 'higher') {
    const any = (s: Series<number>) =>
      s.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : +above(c, x.day, x.v) }));
    const s = streaksOf(any(c.runDays), (v) => v === 0, range.now);
    if (s.longest) c.add(t('records.daysWithout'), runText(s, range.now, 'day'), runWhen(s, range.now));
    mostInPeriods(c, any(c.series), (n) => plural(n, 'day'));
    lastTime(c, (v, day) => above(c, day, v));
  }
  goalRecords(c);
  byLevel(c);
}

/** "490 bad · 978 ok · 35 good", of the days counted. */
function byLevel(c: Card) {
  const levels = levelsOn(c.def, today()).sort((a, b) => a.score - b.score);
  const counted = c.series.filter((x) => x.v !== undefined);
  if (!levels.length || !counted.length) return;
  c.add(
    t('records.byLevel'),
    levels.map((l) => fmt(counted.filter((x) => x.v === l.score).length) + ' ' + l.name.toLowerCase()).join(' · '),
    t('records.ofDays', { count: counted.length }),
  );
}

/** The last day whose value `is` holds; a level's name with it. */
function lastTime(c: Card, is: (v: number, day: Day) => boolean) {
  const last = [...c.series].reverse().find((x) => x.v !== undefined && is(x.v, x.day));
  const level = last && c.ref.type === 'level' ? (c.src.readingOn(c.def, last.day).level?.name ?? '') : '';
  c.add(t('records.lastTime'), last ? dayText(last.day) : t('records.notYet'), level, level ? { named: true } : {});
}

/** A total (study, coffee): the end day, the most in a week and in a month, and the goal's streak. */
function totalRecords(c: Card) {
  const hi = extremeDay(c.series, 'high');
  if (hi) c.add(t('records.day.' + ends(c.def).high), c.val(hi.value), dayText(hi.day) + tiesText(hi), HIGH);
  mostInPeriods(c, c.series, c.val);
  goalRecords(c);
}

/** Averages and ratings: the goal's streak, the two ends, the end weeks and months, and for a rating the value given
    most often and the steadiest week. */
function averageRecords(c: Card) {
  goalRecords(c);
  extremeDays(c);
  extremeWeeks(c);
  extremeMonths(c);
  if (c.ref.type === 'scale') ratingRecords(c);
}

/**
 * The goal's streak in its own period (days, weeks, months, years, or times for "every N days"), the days in a row
 * that met a "days a week" goal's daily condition, and how many periods reached the ideal. Periods are judged by the
 * goal in force then, so a target that changed is followed as it was; only those in the unit of the goal at the
 * range's end count, since that unit last changed.
 */
function goalRecords(c: Card) {
  const { goal, range } = c;
  if (!goal) return;
  const now = today();
  const inRange = c.src.judged(c.def).results.filter((j) => j.end >= range.from && j.start <= range.to);
  const results = inGoalUnit(c.def, inRange, range.to < now ? range.to : now);
  const unit: Counted = goal.every_days !== null ? 'time' : judgedOver(goal);
  const label = goal.every_days !== null ? t('records.onTime') : t('records.atGoal.' + unit);
  const runs = goalStreaks(results);
  const best = longest(runs.all);
  if (!best) c.add(label, t('records.notYet'), '', STREAK);
  else {
    const value = range.now ? nowAndBest(runs.current?.count ?? 0, best.count) : plural(best.count, unit);
    // This month, met early, ends on its last day: the span stops at today, never in days to come.
    if (best.end > now) best.end = now;
    c.add(label, value, bestWhen(spanText(best.start, best.end), range.now) + tiesText(best), STREAK);
  }
  conditionRecord(c, goal);
  if (goal.ideal !== null && goal.every_days === null) {
    const judged = results.filter((j) => j.verdict === 'met' || j.verdict === 'missed' || j.verdict === 'undecided');
    const ideal = judged.filter((j) => j.verdict === 'met' && j.ideal).length;
    if (judged.length)
      c.add(t('records.atIdeal.' + unit), plural(ideal, unit), t('records.outOf', { of: plural(judged.length, unit) }));
  }
}

/** For an amount or a rating with a goal of days a week: the days in a row that met its daily condition. */
function conditionRecord(c: Card, goal: MetricGoalRow) {
  if (c.ref.type === 'bool' || c.ref.type === 'level' || goalKind(goal) !== 'days' || goal.days_limit !== 'at_least')
    return;
  if (goal.direction !== 'at_least' && goal.direction !== 'at_most') return;
  const s = runsOf(c, (v) => meets(goal, v));
  if (!s.longest) return;
  const key = goal.direction === 'at_most' ? 'records.daysWithin' : 'records.daysAtLeast';
  c.add(t(key, { v: c.val(goal.target!) }), runText(s, c.range.now, 'day'), runWhen(s, c.range.now));
}

/**
 * "None at all": the streak (a slip within the rules doesn't break it, slips.ts), the last slip and how long ago, the
 * slips and how many broke a streak, and the most days with one in a week and a month; a level's days by level.
 */
function quitRecords(c: Card) {
  const slips = c.src.judged(c.def).slips;
  const { from, to, now } = c.range;
  if (!slips) return;
  const inRange = (d: Day) => d >= from && d <= to;
  const best = longest(slips.streaks.filter((s) => s.end >= from && s.start <= to));
  if (best) {
    const value = now ? nowAndBest(slips.current?.count ?? 0, best.count) : plural(best.count, 'day');
    c.add(t('records.streak'), value, bestWhen(spanText(best.start, best.end), now) + tiesText(best), STREAK);
  }
  const days = slips.slips.filter(inRange);
  const last = days.at(-1);
  const level = last && c.ref.type === 'level' ? c.src.readingOn(c.def, last).level?.name : undefined;
  const ago = last && now ? t('records.daysAgo', { count: daysFrom(last, today()) }) : undefined;
  c.add(t('records.lastSlip'), last ? dayText(last) : t('records.notYet'), [level, ago].filter(Boolean).join(' · '));
  c.add(t('records.slips'), fmt(days.length), t('records.broke', { count: slips.breaks.filter(inRange).length }));
  const slipDays = new Set(days);
  mostInPeriods(
    c,
    c.series.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : +slipDays.has(x.day) })),
    (n) => plural(n, 'day'),
  );
  if (c.ref.type === 'level') byLevel(c);
}

/** The highest and lowest day: best and worst when the metric says which way is better. */
function extremeDays(c: Card) {
  const e = ends(c.def);
  const hi = extremeDay(c.series, 'high');
  const lo = extremeDay(c.series, 'low');
  if (hi) c.add(t('records.day.' + e.high), c.val(hi.value), dayText(hi.day) + tiesText(hi), HIGH);
  if (lo) c.add(t('records.day.' + e.low), c.val(lo.value), dayText(lo.day) + tiesText(lo), LOW);
}

/** The highest and lowest calendar week on average, each with at least MIN_WEEK of its days counted. */
function extremeWeeks(c: Card) {
  const { series, val } = c;
  const e = ends(c.def);
  const whi = bestPeriod(series, 'week', 'mean', 'high', MIN_WEEK);
  const wlo = bestPeriod(series, 'week', 'mean', 'low', MIN_WEEK);
  const cover = (w: BestPeriod) => ' · ' + t('records.cover', { logged: w.logged, size: w.size });
  if (whi) c.add(t('records.week.' + e.high), val(whi.value), spanText(whi.from, whi.to) + cover(whi) + tiesText(whi));
  if (wlo && (!whi || Math.abs(wlo.value - whi.value) > EPS))
    c.add(t('records.week.' + e.low), val(wlo.value), spanText(wlo.from, wlo.to) + cover(wlo) + tiesText(wlo));
}

/** The highest and lowest calendar month on average, once two months have MIN_MONTH days counted. */
function extremeMonths(c: Card) {
  const { series, val } = c;
  const months = periodsOf(series, 'month').filter((p) => valuesIn(p.days).length >= MIN_MONTH);
  if (months.length < 2) return;
  const mhi = bestPeriod(series, 'month', 'mean', 'high', MIN_MONTH)!;
  const mlo = bestPeriod(series, 'month', 'mean', 'low', MIN_MONTH)!;
  c.add(
    t('records.months.' + ends(c.def).high),
    val(mhi.value) + ' · ' + val(mlo.value),
    monthName(mhi.key) + ' · ' + monthName(mlo.key),
  );
}

/** A rating: the value given most often, and the calendar week whose values spread least. */
function ratingRecords(c: Card) {
  const { series, val } = c;
  const f = mostFrequent(series);
  if (f)
    c.add(
      t('records.mostFrequent'),
      f.values.map(val).join(t('common.and')),
      t(f.values.length > 1 ? 'records.onDaysEach' : 'records.onDays', { count: f.count }),
    );
  const st = steadiestWeek(series, MIN_WEEK);
  if (st)
    c.add(
      t('records.steadiestWeek'),
      st.lo === st.hi
        ? t('records.everyDay', { v: val(st.lo) })
        : t('records.range', { lo: val(st.lo), hi: val(st.hi) }),
      t('records.weekOf', { span: spanText(st.from, st.from) }) + tiesText(st),
    );
}

/** The most in a calendar week and in a calendar month: yes-days, days with any, or the total. */
function mostInPeriods(c: Card, s: Series<number>, text: (n: number) => string) {
  const wk = bestPeriod(s, 'week', 'sum', 'high');
  if (wk && wk.value) c.add(t('records.mostInWeek'), text(wk.value), spanText(wk.from, wk.to) + tiesText(wk));
  const mo = bestPeriod(s, 'month', 'sum', 'high');
  if (mo && mo.value) c.add(t('records.mostInMonth'), text(mo.value), monthName(mo.key) + tiesText(mo));
}

// ------------------------------------------------------------ the years, and the days fully logged

/** The years with anything logged, oldest first. */
export const yearsLogged = (): string[] => [...new Set(loggedDays().map((d) => d.slice(0, 4)))].sort();

/**
 * Each day from `from` to `to`: true when it was saved and no metric's reading of it is a required value left
 * unanswered (a skip is an answer), false when one is, undefined when nothing was saved that day.
 */
function fullDays(from: Day, to: Day): Series<boolean> {
  const unanswered = new Set<Day>();
  for (const def of DEFS?.metrics ?? []) {
    for (const r of readingsIn(def, from, to)) if (r.kind === 'unanswered') unanswered.add(r.day);
  }
  return seriesOf(from, to, (d) => (loggedDay(d) ? !unanswered.has(d) : undefined));
}

/** A day counts as fully logged when it was saved and no required value is left unanswered (skipped counts). */
export const completeOn = (day: Day): boolean | undefined => fullDays(day, day)[0]!.v;

/** The days a choice covers: all time from where the data starts, or one year; never past today. */
export interface Range {
  /** Undefined only when there is no data at all (then there is nothing to show for all time). */
  from: string | undefined;
  to: string;
  /** The range ends today, so current streaks mean something. */
  now: boolean;
}

export function rangeOf(scope: string, start: Day | null, today: Day): Range {
  const from = scope === 'all' ? (start ?? undefined) : scope + '-01-01';
  const to = scope === 'all' || scope + '-12-31' > today ? today : scope + '-12-31';
  return { from, to, now: to === today };
}

/** How consistently the days themselves were logged, or null with no full day. */
export function loggingRow({ from, to, now }: Range): RecordRow | null {
  if (from === undefined || from > to) return null;
  const full = streaksOf(fullDays(from, to), (v) => v === true, now);
  if (!full.longest) return null;
  return {
    label: t('records.fullDays'),
    value: now ? nowAndBest(full.current.len, full.longest.len) : plural(full.longest.len, 'day'),
    when: bestWhen(spanText(full.longest.from, full.longest.to), now),
  };
}

/**
 * The Logging card's records: the longest run of fully logged days over all time, then each year's own once there are
 * two of them, the newest first.
 */
export function loggingRows(start: Day | null, today: Day): RecordRow[] {
  const all = loggingRow(rangeOf('all', start, today));
  if (!all) return [];
  const years = yearsLogged().reverse();
  const each = years.length < 2 ? [] : years.map((y) => ({ y, row: loggingRow(rangeOf(y, start, today)) }));
  return [all, ...each.flatMap(({ y, row }) => (row ? [{ ...row, label: t('records.inYear', { year: y }) }] : []))];
}

/** The days of a range that were fully logged, and each one's own answer; today counts only once it is. */
export function fullDaysIn(from: Day, to: Day): { full: number; of: number; days: (boolean | undefined)[] } {
  const days = fullDays(from, to).map((x) => x.v);
  const full = days.filter((v) => v === true).length;
  return { full, of: days.length - (to === today() && days.at(-1) !== true ? 1 : 0), days };
}

/** How many of the counted days its best week still needs, this week if it can: only until there is a first one. */
export function weekNeeds(def: MetricDef): number | null {
  const now = today();
  const ref = versionOn(def, now);
  const first = firstDay(def);
  if (!ref || first === null || isAdded(def, ref) || goalOn(def, now)?.direction === 'none') return null;
  const series = readingsIn(def, first, now).map((r) => ({ day: r.day, v: goalValue(r, ref) ?? undefined }));
  if (!series.some((x) => x.v !== undefined) || bestPeriod(series, 'week', 'mean', 'high', MIN_WEEK)) return null;
  const week = series.filter((x) => x.day >= weekStartOf(now));
  const missing = MIN_WEEK - valuesIn(week).length;
  const left = daysFrom(now, addDays(weekStartOf(now), 6)) + (week.at(-1)?.v === undefined ? 1 : 0);
  return missing <= left ? missing : MIN_WEEK;
}

/** What adds up or is counted in days has no average week. */
const isAdded = (def: MetricDef, ref: MetricVersionRow): boolean =>
  ref.type === 'bool' || ref.type === 'level' || (ref.type === 'number' && def.metric.summary === 'total');
