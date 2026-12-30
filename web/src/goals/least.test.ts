// The nearest number a goal can be changed to: by hand for each kind, and by the thousand against the planner that saves it.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { planEditYearGoal, yearGoalDraftOf, YearGoalRefused } from '../repository/yearGoals';
import { goalWorld, randomYearGoal, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { fromUnits, toUnits } from './done';
import { standingOf } from './groups';
import { leastTarget } from './least';

const TODAY = '2027-07-15';

test('it is one past what is already done, in the smallest unit the goal has', () => {
  const books = yearGoal('sum', { target: 12 }, [['2027-02-01', 3], ['2027-03-01', 4]]); // prettier-ignore
  expect(leastTarget(books)).toEqual({ n: 8, is: 'least' });
  const money = yearGoal('sum', { target: 5000, decimals: 2 }, [['2027-02-01', 3500], ['2027-03-01', -100]]); // prettier-ignore
  expect(leastTarget(money)).toEqual({ n: 3500.01, is: 'least' });
  const down = { target: 75, start_value: 82, direction: 'down', counts: 'end', decimals: 1 } as const;
  expect(leastTarget(yearGoal('value', down, [['2027-02-01', 77.6]]))).toEqual({ n: 77.5, is: 'most' });
  const up = { target: 20, start_value: 5, direction: 'up', counts: 'any' } as const;
  const best = yearGoal('value', up, [['2027-02-01', 12], ['2027-03-01', 9]]); // prettier-ignore
  expect(leastTarget(best)).toEqual({ n: 13, is: 'least' });
  const some = yearGoal('checklist', { target: 5 }, [['A', '2027-02-01'], ['B', '2027-02-02'], ['C', null]]); // prettier-ignore
  expect(leastTarget(some)).toEqual({ n: 3, is: 'least' });
});

test('nothing limits it while nothing is written, nor in an average', () => {
  expect(leastTarget(yearGoal('sum', { target: 12 }))).toBeNull();
  expect(leastTarget(yearGoal('checklist', {}, [['A', null]]))).toBeNull();
  expect(leastTarget(yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', 9]]))).toBeNull();
  expect(leastTarget(yearGoal('once'))).toBeNull();
});

/** The codes the planner refuses a goal with another number for; none when it takes it. */
function refusals(def: YearGoalDef, target: number): string[] {
  const draft = yearGoalDraftOf({ goal: def.goal, entries: [...def.entries], items: [...def.items], tag: null });
  try {
    planEditYearGoal(def.goal.id, { ...draft, goal: { ...draft.goal, target } }, goalWorld([def], TODAY));
    return [];
  } catch (e) {
    if (!(e instanceof YearGoalRefused)) throw e;
    return e.issues.map((i) => i.code);
  }
}

test('a thousand goals: the planner takes that number, and says of the one before it that it is already done', () => {
  const random = seeded(27).next;
  let tried = 0;
  for (let i = 0; i < 1500; i++) {
    const def = randomYearGoal(random);
    const { kind } = def.goal;
    const least = leastTarget(def);
    if (!least || (kind !== 'sum' && kind !== 'value') || standingOf(def, TODAY).group === 'reached') continue;
    const before = fromUnits(def, toUnits(def, least.n) + (least.is === 'least' ? -1 : 1));
    const already = 'issue.yearGoalAlready';
    if (least.n !== def.goal.target) expect(refusals(def, least.n)).not.toContain(already);
    if (before !== def.goal.target) expect(refusals(def, before)).toContain(already);
    tried++;
  }
  expect(tried).toBeGreaterThan(200);
});
