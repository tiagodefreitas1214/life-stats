import { describe, expect, test } from 'vitest';
import { addDays, daysFrom, eachDay, periodOf, weekdayBit, weekdayOf } from './calendar';

describe('the calendar', () => {
  test('steps over months, years and a leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysFrom('2026-12-01', '2026-12-22')).toBe(21);
    expect(daysFrom('2026-12-22', '2026-12-01')).toBe(-21);
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(eachDay('2026-12-02', '2026-12-01')).toEqual([]);
  });

  test('weekdays are counted from Monday, whatever day the week starts on', () => {
    expect(weekdayOf('2026-12-21')).toBe(0); // a Monday
    expect(weekdayOf('2026-12-20')).toBe(6); // a Sunday
    expect(weekdayBit('2026-12-21')).toBe(1);
    expect(weekdayBit('2026-12-22')).toBe(2);
    expect(weekdayBit('2026-12-20')).toBe(64);
  });

  test('a week starts on Monday or on Sunday', () => {
    expect(periodOf('2026-12-22', 'week', 'monday')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(periodOf('2026-12-20', 'week', 'monday')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(periodOf('2026-12-22', 'week', 'sunday')).toEqual({ start: '2026-12-20', end: '2026-12-26' });
    expect(periodOf('2026-12-20', 'week', 'sunday')).toEqual({ start: '2026-12-20', end: '2026-12-26' });
  });

  test('months and years are calendar ones', () => {
    expect(periodOf('2027-02-14', 'month', 'monday')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
    expect(periodOf('2028-02-14', 'month', 'monday')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(periodOf('2026-12-22', 'month', 'monday')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(periodOf('2026-12-22', 'year', 'monday')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(periodOf('2026-12-22', 'day', 'monday')).toEqual({ start: '2026-12-22', end: '2026-12-22' });
  });
});
