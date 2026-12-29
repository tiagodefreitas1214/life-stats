// A value's day (ADR 0013): the user's local calendar date ('YYYY-MM-DD') under their day start (4:00 by default),
// chosen when the value is logged and stored as it is. It is never derived from a UTC timestamp (created_at and the
// like), so moving to another time zone or a clock change never moves a logged day.

/** The hour the user's day starts, unless the `dayStartsAtHour` setting says another: a log at 1:00 is the night's. */
export const DAY_START = 4;

/** The day `instant` belongs to on a clock in `timeZone` (the device's own by default): before `dayStartsAtHour`
 *  it still counts as the day before. Only the wall clock's date and hour are read, so a clock change can't shift it. */
export function dayOf(instant: Date, dayStartsAtHour: number, timeZone?: string): string {
  const [year, month, day, hour] = timeZone === undefined ? localClock(instant) : zoneClock(instant, timeZone);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (hour < dayStartsAtHour) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * The device's own wall clock, from the Date getters: today() asks for it on every reading of a kept day, and an
 * Intl formatter costs more than the reading. A formatter kept for the local zone would also keep that zone if the
 * computer's zone changed while the app is open; the getters follow it.
 */
const localClock = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()] as const;

function zoneClock(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return [part('year'), part('month'), part('day'), part('hour')] as const;
}

/** A day written as it is stored, and one the calendar has: not 30 February. */
export function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const at = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === day;
}

/** The day before or after `day`, counted on the calendar ('2026-03-01', -1 → '2026-02-28'). */
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}
