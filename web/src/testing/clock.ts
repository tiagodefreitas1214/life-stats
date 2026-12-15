// A fixed today for the tests that need one. The real clock comes back after every test (setup.ts).
import { vi } from 'vitest';

/** Make it noon on `day` ('YYYY-MM-DD', local time). Only Date is faked: timers still run. */
export function fakeToday(day: string) {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(year, month - 1, date, 12));
}
