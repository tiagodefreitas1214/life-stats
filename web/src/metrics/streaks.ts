// Streaks (the spec's "Streaks"): a streak counts the goal's own period, days for "2 L a day", weeks for "gym 3 days
// a week". A period met adds one; missed or undecided ends it. Paused and skipped days, days the goal doesn't ask
// for and periods with nothing to judge neither add nor break; nor does the period still open. "None at all" counts
// days its own way, in slips.ts.
import type { Day } from '../model/types';
import { firstDay, goalOn, type MetricDef } from './defs';
import type { Judged } from './goals';
import type { Reading } from './reading';

export interface Streak {
  /** The first and last day of the periods it counts. */
  start: Day;
  end: Day;
  count: number;
}

export interface Streaks {
  /** The streak still going: nothing missed or undecided after it. */
  current: Streak | null;
  /** The longest; the earliest of equals. */
  best: Streak | null;
  all: Streak[];
}

/** The streaks of a goal's results, oldest first (judgeGoal's order). */
export function streaksOf(results: readonly Pick<Judged, 'start' | 'end' | 'verdict'>[]): Streaks {
  const all: Streak[] = [];
  let run: Streak | null = null;
  for (const r of results) {
    if (r.verdict === 'met') {
      if (run) [run.end, run.count] = [r.end, run.count + 1];
      else all.push((run = { start: r.start, end: r.end, count: 1 }));
    } else if (r.verdict === 'missed' || r.verdict === 'undecided') run = null;
  }
  let best: Streak | null = null;
  for (const s of all) if (!best || s.count > best.count) best = s;
  return { current: run, best, all };
}

/**
 * A yes/no metric without a goal counts days with a yes, as before: a yes adds a day, a no (logged, or the default
 * of a day that is over) ends it, a required day left unanswered ends it until it is answered, and the rest (blank,
 * paused, a yes or a no on a paused day too, skipped, today not yet logged) neither adds nor breaks. Streaks start on
 * the metric's first day.
 */
export function yesDays(
  def: MetricDef,
  readings: readonly Reading[],
  today: Day,
): Pick<Judged, 'start' | 'end' | 'verdict'>[] {
  const first = firstDay(def);
  const out: Pick<Judged, 'start' | 'end' | 'verdict'>[] = [];
  if (first === null) return out;
  for (const r of readings) {
    if (r.day < first || r.day > today || goalOn(def, r.day)) continue;
    const at = (verdict: Judged['verdict']) => out.push({ start: r.day, end: r.day, verdict });
    if (r.paused) at('none');
    else if (r.kind === 'unanswered') at(r.day < today ? 'undecided' : 'open');
    else if (!r.counts || r.version?.type !== 'bool') at(r.kind === 'default' ? 'open' : 'none');
    else at(r.value === 1 ? 'met' : 'missed');
  }
  return out;
}
