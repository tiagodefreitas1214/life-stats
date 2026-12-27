// The days to fill in: required values still blank, and the ones skipped on purpose, from each metric's readings
// (metrics/reading.ts). Each version's `required` is the only rule: the "Required from" setting is gone, and a day
// before a metric's first day, or paused, is never asked for. Then the days with nothing logged at all (step 5.11b,
// Clarification 10), in runs, from where the data starts to yesterday, but a day skipped whole or with every metric
// in use paused. No DOM: the days to fill in on the Log and Stats' line draw from here.
import { addDays, eachDay } from '../metrics/calendar';
import {
  DEFS,
  dataStartDay,
  isArchived,
  isDaySkipped,
  isSkippedAlone,
  loggedAtAll,
  readingsIn,
  readingsOf,
  today,
} from '../data';
import { firstDay, importantFirst, isImportant, pausedOn } from '../metrics/defs';
import type { Day } from '../model/types';

/** A metric as the days to fill in name it. */
export interface BlankMetric {
  /** Its id. */
  key: string;
  label: string;
  /** "Important" (step 5.10): listed first in its day, and marked. */
  important: boolean;
}

/** A day and its required metrics that are blank. */
export interface BlankDay {
  day: string;
  metrics: BlankMetric[];
}

/** Some days only, both ends included; without them, every day there is. */
export interface Within {
  from: Day;
  to: Day;
}

/** Days before today with a required metric read as `kind`, newest first; its metrics in their order, the important
 * ones first (nothing is hidden). */
function blankDays(kind: 'unanswered' | 'skipped', within?: Within): BlankDay[] {
  if (!DEFS) return [];
  const now = today();
  const byDay = new Map<string, BlankMetric[]>();
  for (const def of DEFS.metrics) {
    if (isArchived(def)) continue; // no longer asked for: its blank days aren't missing
    for (const r of within ? readingsIn(def, within.from, within.to) : readingsOf(def)) {
      if (r.day >= now) break;
      if (r.kind !== kind || !r.version?.required) continue;
      // A skip lists only the metric's own: a day skipped whole is listed once, apart (skippedWhole).
      if (kind === 'skipped' && !isSkippedAlone(r.day, def.metric.id)) continue;
      const list = byDay.get(r.day) ?? [];
      list.push({ key: def.metric.id, label: def.metric.name, important: isImportant(def) });
      byDay.set(r.day, list);
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, metrics]) => ({ day, metrics: importantFirst(metrics, (m) => m.important) }));
}

/** Days with required values still blank, newest first. Today isn't included until it's over. */
export const missingDays = (within?: Within): BlankDay[] => blankDays('unanswered', within);

/** Days with required values left blank on purpose (skipped), newest first. */
export const skippedDays = (): BlankDay[] => blankDays('skipped');

/** The whole days skipped before today, newest first: each listed once, with "Ask again". */
export function skippedWhole(): Day[] {
  if (!DEFS) return [];
  const now = today();
  const out: Day[] = [];
  const start = dataStartDay();
  if (start === null) return out;
  for (let day = addDays(now, -1); day >= start; day = addDays(day, -1)) if (isDaySkipped(day)) out.push(day);
  return out;
}

/** True when every metric in use on `day` (started by then, not archived) is paused: nothing is asked for. */
export function allPausedOn(day: Day): boolean {
  const inUse = (DEFS?.metrics ?? []).filter((d) => !isArchived(d) && (firstDay(d) ?? '9999-12-31') <= day);
  return inUse.length > 0 && inUse.every((d) => pausedOn(d, day));
}

/** A run of days in a row, both ends included. */
export interface DayRun {
  from: Day;
  to: Day;
  days: number;
}

/**
 * The days with nothing logged at all, from where the data starts to yesterday, in runs, newest first; not a day
 * skipped whole, nor one with every metric in use paused. "Nothing to add" skips a run whole.
 */
export function nothingLoggedRuns(within?: Within): DayRun[] {
  const start = dataStartDay();
  if (!DEFS || start === null) return [];
  const runs: DayRun[] = [];
  let run: DayRun | null = null;
  const yesterday = addDays(today(), -1);
  const first = within && within.from > start ? within.from : start;
  const last = within && within.to < yesterday ? within.to : yesterday;
  for (let day = last; day >= first; day = addDays(day, -1)) {
    if (loggedAtAll(day) || isDaySkipped(day) || allPausedOn(day)) {
      run = null;
      continue;
    }
    if (run) [run.from, run.days] = [day, run.days + 1];
    else runs.push((run = { from: day, to: day, days: 1 }));
  }
  return runs;
}

export interface ToFill {
  /** The days with a required answer missing and something logged. */
  some: BlankDay[];
  /** The days with nothing logged at all, in runs. A day of these is said once, in its run, not metric by metric too. */
  runs: DayRun[];
}

/** Every day to fill in, or those of some days: what the list on the Log shows, and where its calendar puts a dot. */
export const toFill = (within?: Within): ToFill => ({
  some: missingDays(within).filter((x) => loggedAtAll(x.day)),
  runs: nothingLoggedRuns(within),
});

/** The days of `toFill`, one by one: the dots of the Log's calendar. */
export function daysToFill(from: Day, to: Day): ReadonlySet<Day> {
  const { some, runs } = toFill({ from, to });
  return new Set([...some.map((x) => x.day), ...runs.flatMap((run) => eachDay(run.from, run.to))]);
}

/**
 * Stats' line for a range (Clarification 10): of the range's days from where the data starts to yesterday, the days
 * the list on the Log looks at, how many have nothing logged at all (as the correlations leave them out), and how many of
 * those are skipped whole or with everything paused, which the list on the Log leaves out. Today isn't counted until
 * it's over, nor a day before the data starts: on the first day of a new log, `of` is 0 and Stats shows no line.
 */
export function nothingLoggedIn(from: Day, to: Day): { nothing: number; of: number; quiet: number } {
  let nothing = 0;
  let of = 0;
  let quiet = 0;
  const start = dataStartDay();
  if (start === null) return { nothing, of, quiet };
  const yesterday = addDays(today(), -1);
  const first = from > start ? from : start;
  const last = to < yesterday ? to : yesterday;
  for (let day = first; day <= last; day = addDays(day, 1)) {
    of++;
    if (loggedAtAll(day)) continue;
    nothing++;
    if (isDaySkipped(day) || allPausedOn(day)) quiet++;
  }
  return { nothing, of, quiet };
}
