// The calendar's rules: its weeks, where each key goes, and where it opens.
import { describe, expect, test } from 'vitest';
import { listDays, monthOf, weekdayIndex } from '../util';
import {
  addMonths,
  beside,
  canChoose,
  dayOfKey,
  monthHasDays,
  monthOfKey,
  monthsShown,
  nearest,
  nextMonth,
  weeksOf,
} from './month';

describe('the weeks of a month', () => {
  test('from Monday to Sunday, with the days before the 1st to be seen and nothing after the last', () => {
    const weeks = weeksOf('2026-12');
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(weeks[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  });

  test('every day of every month is there once, in its column, whatever the clocks do', () => {
    for (let y = 2023; y <= 2028; y++)
      for (let m = 1; m <= 12; m++) {
        const month = `${y}-${String(m).padStart(2, '0')}`;
        const weeks = weeksOf(month);
        expect(weeks.length).toBeGreaterThanOrEqual(4);
        expect(weeks.length).toBeLessThanOrEqual(6);
        for (const week of weeks) {
          expect(week).toHaveLength(7);
          week.forEach((day, i) => day && expect(weekdayIndex(day)).toBe(i));
        }
        const days = weeks.flat().filter((d) => d !== null && monthOf(d) === month);
        expect(days).toEqual(listDays(month + '-01', addMonths(month + '-31', 0)));
      }
  });
});

test('a month later or earlier keeps the day, or takes the last one of a shorter month', () => {
  expect(addMonths('2026-12-27', 1)).toBe('2027-01-27');
  expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  expect(addMonths('2026-03-31', -13)).toBe('2025-02-28');
});

test('what can be chosen, and the nearest day that can', () => {
  const some = { min: '2026-02-10', max: '2026-12-27' };
  expect([canChoose('2026-02-09', some), canChoose('2026-02-10', some)]).toEqual([false, true]);
  expect([canChoose('2026-12-27', some), canChoose('2026-12-28', some)]).toEqual([true, false]);
  expect([canChoose('1990-01-01', {}), canChoose('2090-01-01', {})]).toEqual([true, true]);
  expect([nearest('2025-01-01', some), nearest('2027-01-01', some), nearest('2026-05-05', some)]).toEqual([
    '2026-02-10',
    '2026-12-27',
    '2026-05-05',
  ]);
  expect(['2026-01', '2026-02', '2026-12', '2027-01'].map((m) => monthHasDays(m, some))).toEqual([
    false,
    true,
    true,
    false,
  ]);
});

test('each key goes where design.md says, and never past what can be chosen', () => {
  const go = (key: string, shift = false, from = '2026-10-14') => dayOfKey(key, shift, from, { max: '2026-12-27' });
  expect(go('ArrowLeft')).toBe('2026-10-13');
  expect(go('ArrowRight')).toBe('2026-10-15');
  expect(go('ArrowUp')).toBe('2026-10-07');
  expect(go('ArrowDown')).toBe('2026-10-21');
  expect(go('Home')).toBe('2026-10-12');
  expect(go('End')).toBe('2026-10-18');
  expect(go('PageUp')).toBe('2026-09-14');
  expect(go('PageDown')).toBe('2026-11-14');
  expect(go('PageUp', true)).toBe('2025-10-14');
  expect(go('PageDown', true)).toBe('2026-12-27');
  expect(go('ArrowRight', false, '2026-12-27')).toBe('2026-12-27');
  expect(go('End', false, '2026-12-25')).toBe('2026-12-27');
  expect(go('a')).toBeNull();
  // The day the clocks change is a day like any other.
  expect(dayOfKey('ArrowRight', false, '2026-10-25', {})).toBe('2026-10-26');
  expect(dayOfKey('ArrowLeft', false, '2026-03-29', {})).toBe('2026-03-28');
});

test('over the twelve months the arrows go by one and by a row, and Page Up by year', () => {
  const go = (key: string) => monthOfKey(key, '2026-05-31', { max: '2026-12-27' });
  expect(go('ArrowLeft')).toBe('2026-04-30');
  expect(go('ArrowDown')).toBe('2026-08-31');
  expect(go('Home')).toBe('2026-01-31');
  expect(go('End')).toBe('2026-12-27');
  expect(go('PageUp')).toBe('2025-05-31');
  expect(go('Enter')).toBeNull();
});

describe('two months side by side', () => {
  const limits = { min: '2026-03-10', max: '2026-12-27' };

  test('move as little as they can, and never show one with nothing to choose where there is another', () => {
    expect(monthsShown('2026-11', '2026-11-25', limits, true)).toEqual(['2026-11', '2026-12']);
    expect(monthsShown('2026-12', '2026-12-27', limits, true)).toEqual(['2026-11', '2026-12']);
    expect(monthsShown('2026-10', '2026-11-25', limits, true)).toEqual(['2026-10', '2026-11']);
    expect(monthsShown('2026-10', '2026-12-01', limits, true)).toEqual(['2026-11', '2026-12']);
    expect(monthsShown('2026-10', '2026-04-01', limits, true)).toEqual(['2026-04', '2026-05']);
    expect(monthsShown('2026-02', '2026-03-10', limits, true)).toEqual(['2026-03', '2026-04']);
  });

  test('are one while the log is all in one month, or without the room for two', () => {
    expect(monthsShown('2026-12', '2026-12-27', { min: '2026-12-02', max: '2026-12-27' }, true)).toEqual(['2026-12']);
    expect(monthsShown('2026-06', '2026-11-25', limits, false)).toEqual(['2026-11']);
  });

  test('always hold the day, both with something to choose', () => {
    for (let first = '2026-01'; first <= '2027-02'; first = nextMonth(first, 1))
      for (const day of listDays(limits.min, limits.max)) {
        const shown = monthsShown(first, day, limits, true);
        expect(shown).toHaveLength(2);
        expect(shown).toContain(monthOf(day));
        expect(shown[1]).toBe(nextMonth(shown[0]!, 1));
        expect(shown.every((m) => monthHasDays(m, limits))).toBe(true);
      }
  });
});

describe('where it opens', () => {
  const size = { width: 333, height: 380 };
  const button = (left: number, top: number) => ({ left, right: left + 44, top, bottom: top + 44 });

  test('under its button, from its left edge or its right one', () => {
    expect(beside(button(100, 90), size, { width: 1280, height: 800 })).toEqual({ left: 100, top: 140 });
    expect(beside(button(1100, 90), size, { width: 1280, height: 800 })).toEqual({ left: 811, top: 140 });
  });

  test('at its side in a low window, so its button stays in view', () => {
    const room = { width: 720, height: 520 };
    const before = beside(button(600, 170), size, room);
    expect([before.left + size.width, before.top]).toEqual([600 - 6, 520 - 8 - size.height]);
    const at = button(100, 170);
    expect(beside(at, size, room).left).toBe(at.right + 6);
  });

  test('over it at the foot of the window, and whole inside it whatever its size', () => {
    expect(beside(button(100, 700), size, { width: 1280, height: 800 }).top).toBe(700 - 6 - 380);
    for (const room of [
      { width: 720, height: 520 },
      { width: 660, height: 400 },
      { width: 1280, height: 800 },
    ])
      for (let left = 0; left < room.width; left += 61)
        for (let top = -20; top < room.height; top += 47) {
          const at = beside(button(left, top), size, room);
          expect(at.left).toBeGreaterThanOrEqual(8);
          expect(at.left + size.width).toBeLessThanOrEqual(room.width - 8);
          expect(at.top).toBeGreaterThanOrEqual(8);
          expect(at.top + size.height).toBeLessThanOrEqual(room.height - 8);
        }
  });
});
