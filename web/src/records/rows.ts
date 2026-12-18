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
