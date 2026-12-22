import { describe, expect, test } from 'vitest';
import { everyDay, logOf, TestMetric, typed } from '../testing/metric';
import { judgeGoal } from './goals';
import { readDays } from './reading';
import { streaksOf, yesDays } from './streaks';

const TODAY = '2026-12-22';

describe('streaks', () => {
  test('a daily goal counts days: paused, skipped and blank days neither add nor break; a miss ends it', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-10', { unit: 'L' });
    m.goal('2026-12-10', { target: 2 });
    m.pause('2026-12-12', '2026-12-12');
    const log = logOf({
      ...everyDay('2026-12-10', 13, (day) => (day === '2026-12-15' ? null : typed(v, day === '2026-12-17' ? 1 : 2))),
      '2026-12-12': { skipped: true },
      '2026-12-13': { skipped: true },
    });
    const results = judgeGoal(m.def, readDays(m.def, '2026-12-10', TODAY, log, TODAY), TODAY, 'monday');
    const s = streaksOf(results);
    // 10, 11, 14 and 16 Dec met (12 paused, 13 skipped, 15 left blank); 17 Dec missed; 18 to 22 Dec met.
    expect(s.all.map((x) => [x.start, x.end, x.count])).toEqual([
      ['2026-12-10', '2026-12-16', 4],
      ['2026-12-18', TODAY, 5],
    ]);
    expect(s.current?.count).toBe(5);
    expect(s.best?.start).toBe('2026-12-18');
  });

  test("a required day left unanswered ends it until it is answered; today not yet logged doesn't", () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'L', required: 1 });
    m.goal('2026-12-14', { target: 2 });
    const days = everyDay('2026-12-14', 8, (day) => (day === '2026-12-17' ? null : typed(v, 2)));
    const read = (log: ReturnType<typeof logOf>) =>
      streaksOf(judgeGoal(m.def, readDays(m.def, '2026-12-14', TODAY, log, TODAY), TODAY, 'monday'));
    expect(read(logOf(days)).current).toEqual({ start: '2026-12-18', end: '2026-12-21', count: 4 });
    expect(read(logOf({ ...days, '2026-12-17': typed(v, 3) })).current?.count).toBe(8);
  });

  test('a goal of days a week counts weeks; the week still open neither adds nor breaks', () => {
    const m = new TestMetric();
    const v = m.version('2026-11-23', { type: 'bool', when_blank: 'default' });
    m.goal('2026-11-23', { target: 1, period: 'week', days_count: 2, days_limit: 'at_least' });
    const yes = ['2026-11-23', '2026-11-24', '2026-11-30', '2026-12-01', '2026-12-07', '2026-12-14', '2026-12-15'];
    const log = logOf(Object.fromEntries(yes.map((d) => [d, typed(v, 1)])));
    const s = streaksOf(judgeGoal(m.def, readDays(m.def, '2026-11-23', TODAY, log, TODAY), TODAY, 'monday'));
    expect(s.all.map((x) => [x.start, x.end, x.count])).toEqual([
      ['2026-11-23', '2026-12-06', 2],
      ['2026-12-14', '2026-12-20', 1],
    ]);
    expect(s.current?.count).toBe(1);
    expect(s.best?.count).toBe(2);
  });

  test("set weekdays: the days it doesn't ask for neither add nor break", () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'bool', when_blank: 'default' });
    m.goal('2026-12-14', { target: 1, weekdays: 1 | 4 | 16 }); // Monday, Wednesday, Friday
    const log = logOf(
      Object.fromEntries(['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21'].map((d) => [d, typed(v, 1)])),
    );
    const s = streaksOf(judgeGoal(m.def, readDays(m.def, '2026-12-14', TODAY, log, TODAY), TODAY, 'monday'));
    expect(s.current).toEqual({ start: '2026-12-14', end: '2026-12-21', count: 4 });
  });

  test('a yes/no metric without a goal counts days with a yes', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-15', { type: 'bool', when_blank: 'default' });
    const log = logOf({
      '2026-12-14': typed(v, 1), // before the first day: it counts alone, in the stats
      ...Object.fromEntries(
        ['2026-12-15', '2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map((d) => [
          d,
          typed(v, 1),
        ]),
      ),
    });
    const s = streaksOf(yesDays(m.def, readDays(m.def, '2026-12-14', TODAY, log, TODAY), TODAY));
    expect(s.all.map((x) => [x.start, x.end, x.count])).toEqual([
      ['2026-12-15', '2026-12-16', 2],
      ['2026-12-18', '2026-12-21', 4], // 17 Dec is a default "no"; today, not logged yet, doesn't break
    ]);
  });
});
