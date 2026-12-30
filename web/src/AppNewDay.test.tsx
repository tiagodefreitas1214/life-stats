// @vitest-environment jsdom
// A day that begins with the page open (App.tsx): what has waited long enough is erased, then the goals that ended reached
// get their event, and the page has both without a reload. One test for the file, as App.test.tsx says.
import { act, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from './App';
import { DEFS, events, goalReading, setRepository, yearGoals } from './data';
import { yearGoalDraftOf } from './repository/yearGoals';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';
import { metricId } from './testing/local';
import { yearGoal } from './testing/yearGoals';

test('the page left open into a new day erases what is due, and shows the event of a goal that ended reached', async () => {
  fakeToday('2027-06-22');
  const repo = memoryRepository();
  await repo.deleteMetric(metricId('coffee'), 'Coffee');
  fakeToday('2027-06-30');
  const course = yearGoal('average', { name: 'The course', target: 8, direction: 'up', last_day: '2027-06-30' });
  const { goal } = await repo.createYearGoal(yearGoalDraftOf({ ...course, tag: null }));
  await repo.addGoalEntry(goal.id, { day: '2027-06-01', amount: 9 });
  setRepository(repo);
  render(<App repo={repo} />);
  expect(await screen.findByText('Not logged yet')).toBeTruthy();
  expect([DEFS!.deleted.length, events.length]).toEqual([1, 0]);
  expect(yearGoals().map((g) => goalReading(g).group)).toEqual(['active']);

  const order: string[] = [];
  const [erase, settle] = [repo.eraseDue.bind(repo), repo.settleYearGoals.bind(repo)];
  vi.spyOn(repo, 'eraseDue').mockImplementation((now) => (order.push('erase'), erase(now)));
  vi.spyOn(repo, 'settleYearGoals').mockImplementation(() => (order.push('settle'), settle()));
  const back = () =>
    act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  await back(); // the same day: nothing to do
  expect(order).toEqual([]);
  fakeToday('2027-07-01', 9);
  await back();
  expect(order).toEqual(['erase', 'settle']);
  expect(events.map((e) => [e.day, e.title, e.goal])).toEqual([['2027-06-30', 'The course', goal.id]]);
  expect(DEFS!.deleted).toEqual([]);
  expect(yearGoals().map((g) => goalReading(g).group)).toEqual(['reached']);
});
