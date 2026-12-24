// A value's day (ADR 0013): the local date under the day start (4:00), on the wall clock of the user's time zone, the
// same across zones and clock changes, and never computed from a UTC time. The plan's failure row "Any: the wrong day".
import { afterEach, describe, expect, test, vi } from 'vitest';
import { today } from '../data';
import { userToday } from '../repository/rules';
import { seedStore } from '../testing/fixtures';
import { testModel } from '../testing/model';
import { addDays, dayOf } from './day';

/** The instant a wall clock in `zone` shows `local` ('2026-03-29T03:59'), found by trying each UTC minute nearby. */
function at(local: string, zone: string): Date {
  const want = local.replace('T', ' ');
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const guess = Date.parse(local + 'Z');
  for (let m = -15 * 60; m <= 15 * 60; m++) {
    const d = new Date(guess + m * 60_000);
    if (fmt.format(d) === want) return d;
  }
  throw new Error(`${local} never shows in ${zone}`);
}

test('the user’s day starts at 4:00 unless a setting says otherwise: on the page and in the repository (ADR 0021)', () => {
  const at = (hour: number, minute: number) => new Date(2026, 11, 24, hour, minute);
  expect([userToday(undefined, at(3, 59)), userToday(undefined, at(4, 0))]).toEqual(['2026-12-23', '2026-12-24']);
  expect([userToday(0, at(0, 1)), userToday(6, at(5, 59))]).toEqual(['2026-12-24', '2026-12-23']);
  vi.useFakeTimers({ toFake: ['Date'] });
  seedStore();
  vi.setSystemTime(at(3, 59));
  expect(today()).toBe('2026-12-23');
  vi.setSystemTime(at(4, 0));
  expect(today()).toBe('2026-12-24');
});

describe('03:59 belongs to the day before, 04:00 to the day itself', () => {
  test.each(['Europe/Madrid', 'America/New_York', 'Asia/Tokyo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'])(
    '%s',
    (zone) => {
      expect(dayOf(at('2026-06-10T03:59', zone), 4, zone)).toBe('2026-06-09');
      expect(dayOf(at('2026-06-10T04:00', zone), 4, zone)).toBe('2026-06-10');
      expect(dayOf(at('2026-06-10T23:59', zone), 4, zone)).toBe('2026-06-10');
    },
  );
});

test('across the clock changes, only the wall clock counts', () => {
  const zone = 'Europe/Madrid';
  // Spring: 02:00 jumps to 03:00 on 29 March 2026.
  expect(dayOf(at('2026-03-29T01:59', zone), 4, zone)).toBe('2026-03-28');
  expect(dayOf(at('2026-03-29T03:59', zone), 4, zone)).toBe('2026-03-28');
  expect(dayOf(at('2026-03-29T04:00', zone), 4, zone)).toBe('2026-03-29');
  // Autumn: 03:00 goes back to 02:00 on 25 October 2026; both 02:30s are still the day before.
  expect(dayOf(new Date('2026-10-25T00:30:00Z'), 4, zone)).toBe('2026-10-24'); // 02:30 summer time
  expect(dayOf(new Date('2026-10-25T01:30:00Z'), 4, zone)).toBe('2026-10-24'); // 02:30 winter time
  expect(dayOf(at('2026-10-25T03:59', zone), 4, zone)).toBe('2026-10-24');
  expect(dayOf(at('2026-10-25T04:00', zone), 4, zone)).toBe('2026-10-25');
});

test('month, year and leap-day edges', () => {
  expect(dayOf(at('2027-01-01T03:00', 'Europe/Madrid'), 4, 'Europe/Madrid')).toBe('2026-12-31');
  expect(dayOf(at('2028-03-01T03:00', 'Europe/Madrid'), 4, 'Europe/Madrid')).toBe('2028-02-29');
  expect(dayOf(at('2026-03-01T00:30', 'Europe/Madrid'), 0, 'Europe/Madrid')).toBe('2026-03-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});

test('the same instant is a different day in another zone, as the user lived it', () => {
  const instant = new Date('2026-06-10T02:30:00Z');
  expect(dayOf(instant, 4, 'Europe/Madrid')).toBe('2026-06-10'); // 04:30
  expect(dayOf(instant, 4, 'America/New_York')).toBe('2026-06-09'); // 22:30 the evening before
});

test('a logged day is stored as chosen: its UTC created_at never moves it', async () => {
  const m = await testModel();
  const metric = m.rows.metric({ name: 'Sleep' });
  const version = m.rows.version(metric.id, '2026-01-01');
  // Logged at 23:30 in New York on 9 June: already 10 June in UTC.
  const createdAt = '2026-06-10T03:30:00.000Z';
  const day = dayOf(new Date(createdAt), 4, 'America/New_York');
  expect(day).toBe('2026-06-09');
  const value = { ...m.rows.value(metric.id, day, version.id, 7), created_at: createdAt, updated_at: createdAt };
  await m.write(['metrics', metric], ['metric_versions', version], ['metric_values', value]);
  const [back] = await m.db.query('SELECT day, created_at FROM metric_values');
  expect(back).toEqual({ day: '2026-06-09', created_at: createdAt });
});

describe('on the device’s own clock (no zone named): the same days, read from the Date getters', () => {
  // Node reads the device's zone from TZ, and follows it when it changes while running: these tests move it, then
  // put it back by name (taking TZ away would leave the last zone in place).
  const env = (globalThis as unknown as { process: { env: Record<string, string> } }).process.env;
  const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const onDevice = (zone: string) => void (env.TZ = zone);
  afterEach(() => onDevice(DEVICE_ZONE));

  test('the day start hour, and midnight', () => {
    onDevice('Europe/Madrid');
    const madrid = (local: string) => at(local, 'Europe/Madrid');
    expect(dayOf(madrid('2026-06-10T03:59'), 4)).toBe('2026-06-09');
    expect(dayOf(madrid('2026-06-10T04:00'), 4)).toBe('2026-06-10');
    expect(dayOf(madrid('2026-06-10T00:00'), 4)).toBe('2026-06-09');
    expect(dayOf(madrid('2026-06-10T00:00'), 0)).toBe('2026-06-10');
    expect(dayOf(madrid('2026-06-09T23:59'), 0)).toBe('2026-06-09');
    expect(dayOf(madrid('2027-01-01T00:30'), 4)).toBe('2026-12-31');
  });

  test('across the clock changes, only the wall clock counts', () => {
    onDevice('Europe/Madrid');
    expect(dayOf(at('2026-03-29T01:59', 'Europe/Madrid'), 4)).toBe('2026-03-28');
    expect(dayOf(at('2026-03-29T03:59', 'Europe/Madrid'), 4)).toBe('2026-03-28');
    expect(dayOf(at('2026-03-29T04:00', 'Europe/Madrid'), 4)).toBe('2026-03-29');
    expect(dayOf(new Date('2026-10-25T00:30:00Z'), 4)).toBe('2026-10-24'); // 02:30 summer time
    expect(dayOf(new Date('2026-10-25T01:30:00Z'), 4)).toBe('2026-10-24'); // 02:30 winter time
    expect(dayOf(at('2026-10-25T04:00', 'Europe/Madrid'), 4)).toBe('2026-10-25');
  });

  test.each(['Europe/Madrid', 'America/New_York', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
    'every 113 minutes of 2026 in %s: the day the zone’s formatter gives',
    (zone) => {
      onDevice(zone);
      const differ: string[] = [];
      for (let t = Date.parse('2026-01-01T00:00:00Z'); t < Date.parse('2027-01-01T00:00:00Z'); t += 113 * 60_000) {
        const instant = new Date(t);
        for (const hour of [0, 4]) {
          if (dayOf(instant, hour) !== dayOf(instant, hour, zone)) differ.push(`${instant.toISOString()} at ${hour}`);
        }
      }
      expect(differ).toEqual([]);
    },
  );

  test('when the computer’s zone changes while the page is open, the day follows it', () => {
    const instant = new Date('2026-06-10T20:00:00Z');
    onDevice('Asia/Tokyo'); // 05:00 on 11 June
    expect(dayOf(instant, 4)).toBe('2026-06-11');
    onDevice('America/New_York'); // 16:00 on 10 June
    expect(dayOf(instant, 4)).toBe('2026-06-10');
  });
});
