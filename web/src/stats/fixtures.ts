// A small log for the Stats tests, on the tests' definitions (a metric of every kind): today is Tuesday 8 December
// 2026, with five weeks of days from Monday 2 November. No vitest import here, so the component tests can use it too.
import type { Day } from '../model/types';
import type { LoggedDay } from '../repository/types';
import { TEST_DEFS } from '../testing/definitions';
import { logged, type Seed } from '../testing/fixtures';
import { addDays, listDays } from '../util';
import type { RangeShown } from './range';

const TODAY = '2026-12-08';

/** Two picked dates, as Stats shows them. */
export const between = (from: Day, to: Day): RangeShown => ({ range: 'custom', from, to, first: from, last: to });

/** Sleep 6–8 h (8 on weekends), the gym on Mondays and Thursdays, two cups of coffee, happiness from 5 to 8. */
export function statsDays(): LoggedDay[] {
  return listDays('2026-11-02', addDays(TODAY, -1)).map((day, i) => {
    const weekday = i % 7; // 0 = Monday
    return logged(day, {
      sleep: weekday >= 5 ? 8 : 6 + (i % 3),
      gym: weekday === 0 || weekday === 3 ? 1 : 0,
      coffee: 2,
      happy: 5 + (i % 4),
      anger: i % 5 === 0 ? 'Moderate' : 'None',
    });
  });
}

/** The log for seedStore: these days and one event, marked on Mood's charts. Use it with today faked to TODAY. */
export const statsLog = (log = statsDays()): Seed => ({
  defs: { ...TEST_DEFS, eventMarkersOn: ['mood'] },
  log,
  events: [{ id: '1', day: '2026-11-20', title: 'Moved house', text: '', tags: [], kind: 'note', goal: null }],
});
