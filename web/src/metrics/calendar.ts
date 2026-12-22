// Days and the periods goals are judged over: calendar weeks (from the "week starts on" setting), months and years.
// A day is 'YYYY-MM-DD' (model/day.ts) and every step here is on the calendar, in UTC, so no clock change moves one.
import type { Day, GoalPeriod } from '../model/types';

export type WeekStart = 'monday' | 'sunday';

const DAY_MS = 86_400_000;
const ms = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const dayAt = (t: number): Day => new Date(t).toISOString().slice(0, 10);

/** The day `n` days after `day` (before it when `n` is negative). */
export const addDays = (day: Day, n: number): Day => dayAt(ms(day) + n * DAY_MS);

/** How many days from `a` to `b`: 0 for the same day, negative when `b` is earlier. */
export const daysFrom = (a: Day, b: Day): number => Math.round((ms(b) - ms(a)) / DAY_MS);

/** Every day from `from` to `to`, both included; empty when `to` is earlier. */
export function eachDay(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let t = ms(from), end = ms(to); t <= end; t += DAY_MS) out.push(dayAt(t));
  return out;
}

/** Monday 0 … Sunday 6, whatever day the week starts on. */
export const weekdayOf = (day: Day): number => (new Date(ms(day)).getUTCDay() + 6) % 7;

/** A day's bit in a goal's weekdays: Monday 1, Tuesday 2 … Sunday 64 (ADR 0015). */
export const weekdayBit = (day: Day): number => 1 << weekdayOf(day);

/** The first and last day of the period `day` falls in; a 'day' period is the day itself. */
export function periodOf(day: Day, period: GoalPeriod, weekStart: WeekStart): { start: Day; end: Day } {
  if (period === 'day') return { start: day, end: day };
  if (period === 'week') {
    const back = weekStart === 'sunday' ? new Date(ms(day)).getUTCDay() : weekdayOf(day);
    const start = addDays(day, -back);
    return { start, end: addDays(start, 6) };
  }
  if (period === 'month') {
    const start = `${day.slice(0, 7)}-01`;
    const [y, m] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
    return { start, end: dayAt(Date.UTC(y, m, 0)) };
  }
  return { start: `${day.slice(0, 4)}-01-01`, end: `${day.slice(0, 4)}-12-31` };
}
