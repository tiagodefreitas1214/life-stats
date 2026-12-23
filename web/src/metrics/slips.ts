// "None at all" (the spec's "None at all"): a slip is a day with a yes, an amount above 0, or a level above the
// "none" level in use that day. One slip doesn't break the streak; the second within the last 7 days does, and so
// does the third within the last 30: running days that include the slip's own, counting every slip, also those
// before the current streak. With "strict" on, the first slip breaks it. A slip that breaks ends the streak the day
// before it, and a new one starts the day after it. A paused day neither adds nor breaks, but a slip logged on one is
// still a slip, by the same rule (the spec's addition g, step 5.11a): the app never says "40 days without" when one
// was logged.
import type { Day } from '../model/types';
import { daysFrom } from './calendar';
import { firstDay, goalOn, noneLevelOn, versionOn, type MetricDef } from './defs';
import { goalValue } from './goals';
import type { Reading } from './reading';
import type { Streak } from './streaks';

export interface Slips {
  /** Every slip, oldest first: each one shows in the stats. */
  slips: Day[];
  /** The slips that broke a streak. */
  breaks: Day[];
  /** Every streak, oldest first; its count is the days it counts (paused and skipped days don't add). */
  streaks: Streak[];
  /** The streak still going, or null when the last day judged broke it. */
  current: Streak | null;
  best: Streak | null;
  /** The last slip, and how many days ago it was: the second number, which always restarts. */
  lastSlip: Day | null;
  daysSinceSlip: number | null;
}

/** The two running windows: the second slip within 7 days, or the third within 30, breaks the streak. */
const WINDOWS = [
  { days: 7, slips: 2 },
  { days: 30, slips: 3 },
] as const;

/** True when the reading is a slip: a yes, an amount above 0, or a level above the "none" level of its day. */
export function isSlip(def: MetricDef, r: Reading): boolean {
  const ref = versionOn(def, r.day);
  const n = ref && goalValue(r, ref);
  if (n === null || !ref) return false;
  if (ref.type === 'level') {
    const none = noneLevelOn(def, r.day);
    return none !== null && n > none.score;
  }
  return n > 0;
}

/**
 * The slips and streaks of a "none at all" goal over `readings` (oldest first, up to today). A required day left
 * unanswered ends the streak until it is answered, like any daily goal; today, not yet logged, doesn't.
 */
export function judgeSlips(def: MetricDef, readings: readonly Reading[], today: Day): Slips {
  const slips: Day[] = [];
  const breaks: Day[] = [];
  const streaks: Streak[] = [];
  let run: Streak | null = null;
  const first = firstDay(def);
  for (const r of readings) {
    if (first === null || r.day < first || r.day > today) continue;
    const goal = goalOn(def, r.day);
    if (!goal || goal.direction !== 'none') {
      run = null;
      continue;
    }
    if (r.kind === 'unanswered') {
      if (r.day < today) run = null;
      continue;
    }
    if (!r.counts) continue;
    if (isSlip(def, r)) {
      slips.push(r.day);
      const broke =
        goal.strict === 1 || WINDOWS.some((w) => slips.filter((s) => daysFrom(s, r.day) < w.days).length >= w.slips);
      if (broke) {
        breaks.push(r.day);
        run = null;
        continue;
      }
    }
    // A paused day, slip or not, doesn't add to the streak.
    if (r.paused) continue;
    if (run) [run.end, run.count] = [r.day, run.count + 1];
    else streaks.push((run = { start: r.day, end: r.day, count: 1 }));
  }
  let best: Streak | null = null;
  for (const s of streaks) if (!best || s.count > best.count) best = s;
  const lastSlip = slips.at(-1) ?? null;
  return {
    slips,
    breaks,
    streaks,
    current: run,
    best,
    lastSlip,
    daysSinceSlip: lastSlip === null ? null : daysFrom(lastSlip, today),
  };
}
