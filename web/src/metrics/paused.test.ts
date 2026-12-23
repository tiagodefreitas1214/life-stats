// A value logged on a paused day (step 5.11a, the plan's question 4): it stays logged and counts in averages and
// totals. A daily goal, a streak and "every N days" treat the day as paused: it neither adds nor breaks (Records' runs
// of days: records/rows.test.ts). A week, month or year with it counts the value, and counts only if met, like any
// period with a pause in it.
// For "None at all", a slip logged on a paused day is still a slip (the spec's addition g).
import { describe, expect, test } from 'vitest';
import { everyDay, logOf, TestMetric, typed } from '../testing/metric';
import { judgeEveryDays, judgeGoal } from './goals';
import { readDays, type Reading } from './reading';
import { judgeSlips } from './slips';
import { streaksOf, yesDays } from './streaks';

const TODAY = '2026-12-22';
const counted = (rs: readonly Reading[]) => rs.filter((r) => r.counts).map((r) => r.value);

describe('a paused day with a value logged on it', () => {
  test('a past pause over values before, during and after: every value read, the paused ones counted in the average, none in the streak', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-10', { unit: 'L' });
    m.goal('2026-12-10', { target: 2 });
    m.pause('2026-12-13', '2026-12-15');
    // 2 L every day but 14 Dec, paused, which has 1 L: it would have broken the streak.
    const log = logOf(everyDay('2026-12-10', 13, (day) => typed(v, day === '2026-12-14' ? 1 : 2)));
    const readings = readDays(m.def, '2026-12-10', TODAY, log, TODAY);
    expect(readings.map((r) => r.kind).every((k) => k === 'logged')).toBe(true);
    expect(readings.filter((r) => r.paused).map((r) => r.day)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15']);
    // Every value counts in an average: the paused days' too.
    expect(counted(readings)).toHaveLength(13);
    expect(counted(readings).reduce((a, b) => a! + b!, 0)).toBe(25);
    const results = judgeGoal(m.def, readings, TODAY, 'monday');
    expect(results.filter((r) => r.start >= '2026-12-13' && r.end <= '2026-12-15').map((r) => r.verdict)).toEqual([
      'none',
      'none',
      'none',
    ]);
    const s = streaksOf(results);
    // 10 to 12 Dec, then 16 to 22 Dec: one streak of 10, the paused days neither added nor broke it.
    expect(s.all.map((x) => [x.start, x.end, x.count])).toEqual([['2026-12-10', TODAY, 10]]);
  });

  test('the day after the pause’s last day is judged again', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-10', { unit: 'L' });
    m.goal('2026-12-10', { target: 2 });
    m.pause('2026-12-13', '2026-12-15');
    const log = logOf(everyDay('2026-12-10', 13, (day) => typed(v, day === '2026-12-16' ? 1 : 2)));
    const results = judgeGoal(m.def, readDays(m.def, '2026-12-10', TODAY, log, TODAY), TODAY, 'monday');
    expect(results.find((r) => r.start === '2026-12-16')?.verdict).toBe('missed');
    expect(streaksOf(results).all.map((x) => x.count)).toEqual([3, 6]);
  });

  test('a week with a paused day counts the value logged on it, and counts only if met', () => {
    const m = new TestMetric();
    const v = m.version('2026-11-30', { unit: 'km' });
    m.goal('2026-11-30', { measure: 'total', direction: 'at_least', target: 20, period: 'week' });
    m.pause('2026-12-02', '2026-12-02');
    m.pause('2026-12-09', '2026-12-09');
    // Week of 30 Nov: 18 km on its other days and 5 on the paused one, met. Week of 7 Dec: 12 and 1, not missed.
    const log = logOf({
      ...everyDay('2026-11-30', 7, (day) => typed(v, day === '2026-12-02' ? 5 : 3)),
      ...everyDay('2026-12-07', 7, (day) => typed(v, day === '2026-12-09' ? 1 : 2)),
    });
    const weeks = judgeGoal(m.def, readDays(m.def, '2026-11-30', TODAY, log, TODAY), TODAY, 'monday');
    expect(weeks[0]).toMatchObject({ start: '2026-11-30', verdict: 'met', partial: true, value: 23 });
    expect(weeks[1]).toMatchObject({ start: '2026-12-07', verdict: 'none', partial: true, value: 13 });
  });

  test('every N days: a time done on a paused day neither resets nor counts toward the due day', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'bool' });
    m.goal('2026-12-01', { direction: 'at_least', target: 1, every_days: 3 });
    m.pause('2026-12-03', '2026-12-05');
    // Done on 1 Dec, on 4 Dec (paused), and on 7 Dec: the third counted day after 1 Dec (2, 6 and 7 Dec).
    const log = logOf({ '2026-12-01': typed(v, 1), '2026-12-04': typed(v, 1), '2026-12-07': typed(v, 1) });
    const results = judgeEveryDays(m.def, readDays(m.def, '2026-12-01', TODAY, log, TODAY), TODAY);
    expect(results.slice(0, 2).map((r) => [r.start, r.end, r.verdict])).toEqual([
      ['2026-12-01', '2026-12-01', 'met'],
      ['2026-12-02', '2026-12-07', 'met'],
    ]);
  });

  test('a yes/no without a goal: a no logged on a paused day doesn’t end its days in a row', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-18', { type: 'bool', required: 1 });
    m.pause('2026-12-20', '2026-12-20');
    const log = logOf(everyDay('2026-12-18', 5, (day) => typed(v, day === '2026-12-20' ? 0 : 1)));
    const s = streaksOf(yesDays(m.def, readDays(m.def, '2026-12-18', TODAY, log, TODAY), TODAY));
    expect(s.all.map((x) => x.count)).toEqual([4]);
  });

  test('None at all: a slip logged on a paused day is still a slip, and can break; a paused day without one doesn’t add', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-10', { type: 'bool', required: 1 });
    m.goal('2026-12-10', { direction: 'none' });
    m.pause('2026-12-15', '2026-12-18');
    // A slip on 12 Dec; another on 16 Dec, paused: the second within 7 days breaks the streak.
    const log = logOf(
      everyDay('2026-12-10', 13, (day) => typed(v, ['2026-12-12', '2026-12-16'].includes(day) ? 1 : 0)),
    );
    const r = judgeSlips(m.def, readDays(m.def, '2026-12-10', TODAY, log, TODAY), TODAY);
    expect(r.slips).toEqual(['2026-12-12', '2026-12-16']);
    expect(r.breaks).toEqual(['2026-12-16']);
    expect(r.lastSlip).toBe('2026-12-16');
    expect(r.daysSinceSlip).toBe(6);
    // 10 to 14 Dec (5 days, 12 Dec's single slip doesn't break), then 19 to 22 Dec: 15, 17 and 18 Dec, paused, add none.
    expect(r.streaks.map((s) => [s.start, s.end, s.count])).toEqual([
      ['2026-12-10', '2026-12-14', 5],
      ['2026-12-19', TODAY, 4],
    ]);
  });
});
