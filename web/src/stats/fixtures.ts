// A small log for the Stats tests, on the tests' config (a metric of every kind): today is Tuesday 8 December 2026, with
// five weeks of days from Monday 2 November. No vitest import here, so the component tests can use it too.
import type { Entry } from '../repository/types';
import type { Seed } from '../testing/fixtures';
import { addDays, listDays } from '../util';

const TODAY = '2026-12-08';

/** Sleep 6–8 h (8 on weekends), the gym on Mondays and Thursdays, two cups of coffee, happiness from 5 to 8. */
export function statsEntries(): Entry[] {
  return listDays('2026-11-02', addDays(TODAY, -1)).map((day, i) => {
    const weekday = i % 7; // 0 = Monday
    return {
      day,
      values: {
        sleep: weekday >= 5 ? 8 : 6 + (i % 3),
        gym: weekday === 0 || weekday === 3,
        coffee: 2,
        screen: null,
        happy: 5 + (i % 4),
        energy: null,
        anger: i % 5 === 0 ? 2 : 0,
        read: null,
      },
    };
  });
}

/** The log for seedStore: these days and one event. Use it with today faked to TODAY. */
export const statsLog = (entries = statsEntries()): Seed => ({
  entries,
  events: [{ id: '1', day: '2026-11-20', title: 'Moved house', text: '', tags: [] }],
});
