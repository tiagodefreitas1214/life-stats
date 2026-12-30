// The card to try, with no page: the real session of writing in a goal, on made-up progress and a made-up day, which stores
// nothing and has nothing to say or to ask.
import { beforeEach, expect, test, vi } from 'vitest';
import { getNotice } from '../../../shell/notice';
import type { YearGoalDef } from '../../../goals/defs';
import { progressOf } from '../../../goals/progress';
import { answering } from '../../../testing/questions';
import { seedStore } from '../../../testing/fixtures';
import { yearGoal } from '../../../testing/yearGoals';
import type { YearGoal } from '../../../repository/types';
import { repository } from '../../../data';
import { trialOf } from './trial';

const TODAY = '2027-01-01';
beforeEach(() => seedStore());

/** The trial of a goal, and the goal as its card has it now. */
function trying(def: YearGoalDef) {
  let now: YearGoal | null = null;
  const trial = trialOf(def, TODAY, (goal) => (now = goal));
  now ??= trial.first;
  return { ...trial, id: def.goal.id, now: () => progressOf(now!).now, goal: () => now! };
}

test('starts a third of the way there, a third of its term gone, with no event to make', () => {
  const { now, day, goal } = trying(yearGoal('sum', { target: 12 }, []));
  expect([now(), day]).toEqual([4, '2027-05-01']);
  expect(goal().goal.on_timeline).toBe(0);
});

test('“+1”, its box and a total under it are written as on the page, on the day of the example', async () => {
  const { session, id, now, goal, day } = trying(yearGoal('sum', { target: 12 }, []));
  session.plusOne(id);
  session.plusOne(id);
  await vi.waitFor(() => expect(now()).toBe(6));
  expect(goal().entries.at(-1)!.day).toBe(day);
  session.openBox(id);
  session.changeBox({ ...session.get().open!.box, n: 3 } as never);
  await session.saveBox();
  expect(now()).toBe(3);
  expect(session.get().open).toBeNull();
});

test('a result, a value, an item and “I did it!” are written too', async () => {
  const average = trying(yearGoal('average', { target: 8, direction: 'up', decimals: 1 }, []));
  const had = average.goal().entries.length;
  average.session.openBox(average.id);
  average.session.changeBox({ ...average.session.get().open!.box, n: 9.5 } as never);
  await average.session.saveBox();
  expect(average.goal().entries).toHaveLength(had + 1);

  const list = trying(yearGoal('checklist', {}, [['Rome', null], ['Oslo', null], ['Fès', null]])); // prettier-ignore
  expect(list.now()).toBe(1);
  const left = list.goal().items.find((i) => !i.done_on)!;
  await list.session.tickItem(list.id, left.id);
  expect(list.now()).toBe(2);
  await list.session.untickItem(list.id, left.id);
  expect(list.now()).toBe(1);

  const once = trying(yearGoal('once', {}));
  once.session.openBox(once.id);
  await once.session.saveBox();
  expect(once.goal().goal.done_on).toBe(once.day);
});

test('stores nothing, says nothing and asks nothing, also when it is reached and taken back', async () => {
  const asked = answering();
  const write = vi.spyOn(repository(), 'addGoalEntry');
  const { session, id, now } = trying(yearGoal('sum', { target: 3, on_timeline: 1 }, []));
  for (let i = 0; i < 4; i++) session.plusOne(id);
  await vi.waitFor(() => expect(now()).toBe(5));
  session.openBox(id);
  session.changeBox({ ...session.get().open!.box, n: 1 } as never);
  await session.saveBox();
  expect(now()).toBe(1);
  expect(write).not.toHaveBeenCalled();
  expect(await repository().getYearGoals()).toMatchObject({ goals: [] });
  expect(getNotice()).toBeNull();
  expect(asked).not.toHaveBeenCalled();
});
