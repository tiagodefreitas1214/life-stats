// A value's day (ADR 0013): the user's local calendar date ('YYYY-MM-DD') under their day start (4:00 by default),
// chosen when the value is logged and stored as it is. It is never derived from a UTC timestamp (created_at and the
// like), so moving to another time zone or a clock change never moves a logged day.

/** The day `instant` belongs to on a clock in `timeZone` (the device's own by default): before `dayStartsAtHour`
 *  it still counts as the day before. Only the wall clock's date and hour are read, so a clock change can't shift it. */
export function dayOf(instant: Date, dayStartsAtHour: number, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const date = new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
  if (part('hour') < dayStartsAtHour) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The day before or after `day`, counted on the calendar ('2026-03-01', -1 → '2026-02-28'). */
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}
