// The streak at the top of the Log (design/log.md, "The streak"): the days on which something was logged that same day
// (ADR 0021), however little. Filling in the past counts for no day. A day with every metric paused, a trip or an
// illness, neither adds nor breaks. Today never breaks it: it can still be logged. No DOM.
import { addDays, periodOf } from '../metrics/calendar';
import type { Day } from '../model/types';

/** What a day of the week shows: logged, nothing logged, away (everything paused), or still to come. */
export type StreakDay = 'logged' | 'none' | 'away' | 'ahead';

export interface Streak {
  /** Days in a row, up to today, or up to yesterday while today has nothing yet. */
  now: number;
  best: number;
  /** The week today is in, from its Monday. */
  week: { day: Day; is: StreakDay }[];
}

export function loggingStreak(logged: ReadonlySet<Day>, today: Day, away: (day: Day) => boolean): Streak {
  const is = (day: Day): StreakDay =>
    day > today ? 'ahead' : logged.has(day) ? 'logged' : away(day) ? 'away' : 'none';
  let now = 0;
  let best = 0;
  let first = today;
  for (const day of logged) if (day < first) first = day;
  for (let day = first; day <= today; day = addDays(day, 1)) {
    const what = is(day);
    if (what === 'logged') best = Math.max(best, ++now);
    else if (what === 'none' && day !== today) now = 0;
  }
  const { start } = periodOf(today, 'week');
  return {
    now,
    best,
    week: Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => ({ day, is: is(day) })),
  };
}
