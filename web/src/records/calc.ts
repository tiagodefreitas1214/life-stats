/* Records and personal bests over a series of days, with no DOM. A series holds what each day counts, from the
   metric's readings (rows.ts builds it). The rules, the same everywhere:
   - defaults count: an optional day with nothing logged is its default (no, 0, the lowest level) once it is over;
   - a kept last value, a required day left unanswered, a blank, a skip and a pause are unknown: never counted as zero
     in an average or a total. A run of days skips blank, skipped, paused and kept-last days (they neither add nor
     break it); an unanswered day ends it;
   - today, while it doesn't count yet, doesn't end a current run (the run is then "through yesterday");
   - weeks are calendar weeks (starting on the weekStart setting) and months calendar months. The only running
     windows are the slips of "none at all" (7 and 30 days, metrics/slips.ts);
   - an average over a week or month needs most of its days counted (MIN_WEEK of 7 days, MIN_MONTH days in a month);
   - of equal records the most recent is shown, with how many times it was reached;
   - "best" and "worst" where the metric says which way is better, otherwise "highest" and "lowest".
   A goal's streaks are counted in its own period from its judgements (metrics/goals.ts, streaks.ts). What each record
   says, in words, is in rows.ts. */
import { isSet, listDays, mean, monthOf, weekStartOf, type WeekStart } from '../util';

/** An average over a calendar week needs this many of its days logged. */
export const MIN_WEEK = 5;
/** An average over a calendar month needs this many of its days logged. */
export const MIN_MONTH = 20;
export const EPS = 1e-9;

// ------------------------------------------------------------ building blocks (structured results)

/** One calendar day of a series: v is undefined when nothing was recorded. */
export interface Point<V> {
  day: string;
  v: V | undefined;
}
export type Series<V> = Point<V>[];

/** A run of consecutive days (or weeks), with how many runs reached the same length. */
interface Run {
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

export type Logged = number | boolean;
export const valuesIn = (part: Series<Logged>): number[] =>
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
export function periodsOf<V>(series: Series<V>, unit: 'week' | 'month', weekStart: WeekStart): Period<V>[] {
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
