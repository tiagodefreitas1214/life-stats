// The Stats range: what each preset covers, the custom range kept within the log, and the period compared with.
import { expect, test } from 'vitest';
import { periodOf } from '../metrics/calendar';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import { everyGoal } from '../testing/goals';
import { seedStore } from '../testing/fixtures';
import { monthsBack, presetRange, previousRange, rangeAround, rangeSummary, shownRange } from './range';

const TODAY = '2026-12-08'; // a Tuesday

test('each preset covers its days up to today', () => {
  expect(presetRange('week', TODAY, '2026-01-01')).toEqual(['2026-12-07', TODAY]);
  expect(presetRange('lastweek', TODAY, '2026-01-01')).toEqual(['2026-11-30', '2026-12-06']);
  // On a Sunday this week is the whole of it, from its Monday.
  expect(presetRange('week', '2026-12-13', '2026-01-01')).toEqual(['2026-12-07', '2026-12-13']);
  expect(presetRange('month', TODAY, '2026-01-01')).toEqual(['2026-12-01', TODAY]);
  expect(presetRange('lastmonth', TODAY, '2026-01-01')).toEqual(['2026-11-01', '2026-11-30']);
  expect(presetRange('3m', TODAY, '2026-01-01')).toEqual(['2026-10-01', TODAY]);
  expect(presetRange('6m', TODAY, '2026-01-01')).toEqual(['2026-07-01', TODAY]);
  expect(presetRange('12m', TODAY, '2026-01-01')).toEqual(['2026-01-01', TODAY]);
  expect(presetRange('year', TODAY, '2026-01-01')).toEqual(['2026-01-01', TODAY]);
  expect(presetRange('all', TODAY, '2025-03-14')).toEqual(['2025-03-14', TODAY]);
});

test('months back cross the year', () => {
  expect(monthsBack('2026-02-15', 2)).toBe('2025-12-01');
});

test('the shown range never starts before the log or ends after today, and takes dates in either order', () => {
  const base = { today: TODAY, start: '2026-11-01' };
  expect(shownRange({ ...base, choice: '12m', from: '', to: '' })).toEqual(['2026-11-01', TODAY]);
  expect(shownRange({ ...base, choice: 'custom', from: '2026-12-31', to: '2026-11-20' })).toEqual([
    '2026-11-20',
    TODAY,
  ]);
  expect(shownRange({ ...base, choice: 'custom', from: '2026-11-20', to: '' })).toBeNull();
  // Both dates before the log: never a range that ends before it starts.
  expect(shownRange({ ...base, choice: 'custom', from: '2026-01-01', to: '2026-02-01' })).toEqual([
    '2026-02-01',
    '2026-02-01',
  ]);
});

test('each preset is compared with the period before it, in words', () => {
  expect(previousRange('week', '2026-12-07', TODAY)).toEqual({
    from: '2026-11-30',
    to: '2026-12-01',
    label: 'same days last week',
  });
  expect(previousRange('lastweek', '2026-11-30', '2026-12-06')?.label).toBe('the week before');
  // This month: the same days of last month, cut at its end.
  expect(previousRange('month', '2026-03-01', '2026-03-31')).toEqual({
    from: '2026-02-01',
    to: '2026-02-28',
    label: 'same days last month',
  });
  expect(previousRange('lastmonth', '2026-11-01', '2026-11-30')).toMatchObject({
    from: '2026-10-01',
    to: '2026-10-31',
  });
  expect(previousRange('year', '2026-01-01', TODAY)).toMatchObject({
    from: '2025-01-01',
    label: 'same days last year',
  });
  expect(previousRange('custom', '2026-12-01', '2026-12-05')).toEqual({
    from: '2026-11-26',
    to: '2026-11-30',
    label: 'previous 5 days',
  });
});

test('there is nothing to compare with for All time, or before the log started', () => {
  expect(previousRange('all', '2026-11-01', TODAY)).toBeNull();
  expect(previousRange('week', '2026-12-07', TODAY, '2026-12-01')).toBeNull();
});

test('the line under the range', () => {
  expect(rangeSummary('2026-12-07', TODAY, 1)).toBe(
    'Monday, 7 December 2026 – Tuesday, 8 December 2026 · 2 days, 1 logged. Each metric counts from its own first day.',
  );
});

test('from a ring: the days around the open one that each goal the creator makes is read in', () => {
  seedStore();
  const goals = everyGoal('2026-01-01').map((g) => goalOn(g.def, TODAY)!);
  const found = new Map<string, Set<string>>();
  for (const goal of goals) {
    const by = goal.direction === 'none' ? 'none' : goal.every_days !== null ? 'every N days' : judgedOver(goal);
    const now = rangeAround(goal, TODAY, TODAY);
    const past = rangeAround(goal, '2025-02-12', TODAY); // a Wednesday
    // Never less than what the goal is judged over, on the day that was open.
    if (goal.direction !== 'none') {
      const { start, end } = periodOf('2025-02-12', judgedOver(goal));
      expect([past.from <= start, past.to >= end]).toEqual([true, true]);
    }
    const said = [now.range, past.from, past.to].join(' ');
    found.set(by, (found.get(by) ?? new Set()).add(said));
  }
  expect(Object.fromEntries([...found].map(([by, said]) => [by, [...said]]))).toEqual({
    day: ['week 2025-02-10 2025-02-16'],
    week: ['week 2025-02-10 2025-02-16'],
    month: ['month 2025-02-01 2025-02-28'],
    year: ['year 2025-01-01 2025-12-31'],
    'every N days': ['month 2025-02-01 2025-02-28'],
    none: ['month 2025-02-01 2025-02-28'],
  });
});

test('from a small drawing, with no goal: the month; the one still running is its preset, today’s last day too', () => {
  expect(rangeAround(null, '2026-12-01', TODAY)).toEqual({ range: 'month', from: '', to: '' });
  expect(rangeAround(null, '2026-11-30', TODAY)).toEqual({ range: 'custom', from: '2026-11-01', to: '2026-11-30' });
});
