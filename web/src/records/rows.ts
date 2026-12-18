// What the Records tab says, with no DOM: each metric's records as rows of words, and the tab's own pieces (the years
// to pick from, the days that count as fully logged, the range a choice covers, the logging streak and the note).
// The numbers themselves come from calc.ts.
import { CONFIG, entries, firstLogged, isSkipped, levelOf, valueOf, weekStart } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { fmt, fmtDate, isHM, monthName, monthOf, numText, plural, type WeekStart } from '../util';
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
  weekRuns,
  type BestPeriod,
  type Dir,
  type Logged,
  type Point,
  type Series,
  type Streaks,
} from './calc';

// ------------------------------------------------------------ one metric's records, as text rows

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

/** Which way is better for this metric, from its goal; null when nothing says so. */
function directionOf(m: Metric): Dir | null {
  if (m.stat === 'countAtLeast') return 'high';
  if (!m.goal) return null;
  return m.goal.lowerIsBetter ? 'low' : 'high';
}

type End = 'best' | 'worst' | 'highest' | 'lowest';

/** The two ends: best/worst where a goal sets the direction, otherwise highest/lowest. */
function ends(m: Metric): { high: End; low: End } {
  const dir = directionOf(m);
  if (!dir) return { high: 'highest', low: 'lowest' };
  return dir === 'high' ? { high: 'best', low: 'worst' } : { high: 'worst', low: 'best' };
}

/** "now 3 · best 12", or "12 days" when the series doesn't reach today. */
const nowAndBest = (now: number, best: number) => t('records.nowBest', { now, best });
/** "best: 3–9 Nov 2026" while a current run is shown, otherwise just the span. */
const bestWhen = (span: string, now: boolean) => (now ? t('records.bestWhen', { span }) : span);

const runText = (s: Streaks, now: boolean, unit: 'day' | 'week' | 'night') =>
  now ? nowAndBest(s.current.len, s.longest!.len) : plural(s.longest!.len, unit);
const runWhen = (s: Streaks, now: boolean) =>
  s.longest ? bestWhen(spanText(s.longest.from, s.longest.to), now) + tiesText(s.longest) : '';

export interface RecordRow {
  label: string;
  value: string;
  when: string;
}

/** One metric's series and what its rows are made with; `add` puts a row in its card. */
interface Card {
  m: Metric;
  series: Series<Logged>;
  /** Only the days with a value. */
  logged: Series<Logged>;
  /** The series ends today, so current streaks mean something. */
  now: boolean;
  /** Today when the series ends today: its week is still open. */
  today: string | null;
  weekStart: WeekStart;
  /** A value in the metric's own unit: "7.5 h", "3 h 45 min", "4,500". */
  val: (v: number) => string;
  add: (label: string, value: string, when?: string) => void;
}

type Goal = NonNullable<Metric['goal']>;

const num = (x: Point<Logged>) => x.v as number;
/** A goal per week (its floor and target count days or a total in each calendar week), or null. */
const weeklyGoal = (m: Metric) => (m.goal && m.goal.per === 'week' ? m.goal : null);

/**
 * The record rows for one metric over a series: [{ label, value, when }]. `now` is true when the series ends today,
 * so current streaks mean something. A level metric's series holds level numbers (0 = None). Calendar weeks start on
 * `weekStart`.
 */
export function metricRecords(m: Metric, series: Series<Logged>, now: boolean, weekStart: WeekStart): RecordRow[] {
  const rows: RecordRow[] = [];
  const logged = series.filter((x) => x.v !== undefined);
  if (!logged.length) return rows;
  const card: Card = {
    m,
    series,
    logged,
    now,
    today: now ? series[series.length - 1]!.day : null,
    weekStart,
    val: (v) => (m.unit || isHM(m) ? numText(m, v) : fmt(v)),
    add: (label, value, when) => rows.push({ label, value, when: when || '' }),
  };
  if (m.type === 'level') levelRecords(card);
  else if (m.type === 'bool' && !m.plainCount) habitRecords(card);
  else if (m.type === 'bool') plainYesNoRecords(card);
  else if (m.stat === 'sum') totalRecords(card);
  else averageRecords(card);
  return rows;
}

/** Levels (alcohol): days in a row without, the most days with any, the last time, and the days by level. */
function levelRecords(c: Card) {
  const { m, series, logged, now } = c;
  const any = series.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : num(x) > 0 }));
  const s = streaksOf(any, (v) => v === false, now);
  if (s.longest) c.add(t('records.daysWithout'), runText(s, now, 'day'), runWhen(s, now));
  mostInPeriods(c, any, (n) => plural(n, 'day'));
  const last = [...logged].reverse().find((x) => num(x) > 0);
  c.add(
    t('records.lastTime'),
    last ? dayText(last.day) : t('records.notYet'),
    last ? (m.levels || [])[num(last)] || '' : '',
  );
  const names = (m.levels || []).slice(1);
  if (last && names.length) {
    c.add(
      t('records.byLevel'),
      names.map((n, i) => logged.filter((x) => x.v === i + 1).length + ' ' + n.toLowerCase()).join(' · '),
      t('records.ofDaysLogged', { count: logged.length }),
    );
  }
}

/** A yes/no habit: days in a row done, the most in a week and in a month, and weeks in a row at its weekly goal. */
function habitRecords(c: Card) {
  const { m, series, now } = c;
  const s = streaksOf(series, (v) => v === true, now);
  if (s.longest) {
    const open = now && s.current.throughYesterday && s.current.len ? ' · ' + t('records.throughYesterday') : '';
    c.add(t('records.daysInRow'), runText(s, now, 'day'), runWhen(s, now) + open);
  }
  mostInPeriods(c, series, (n) => plural(n, 'day'));
  const weekly = weeklyGoal(m);
  if (weekly && weekly.floor != null) weekGoal(c, weekly.floor, t('records.weeksAtFloor', { n: fmt(weekly.floor) }));
  if (weekly && weekly.target != null)
    weekGoal(c, weekly.target, t('records.weeksAtTarget', { n: fmt(weekly.target) }));
}

/**
 * A yes/no counted plainly, not a habit to keep up: days in a row without, the most in a week and in a month, and the
 * last time.
 */
function plainYesNoRecords(c: Card) {
  const { series, logged, now } = c;
  const s = streaksOf(series, (v) => v === false, now);
  if (s.longest) c.add(t('records.daysWithout'), runText(s, now, 'day'), runWhen(s, now));
  mostInPeriods(c, series, (n) => plural(n, 'day'));
  const last = [...logged].reverse().find((x) => x.v === true);
  c.add(t('records.lastTime'), last ? dayText(last.day) : t('records.notYet'), '');
}

/** A total (coffee, hours of study): the highest day, the most in a week and in a month, and weeks at the floor. */
function totalRecords(c: Card) {
  const { m, series, val } = c;
  const hi = extremeDay(series, 'high')!;
  c.add(t('records.day.' + ends(m).high), val(hi.value), dayText(hi.day) + tiesText(hi));
  mostInPeriods(c, series, val);
  const weekly = weeklyGoal(m);
  if (weekly && weekly.floor != null) weekGoal(c, weekly.floor, t('records.weeksAtFloor', { n: val(weekly.floor) }));
}

/**
 * Ratings, averages and nights over a threshold: the streak at the goal, the two ends, the best and worst weeks and
 * months, and for a rating the value given most often and the steadiest week.
 */
function averageRecords(c: Card) {
  const { m } = c;
  if (m.stat === 'countAtLeast') nightsStreak(c);
  else if (m.goal && (m.goal.floor != null || m.goal.target != null)) goalStreak(c, m.goal);
  extremeDays(c);
  extremeWeeks(c);
  extremeMonths(c);
  if (m.type === 'scale') ratingRecords(c);
}

/** Nights in a row at the threshold, and weeks in a row with enough such nights. */
function nightsStreak(c: Card) {
  const { m, series, now, val } = c;
  const s = streaksOf(series, (v) => (v as number) >= m.threshold!, now);
  if (s.longest) c.add(t('records.nightsAtLeast', { v: val(m.threshold!) }), runText(s, now, 'night'), runWhen(s, now));
  const weekly = weeklyGoal(m);
  if (weekly && weekly.floor != null)
    weekGoal(c, weekly.floor, t('records.weeksAtFloorNights', { n: fmt(weekly.floor) }));
}

/**
 * The line a day's streak is held to: under a limit its target, else its floor; otherwise its floor, else its target.
 */
function streakLine(goal: Goal): number {
  const first = goal.lowerIsBetter ? goal.target : goal.floor;
  const second = goal.lowerIsBetter ? goal.floor : goal.target;
  return (first ?? second) as number;
}

/** Days in a row within a limit, or at least at the goal's line. */
function goalStreak(c: Card, goal: Goal) {
  const { series, now, val } = c;
  const line = streakLine(goal);
  const ok = goal.lowerIsBetter
    ? (v: Logged) => (v as number) <= line + EPS
    : (v: Logged) => (v as number) >= line - EPS;
  const s = streaksOf(series, ok, now);
  if (s.longest)
    c.add(
      t(goal.lowerIsBetter ? 'records.daysWithin' : 'records.daysAtLeast', { v: val(line) }),
      runText(s, now, 'day'),
      runWhen(s, now),
    );
}

/** The highest and lowest day (the longest and shortest night): best and worst when a goal says which way is better. */
function extremeDays(c: Card) {
  const { m, series, val } = c;
  const e = ends(m);
  const night = m.stat === 'countAtLeast';
  const hi = extremeDay(series, 'high')!;
  const lo = extremeDay(series, 'low')!;
  c.add(t(night ? 'records.longestNight' : 'records.day.' + e.high), val(hi.value), dayText(hi.day) + tiesText(hi));
  c.add(t(night ? 'records.shortestNight' : 'records.day.' + e.low), val(lo.value), dayText(lo.day) + tiesText(lo));
}

/** The highest and lowest calendar week on average, each with at least MIN_WEEK of its days logged. */
function extremeWeeks(c: Card) {
  const { m, series, val, weekStart } = c;
  const e = ends(m);
  const night = m.stat === 'countAtLeast';
  const whi = bestPeriod(series, 'week', 'mean', 'high', MIN_WEEK, weekStart);
  const wlo = bestPeriod(series, 'week', 'mean', 'low', MIN_WEEK, weekStart);
  const cover = (w: BestPeriod) => ' · ' + t('records.cover', { logged: w.logged, size: w.size });
  const week = (end: End) => t((night ? 'records.weekNight.' : 'records.week.') + end);
  if (whi) c.add(week(e.high), val(whi.value), spanText(whi.from, whi.to) + cover(whi) + tiesText(whi));
  if (wlo && (!whi || Math.abs(wlo.value - whi.value) > EPS))
    c.add(week(e.low), val(wlo.value), spanText(wlo.from, wlo.to) + cover(wlo) + tiesText(wlo));
}

/** The highest and lowest calendar month on average, once two months have MIN_MONTH days logged. */
function extremeMonths(c: Card) {
  const { m, series, val, weekStart } = c;
  const months = periodsOf(series, 'month', weekStart).filter((p) => valuesIn(p.days).length >= MIN_MONTH);
  if (months.length < 2) return;
  const mhi = bestPeriod(series, 'month', 'mean', 'high', MIN_MONTH)!;
  const mlo = bestPeriod(series, 'month', 'mean', 'low', MIN_MONTH)!;
  c.add(
    t('records.months.' + ends(m).high),
    val(mhi.value) + ' · ' + val(mlo.value),
    monthName(mhi.key) + ' · ' + monthName(mlo.key),
  );
}

/** A rating: the value given most often, and the calendar week whose values spread least. */
function ratingRecords(c: Card) {
  const { series, val, weekStart } = c;
  const f = mostFrequent(series as Series<number>);
  if (f)
    c.add(
      t('records.mostFrequent'),
      f.values.map(val).join(t('common.and')),
      t(f.values.length > 1 ? 'records.onDaysEach' : 'records.onDays', { count: f.count }),
    );
  const st = steadiestWeek(series, MIN_WEEK, weekStart);
  if (st)
    c.add(
      t('records.steadiestWeek'),
      st.lo === st.hi
        ? t('records.everyDay', { v: val(st.lo) })
        : t('records.range', { lo: val(st.lo), hi: val(st.hi) }),
      t('records.weekOf', { span: spanText(st.from, st.from) }) + tiesText(st),
    );
}

/** Weeks in a row whose total met `need` (a yes counts 1; for nights over a threshold, each such night). */
function weekGoal(c: Card, need: number, label: string) {
  const { m, series, now } = c;
  const yes: Series<Logged> =
    m.stat === 'countAtLeast'
      ? series.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : num(x) >= m.threshold! }))
      : series;
  const r = weekRuns(yes, (total) => total >= need - EPS, c.today, c.weekStart);
  c.add(label, r.longest ? runText(r, now, 'week') : t('records.notYet'), r.longest ? runWhen(r, now) : '');
}

/** The most in a calendar week and in a calendar month: yes-days, or the total. */
function mostInPeriods(c: Card, s: Series<Logged>, text: (n: number) => string) {
  const wk = bestPeriod(s, 'week', 'sum', 'high', 1, c.weekStart);
  if (wk && wk.value) c.add(t('records.mostInWeek'), text(wk.value), spanText(wk.from, wk.to) + tiesText(wk));
  const mo = bestPeriod(s, 'month', 'sum', 'high');
  if (mo && mo.value) c.add(t('records.mostInMonth'), text(mo.value), monthName(mo.key) + tiesText(mo));
}

// ------------------------------------------------------------ the tab's own pieces

/** The years with anything logged, oldest first. */
export const yearsLogged = (): string[] => [...new Set(Object.keys(entries).map((d) => d.slice(0, 4)))].sort();

/** A day counts as fully logged when it was saved and no required value is blank, unless skipped on purpose. */
export function completeOn(day: string): boolean | undefined {
  if (!entries[day] || !CONFIG) return undefined;
  const start = CONFIG.startDate;
  return CONFIG.metrics.every((m) => {
    const since = m.since || start;
    return !m.required || (since !== undefined && day < since) || valueOf(day, m.key) != null || isSkipped(day, m);
  });
}

/** The days a choice covers: all time from the start, or one year; never past today. */
export interface Range {
  /** Undefined only when the config has no start date (then there is nothing to show for all time). */
  from: string | undefined;
  to: string;
  /** The range ends today, so current streaks mean something. */
  now: boolean;
}

export function rangeOf(scope: string, startDate: string | undefined, today: string): Range {
  const from = scope === 'all' ? startDate : scope + '-01-01';
  const to = scope === 'all' || scope + '-12-31' > today ? today : scope + '-12-31';
  return { from, to, now: to === today };
}

/** How consistently the days themselves were logged (from `requiredFrom` when later), or null with no full day. */
export function loggingRow({ from, to, now }: Range, requiredFrom: string | undefined): RecordRow | null {
  if (from === undefined) return null;
  const logFrom = requiredFrom && requiredFrom > from ? requiredFrom : from;
  if (logFrom > to) return null;
  const full = streaksOf(seriesOf(logFrom, to, completeOn), (v) => v === true, now);
  if (!full.longest) return null;
  return {
    label: t('records.fullDays'),
    value: now ? nowAndBest(full.current.len, full.longest.len) : plural(full.longest.len, 'day'),
    when: bestWhen(spanText(full.longest.from, full.longest.to), now),
  };
}

/** A metric's record rows over the range, from its first logged day; a level metric counts in level numbers. */
export function metricRows(m: Metric, { from, to, now }: Range): RecordRow[] {
  const first = firstLogged[m.key];
  if (!first || from === undefined) return [];
  const start = first > from ? first : from;
  if (start > to) return [];
  const get = (d: string) => {
    const v = valueOf(d, m.key);
    return m.type === 'level' && v !== null && v !== undefined ? levelOf(m, v) : v;
  };
  return metricRecords(m, seriesOf(start, to, get), now, weekStart());
}

/** The line under the heading: the range, and how records are counted. */
export const recordsNote = (scope: string, { from, to }: Range): string =>
  t('records.note', {
    scope: scope === 'all' ? t('records.allTime') : scope,
    span: from === undefined ? '' : spanText(from, to),
    weeks: t('records.weeks.' + weekStart()),
  });
