/* Records, streaks and personal bests, calculated only from what was logged. No DOM.
   The rules, the same everywhere:
   - a day with nothing recorded (not logged, left blank or skipped) is unknown: it ends a streak and is never
     counted as zero in an average;
   - today, while it isn't logged yet, doesn't end a current streak (the streak is then "through yesterday");
   - weeks are calendar weeks (starting on the weekStart setting) and months calendar months, never rolling windows;
   - an average over a week or month needs most of its days logged (MIN_WEEK of 7 days, MIN_MONTH days in a month);
   - of equal records the most recent is shown, with how many times it was reached;
   - "best" and "worst" only where a goal says which way is better, otherwise "highest" and "lowest". */
import {
  fmt,
  fmtDate,
  isHM,
  isSet,
  listDays,
  mean,
  monthName,
  monthOf,
  numText,
  plural,
  weekStartOf,
  type WeekStart,
} from './util';
import { t } from './i18n';
import type { Metric } from './types';

const MIN_WEEK = 5;
const MIN_MONTH = 20;
const EPS = 1e-9;

// ------------------------------------------------------------ building blocks (structured results)

/** One calendar day of a series: v is undefined when nothing was recorded. */
export interface Point<V> {
  day: string;
  v: V | undefined;
}
export type Series<V> = Point<V>[];

/** A run of consecutive days (or weeks), with how many runs reached the same length. */
export interface Run {
  from: string;
  to: string;
  len: number;
  ties: number;
}
export interface Streaks {
  longest: Run | null;
  current: { from?: string; to?: string; len: number; throughYesterday: boolean };
}
export type Dir = 'high' | 'low';

/** One entry per calendar day from `from` to `to`: { day, v }, with v undefined when nothing was recorded. */
export const seriesOf = <V>(from: string, to: string, get: (day: string) => V | null | undefined): Series<V> =>
  listDays(from, to).map((day) => {
    const v = get(day);
    return { day, v: isSet(v) ? v : undefined };
  });

/**
 * Runs of consecutive days where ok(v) holds. longest: the longest run (most recent of equal ones) and how many runs
 * reached that length. current: the run that reaches the last day, or the day before when `openLast` (today) is
 * still unknown; { len: 0 } when no run reaches it.
 */
export function streaksOf<V>(series: Series<V>, ok: (v: V) => boolean, openLast: boolean): Streaks {
  const runs: Omit<Run, 'ties'>[] = [];
  let run: Omit<Run, 'ties'> | null = null;
  for (const { day, v } of series) {
    if (v !== undefined && ok(v)) {
      if (run) {
        run.to = day;
        run.len++;
      } else run = { from: day, to: day, len: 1 };
    } else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  let longest: Run | null = null;
  for (const r of runs) {
    if (!longest || r.len > longest.len) longest = { ...r, ties: 1 };
    else if (r.len === longest.len) longest = { ...r, ties: longest.ties + 1 };
  }
  let end = series.length - 1;
  const throughYesterday = !!openLast && end >= 0 && series[end]!.v === undefined;
  if (throughYesterday) end--;
  const reaching = end >= 0 ? runs.find((r) => r.to === series[end]!.day) : null;
  return { longest, current: reaching ? { ...reaching, throughYesterday } : { len: 0, throughYesterday } };
}

const better = (a: number, b: number, dir: Dir) => (dir === 'low' ? a < b - EPS : a > b + EPS);

interface Candidate {
  value: number;
  from: string;
  to: string;
}

/** Keep the best candidate; equal ones move it to the more recent and count a tie when they don't overlap. */
function keepBest<C extends Candidate>(best: (C & { ties: number }) | null, cand: C, dir: Dir): C & { ties: number } {
  if (!best || better(cand.value, best.value, dir)) return { ...cand, ties: 1 };
  if (Math.abs(cand.value - best.value) < EPS) return { ...cand, ties: best.ties + (cand.from > best.to ? 1 : 0) };
  return best;
}

type Logged = number | boolean;
const valuesIn = (part: Series<Logged>): number[] =>
  part
    .map((x) => x.v)
    .filter((v) => v !== undefined)
    .map(Number);
const aggregate = (vals: number[], agg: 'sum' | 'mean'): number =>
  agg === 'mean' ? mean(vals)! : vals.reduce((a, b) => a + b, 0);

interface Period<V> {
  key: string;
  from: string;
  to: string;
  days: Series<V>;
}

/** Calendar weeks (starting on `weekStart`) or months, each with its days and logged values. */
function periodsOf<V>(series: Series<V>, unit: 'week' | 'month', weekStart: WeekStart): Period<V>[] {
  const out: Period<V>[] = [];
  for (const x of series) {
    const key = unit === 'week' ? weekStartOf(x.day, weekStart) : monthOf(x.day);
    let p = out[out.length - 1];
    if (!p || p.key !== key) {
      p = { key, from: x.day, to: x.day, days: [] };
      out.push(p);
    }
    p.to = x.day;
    p.days.push(x);
  }
  return out;
}

export interface BestPeriod extends Candidate {
  ties: number;
  key: string;
  logged: number;
  size: number;
}

/**
 * The best calendar week (starting on `weekStart`) or month. agg 'sum' adds what was logged (a yes counts 1); 'mean'
 * averages it and needs at least `minLogged` logged days. dir 'high' or 'low'. A week or month cut short by the
 * start or end of the series counts with the days it has.
 */
export function bestPeriod(
  series: Series<Logged>,
  unit: 'week' | 'month',
  agg: 'sum' | 'mean',
  dir: Dir,
  minLogged = 1,
  weekStart: WeekStart = 'monday',
): BestPeriod | null {
  let best: BestPeriod | null = null;
  for (const p of periodsOf(series, unit, weekStart)) {
    const vals = valuesIn(p.days);
    if (vals.length < Math.max(1, minLogged)) continue;
    best = keepBest(
      best,
      { value: aggregate(vals, agg), from: p.from, to: p.to, key: p.key, logged: vals.length, size: p.days.length },
      dir,
    );
  }
  return best;
}

/** The highest or lowest single logged value, its most recent day, and how many days had it. */
export function extremeDay(series: Series<Logged>, dir: Dir): { value: number; day: string; ties: number } | null {
  let best: (Candidate & { ties: number }) | null = null;
  for (const { day, v } of series) {
    if (v === undefined) continue;
    best = keepBest(best, { value: Number(v), from: day, to: day }, dir);
  }
  return best && { value: best.value, day: best.to, ties: best.ties };
}

/** The value logged most often, when some value came up more than once; all values sharing that count. */
export function mostFrequent(series: Series<number>): { values: number[]; count: number } | null {
  const counts = new Map<number, number>();
  for (const { v } of series) if (v !== undefined) counts.set(v, (counts.get(v) || 0) + 1);
  const top = Math.max(0, ...counts.values());
  if (top < 2) return null;
  return {
    values: [...counts]
      .filter(([, n]) => n === top)
      .map(([v]) => v)
      .sort((a, b) => a - b),
    count: top,
  };
}

/** The calendar week with at least `minLogged` logged days whose values spread the least (standard deviation). */
export function steadiestWeek(
  series: Series<Logged>,
  minLogged = MIN_WEEK,
  weekStart: WeekStart = 'monday',
): (Candidate & { ties: number; lo: number; hi: number; logged: number }) | null {
  let best: (Candidate & { ties: number; lo: number; hi: number; logged: number }) | null = null;
  for (const p of periodsOf(series, 'week', weekStart)) {
    const vals = valuesIn(p.days);
    if (vals.length < minLogged) continue;
    const m = mean(vals)!;
    const sd = Math.sqrt(mean(vals.map((v) => (v - m) * (v - m)))!);
    best = keepBest(
      best,
      { value: sd, from: p.from, to: p.to, lo: Math.min(...vals), hi: Math.max(...vals), logged: vals.length },
      'low',
    );
  }
  return best;
}

/**
 * Runs of consecutive calendar weeks whose total (a yes counts 1) meets `meets`. A week with nothing logged ends a
 * run. The week of `todayDay` is still open: it joins the current run once it meets the goal, and otherwise
 * neither ends nor extends it.
 */
export function weekRuns(
  series: Series<Logged>,
  meets: (total: number) => boolean,
  todayDay: string | null,
  weekStart: WeekStart = 'monday',
): Streaks {
  const thisWeek = todayDay ? weekStartOf(todayDay, weekStart) : null;
  const marks = periodsOf(series, 'week', weekStart).map((p) => {
    const vals = valuesIn(p.days);
    const ok = vals.length > 0 && meets(aggregate(vals, 'sum'));
    return { day: p.key, from: p.from, to: p.to, v: vals.length ? ok : undefined, open: p.key === thisWeek };
  });
  if (marks.length && marks[marks.length - 1]!.open && !marks[marks.length - 1]!.v) marks.pop(); // still open, not met yet
  const runs = streaksOf(
    marks.map((w) => ({ day: w.day, v: w.v })),
    (v) => v === true,
    false,
  );
  const week = (first: string) => marks.find((w) => w.day === first)!;
  // real first and last days
  const widenLongest = (r: Run | null) => (r && r.len ? { ...r, from: week(r.from).from, to: week(r.to).to } : r);
  const widenCurrent = (r: Streaks['current']) =>
    r && r.len ? { ...r, from: week(r.from!).from, to: week(r.to!).to } : r;
  return { longest: widenLongest(runs.longest), current: widenCurrent(runs.current) };
}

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
export const nowAndBest = (now: number, best: number) => t('records.nowBest', { now, best });
/** "best: 3–9 Nov 2026" while a current run is shown, otherwise just the span. */
export const bestWhen = (span: string, now: boolean) => (now ? t('records.bestWhen', { span }) : span);

const runText = (s: Streaks, now: boolean, unit: 'day' | 'week' | 'night') =>
  now ? nowAndBest(s.current.len, s.longest!.len) : plural(s.longest!.len, unit);
const runWhen = (s: Streaks, now: boolean) =>
  s.longest ? bestWhen(spanText(s.longest.from, s.longest.to), now) + tiesText(s.longest) : '';

export interface RecordRow {
  label: string;
  value: string;
  when: string;
}

/**
 * The record rows for one metric over a series: [{ label, value, when }]. `now` is true when the series ends today,
 * so current streaks mean something. A level metric's series holds level numbers (0 = None). Calendar weeks start on
 * `weekStart`.
 */
export function metricRecords(m: Metric, series: Series<Logged>, now: boolean, weekStart: WeekStart): RecordRow[] {
  const rows: RecordRow[] = [];
  const add = (label: string, value: string, when?: string) => rows.push({ label, value, when: when || '' });
  const logged = series.filter((x) => x.v !== undefined);
  if (!logged.length) return rows;
  const today = now ? series[series.length - 1]!.day : null;
  const val = (v: number) => (m.unit || isHM(m) ? numText(m, v) : fmt(v));
  const weekly = m.goal && m.goal.per === 'week' ? m.goal : null;
  const num = (x: Point<Logged>) => x.v as number;
  const weekGoal = (need: number, label: string) => {
    const yes: Series<Logged> =
      m.stat === 'countAtLeast'
        ? series.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : num(x) >= m.threshold! }))
        : series;
    const r = weekRuns(yes, (total) => total >= need - EPS, today, weekStart);
    add(label, r.longest ? runText(r, now, 'week') : t('records.notYet'), r.longest ? runWhen(r, now) : '');
  };
  /** The most in a calendar week and in a calendar month: yes-days, or the total. */
  const mostInPeriods = (s: Series<Logged>, text: (n: number) => string) => {
    const wk = bestPeriod(s, 'week', 'sum', 'high', 1, weekStart);
    if (wk && wk.value) add(t('records.mostInWeek'), text(wk.value), spanText(wk.from, wk.to) + tiesText(wk));
    const mo = bestPeriod(s, 'month', 'sum', 'high');
    if (mo && mo.value) add(t('records.mostInMonth'), text(mo.value), monthName(mo.key) + tiesText(mo));
  };

  if (m.type === 'level') {
    // Levels (alcohol): days in a row without, the most days with any, the last time, and the days by level.
    const any = series.map((x) => ({ day: x.day, v: x.v === undefined ? undefined : num(x) > 0 }));
    const s = streaksOf(any, (v) => v === false, now);
    if (s.longest) add(t('records.daysWithout'), runText(s, now, 'day'), runWhen(s, now));
    mostInPeriods(any, (n) => plural(n, 'day'));
    const last = [...logged].reverse().find((x) => num(x) > 0);
    add(
      t('records.lastTime'),
      last ? dayText(last.day) : t('records.notYet'),
      last ? (m.levels || [])[num(last)] || '' : '',
    );
    const names = (m.levels || []).slice(1);
    if (last && names.length) {
      add(
        t('records.byLevel'),
        names.map((n, i) => logged.filter((x) => x.v === i + 1).length + ' ' + n.toLowerCase()).join(' · '),
        t('records.ofDaysLogged', { count: logged.length }),
      );
    }
  } else if (m.type === 'bool' && !m.plainCount) {
    const s = streaksOf(series, (v) => v === true, now);
    if (s.longest)
      add(
        t('records.daysInRow'),
        runText(s, now, 'day'),
        runWhen(s, now) +
          (now && s.current.throughYesterday && s.current.len ? ' · ' + t('records.throughYesterday') : ''),
      );
    mostInPeriods(series, (n) => plural(n, 'day'));
    if (weekly && weekly.floor != null) weekGoal(weekly.floor, t('records.weeksAtFloor', { n: fmt(weekly.floor) }));
    if (weekly && weekly.target != null) weekGoal(weekly.target, t('records.weeksAtTarget', { n: fmt(weekly.target) }));
  } else if (m.type === 'bool') {
    const s = streaksOf(series, (v) => v === false, now);
    if (s.longest) add(t('records.daysWithout'), runText(s, now, 'day'), runWhen(s, now));
    mostInPeriods(series, (n) => plural(n, 'day'));
    const last = [...logged].reverse().find((x) => x.v === true);
    add(t('records.lastTime'), last ? dayText(last.day) : t('records.notYet'), '');
  } else if (m.stat === 'sum') {
    const hi = extremeDay(series, 'high')!;
    add(t('records.day.' + ends(m).high), val(hi.value), dayText(hi.day) + tiesText(hi));
    mostInPeriods(series, val);
    if (weekly && weekly.floor != null) weekGoal(weekly.floor, t('records.weeksAtFloor', { n: val(weekly.floor) }));
  } else {
    // ratings, averages and nights over a threshold
    const e = ends(m);
    if (m.stat === 'countAtLeast') {
      const s = streaksOf(series, (v) => (v as number) >= m.threshold!, now);
      if (s.longest)
        add(t('records.nightsAtLeast', { v: val(m.threshold!) }), runText(s, now, 'night'), runWhen(s, now));
      if (weekly && weekly.floor != null)
        weekGoal(weekly.floor, t('records.weeksAtFloorNights', { n: fmt(weekly.floor) }));
    } else if (m.goal && (m.goal.floor != null || m.goal.target != null)) {
      const line = (
        m.goal.lowerIsBetter
          ? m.goal.target != null
            ? m.goal.target
            : m.goal.floor
          : m.goal.floor != null
            ? m.goal.floor
            : m.goal.target
      ) as number;
      const ok = m.goal.lowerIsBetter
        ? (v: Logged) => (v as number) <= line + EPS
        : (v: Logged) => (v as number) >= line - EPS;
      const s = streaksOf(series, ok, now);
      if (s.longest)
        add(
          t(m.goal.lowerIsBetter ? 'records.daysWithin' : 'records.daysAtLeast', { v: val(line) }),
          runText(s, now, 'day'),
          runWhen(s, now),
        );
    }
    const hi = extremeDay(series, 'high')!,
      lo = extremeDay(series, 'low')!;
    const night = m.stat === 'countAtLeast';
    add(t(night ? 'records.longestNight' : 'records.day.' + e.high), val(hi.value), dayText(hi.day) + tiesText(hi));
    add(t(night ? 'records.shortestNight' : 'records.day.' + e.low), val(lo.value), dayText(lo.day) + tiesText(lo));
    // Calendar weeks, each with at least MIN_WEEK of its days logged.
    const whi = bestPeriod(series, 'week', 'mean', 'high', MIN_WEEK, weekStart),
      wlo = bestPeriod(series, 'week', 'mean', 'low', MIN_WEEK, weekStart);
    const cover = (w: BestPeriod) => ' · ' + t('records.cover', { logged: w.logged, size: w.size });
    const week = (end: End) => t((night ? 'records.weekNight.' : 'records.week.') + end);
    if (whi) add(week(e.high), val(whi.value), spanText(whi.from, whi.to) + cover(whi) + tiesText(whi));
    if (wlo && (!whi || Math.abs(wlo.value - whi.value) > EPS))
      add(week(e.low), val(wlo.value), spanText(wlo.from, wlo.to) + cover(wlo) + tiesText(wlo));
    const months = periodsOf(series, 'month', weekStart).filter((p) => valuesIn(p.days).length >= MIN_MONTH);
    if (months.length >= 2) {
      const mhi = bestPeriod(series, 'month', 'mean', 'high', MIN_MONTH)!,
        mlo = bestPeriod(series, 'month', 'mean', 'low', MIN_MONTH)!;
      add(
        t('records.months.' + e.high),
        val(mhi.value) + ' · ' + val(mlo.value),
        monthName(mhi.key) + ' · ' + monthName(mlo.key),
      );
    }
    if (m.type === 'scale') {
      const f = mostFrequent(series as Series<number>);
      if (f)
        add(
          t('records.mostFrequent'),
          f.values.map(val).join(t('common.and')),
          t(f.values.length > 1 ? 'records.onDaysEach' : 'records.onDays', { count: f.count }),
        );
      const st = steadiestWeek(series, MIN_WEEK, weekStart);
      if (st)
        add(
          t('records.steadiestWeek'),
          st.lo === st.hi
            ? t('records.everyDay', { v: val(st.lo) })
            : t('records.range', { lo: val(st.lo), hi: val(st.hi) }),
          t('records.weekOf', { span: spanText(st.from, st.from) }) + tiesText(st),
        );
    }
  }
  return rows;
}
