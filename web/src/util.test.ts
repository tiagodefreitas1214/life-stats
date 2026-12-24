// The date, number and parsing helpers every view leans on: these tests pin what they do, so a change to them can't
// go unnoticed.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './i18n';
import {
  addDays,
  daysInclusive,
  firstOfMonth,
  fmt,
  fmtClock,
  fmtDate,
  inputNumber,
  isWeekend,
  lastOfMonth,
  listDays,
  longDate,
  monthName,
  numText,
  parseNumber,
  weekdayIndex,
  weekdayOrder,
  weekStartOf,
} from './util';

describe('days', () => {
  it('counts across months, leap days and the clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // over the switch to summer time in Europe
    expect(daysInclusive('2026-12-01', '2026-12-07')).toBe(7);
    expect(listDays('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('starts weeks on Monday, or on Sunday when the setting says so', () => {
    expect(weekStartOf('2026-12-07', 'monday')).toBe('2026-12-07'); // a Monday
    expect(weekStartOf('2026-12-13', 'monday')).toBe('2026-12-07'); // the Sunday after
    expect(weekStartOf('2026-12-13', 'sunday')).toBe('2026-12-13'); // a Sunday starts its own week
    expect(weekStartOf('2026-12-12', 'sunday')).toBe('2026-12-06'); // the Saturday before it
    expect(weekStartOf('2026-12-07', 'sunday')).toBe('2026-12-06');
    expect(weekStartOf('2027-01-01', 'sunday')).toBe('2026-12-27'); // across the new year
    expect(weekdayOrder('monday')).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder('sunday')).toEqual([6, 0, 1, 2, 3, 4, 5]);
    expect(weekdayIndex('2026-12-13')).toBe(6);
    expect(isWeekend('2026-12-12')).toBe(true);
    expect(isWeekend('2026-12-11')).toBe(false);
  });

  it('finds the ends of a month', () => {
    expect(firstOfMonth('2026-02-17')).toBe('2026-02-01');
    expect(lastOfMonth('2026-02-17')).toBe('2026-02-28');
    expect(lastOfMonth('2028-02-03')).toBe('2028-02-29');
  });

  it('writes dates the European way', () => {
    expect(longDate('2026-12-07')).toBe('Monday, 7 December 2026');
  });
});

describe('numbers', () => {
  // As a version spells them: its unit and its time format.
  const hours = { unit: 'h', time_format: 'hm' } as const;
  const litres = { unit: 'L' };

  it('rounds to two decimals and groups thousands', () => {
    expect(fmt(7.256)).toBe('7.26');
    expect(fmt(4500.4)).toBe('4,500');
    expect(fmtClock(3.75)).toBe('3:45');
  });

  it('shows a value with its unit, and hours as hours and minutes', () => {
    expect(numText(litres, 0.1)).toBe('0.1 L');
    // A metric with 3 decimals shows its third; the others round to two.
    expect(numText({ unit: 'kg', decimals: 3 }, 1.125)).toBe('1.125 kg');
    expect(numText({ unit: 'kg', decimals: 2 }, 1.125)).toBe('1.13 kg');
    expect(fmt(0.125, 3)).toBe('0.125');
    expect(numText(hours, 3.75)).toBe('3 h 45 min');
    expect(numText(hours, 0.5)).toBe('30 min');
  });

  it('reads what was typed, with a comma or a point', () => {
    expect(parseNumber(' 2,5 ', litres)).toBe(2.5);
    expect(parseNumber('', litres)).toBeNull();
    expect(parseNumber('abc', litres)).toBeNull();
    expect(parseNumber('3:45', hours)).toBe(3.75);
    expect(parseNumber('3h45', hours)).toBe(3.75);
    expect(parseNumber('45m', hours)).toBe(0.75);
    expect(parseNumber('2h', hours)).toBe(2);
  });
});

describe('formatters kept per language', () => {
  afterEach(() => setLanguage('en'));
  const numbers = [0, -0, 0.005, 2.5, 7.256, -3.333, 999.995, 1000, 4500.4, 45000, 1234567.891, 1e-7];
  const days = ['2026-01-01', '2026-03-29', '2026-10-25', '2028-02-29', '2026-12-31'];
  const written = () => ({
    fmt: numbers.map((n) => fmt(n)),
    input: numbers.map(inputNumber),
    days: days.map((d) => [fmtDate(d), longDate(d), monthName(d.slice(0, 7)), fmtDate(d, { weekday: 'short' })]),
  });
  // What the page wrote before it kept its formatters: a new one for every call.
  const asBefore = (locale: string) => ({
    fmt: numbers.map((v) => {
      const r = Math.round(v * 100) / 100 + 0;
      return Math.abs(r) >= 1000
        ? Math.round(r).toLocaleString(locale)
        : r.toLocaleString(locale, { maximumFractionDigits: 2, useGrouping: false });
    }),
    input: numbers.map((v) => v.toLocaleString(locale, { maximumFractionDigits: 10, useGrouping: false })),
    days: days.map((d) => {
      const at = new Date(d + 'T00:00:00Z');
      const date = (o?: Intl.DateTimeFormatOptions) => at.toLocaleDateString(locale, { timeZone: 'UTC', ...o });
      return [
        date(),
        date({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        date({ month: 'long', year: 'numeric' }),
        date({ weekday: 'short' }),
      ];
    }),
  });

  it('write what a new formatter writes, in each language and after switching back', () => {
    expect(written()).toEqual(asBefore('en-GB'));
    setLanguage('es');
    expect(written()).toEqual(asBefore('es-ES'));
    setLanguage('en');
    expect(written()).toEqual(asBefore('en-GB'));
    expect(fmt(2.5)).toBe('2.5');
  });
});
