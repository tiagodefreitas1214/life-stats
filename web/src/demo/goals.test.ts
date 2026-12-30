// The demo's goals: whatever the day it is made on, every kind, group and pace is among them, one waits to be checked, one has
// no last day, one is of several years and one starts later; and the reached ones have their event.
import { describe, expect, test } from 'vitest';
import { GROUPS } from '../goals/groups';
import { readYearGoal } from '../goals/reading';
import { waitingGoals } from '../goals/reminders';
import { validateYearGoal } from '../goals/validate';
import { ICONS } from '../icons/icons';
import { daysFrom } from '../metrics/calendar';
import { newInfo } from '../model/database';
import { addDays } from '../model/day';
import type { Day } from '../model/types';
import { goalIn } from '../repository/yearGoals';
import { goalWorld, written } from '../testing/yearGoals';
import { evening } from './days';
import { GOALS, goalWrites } from './goals';

/** The demo's goals made on a day, and their events. */
function madeOn(today: Day, days = 150) {
  const info = newInfo('demo', evening(addDays(today, -1)));
  const w = written(goalWorld([], today), goalWrites(today, days, info, []));
  return { w, defs: w.goals.map((g) => goalIn(w, g.id)) };
}

describe('the demo’s goals', () => {
  test('on any day of two years there is every kind, group and pace, and the rest of what a goal can be', () => {
    for (let day = '2027-01-01'; day < '2029-01-01'; day = addDays(day, 5)) {
      const { w, defs } = madeOn(day);
      expect(defs.map((d) => d.goal.name)).toEqual(GOALS.map((g) => g.name));
      expect(defs.flatMap(validateYearGoal), day).toEqual([]);
      const read = defs.map((d) => readYearGoal(d, day));
      const all = (list: unknown[]) => [...new Set(list)].sort();
      expect(all(defs.map((d) => d.goal.kind)), day).toEqual(['average', 'checklist', 'once', 'sum', 'value']);
      expect(all(defs.map((d) => d.goal.counts)), day).toEqual(['any', 'end', null]);
      expect(all(read.map((r) => r.group)), day).toEqual([...GROUPS].sort());
      expect(all(read.map((r) => r.pace?.pace ?? 'none')), day).toEqual(['behind', 'far_behind', 'none', 'well']);
      expect(
        waitingGoals(defs, day).map((x) => [w.goals.find((g) => g.id === x.goalId)!.name, x.why]),
        day,
      ).toEqual([['5 km under 25 minutes', 'reminder']]);
      const names = (test: (goal: (typeof w.goals)[number]) => boolean) => w.goals.filter(test).map((g) => g.name);
      expect(names((g) => g.last_day === null)).toEqual(['See the northern lights', 'Visit 30 countries']);
      expect(names((g) => g.first_day > day)).toEqual(['Swim 40 km']);
      expect(names((g) => g.last_day !== null && daysFrom(g.first_day, g.last_day) > 800)).toEqual(['Pay off the car']);
      // An event for each reached one, on its day.
      const reached = defs.flatMap((d, i) => (read[i]!.group === 'reached' ? [[d.goal.id, read[i]!.day]] : []));
      expect(w.events.map((e) => [e.goal_id, e.day]).sort(), day).toEqual(reached.sort());
    }
  });

  test('what each one says, on the day they are tried', () => {
    const { defs } = madeOn('2026-12-15');
    const said = defs.map((d) => {
      const { group, now, asked, pace } = readYearGoal(d, '2026-12-15');
      return [d.goal.name, group, now, asked, pace?.pace ?? null];
    });
    expect(said).toEqual([
      ['Read 24 books', 'active', 11, 24, 'well'],
      ['Save €3,000', 'active', 750, 3000, 'behind'],
      ['Run 300 km', 'active', 30, 300, 'far_behind'],
      ['Weigh 75 kg', 'active', 78.1, 75, 'well'],
      ['5 km under 25 minutes', 'active', 1561, 1500, null],
      ['Finish the language course with 8', 'active', 8.175, 8, 'well'],
      ['Finish the photography course with 7', 'reached', 7.375, 7, null],
      ['Cook 5 new dishes', 'reached', 6, 5, null],
      ['Cook a dish from 12 countries', 'active', 5, 12, 'well'],
      ['Paint every room', 'out_of_time', 3, 5, null],
      ['Run a half marathon', 'reached', null, null, null],
      ['See the northern lights', 'active', null, null, null],
      ['Learn 1,000 words of Italian', 'abandoned', 65, 1000, null],
      ['Visit 30 countries', 'active', 12, 30, null],
      ['Pay off the car', 'active', 1000, 9000, 'well'],
      ['Swim 40 km', 'active', 0, 40, null],
    ]);
  });

  test('for the speed tests there are as many as asked, the same ones under numbered names', () => {
    const info = newInfo('demo', evening('2026-12-14'));
    const w = written(goalWorld([], '2026-12-15'), goalWrites('2026-12-15', 150, info, [], 40));
    expect(new Set(w.goals.map((g) => g.name)).size).toBe(40);
    expect(w.goals.map((g) => g.name)).toContain('Read 24 books 3');
    expect(w.goals.map((g) => goalIn(w, g.id)).flatMap(validateYearGoal)).toEqual([]);
  });

  test('one made before the demo’s first day is left out, and every icon is one there is', () => {
    expect(madeOn('2026-12-15', 60).defs.map((d) => d.goal.name)).toEqual(['Swim 40 km']);
    expect(GOALS.map((g) => g.fields?.icon).filter((i) => i && !(ICONS as readonly string[]).includes(i))).toEqual([]);
  });
});
