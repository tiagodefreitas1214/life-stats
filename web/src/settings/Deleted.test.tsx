// @vitest-environment jsdom
// Settings → Deleted (step 5.9b): each deleted metric with the day it is erased for good and Restore; a deleted
// category with its metrics under it, each with its own Restore (back in "Other"), and the category's Restore, which
// brings back exactly those. Each said in a message with Undo. A year goal too, on a card of the goals.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, deletedYearGoals, repository, setDefinitions, setYearGoals, yearGoals } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { yearGoal } from '../testing/yearGoals';
import { Deleted } from './Deleted';
import { deletedText } from './held';

let repo: MemoryRepository;

beforeEach(async () => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  await repo.saveValues('2026-12-06', { [metricId('coffee')]: { value: 2 }, [metricId('happy')]: { value: 5 } });
  await repo.deleteMetric(metricId('coffee'), 'Coffee');
  setDefinitions(await repo.getDefinitions());
});

afterEach(() => act(() => closeNotice()));

const row = (key: string) => within(document.getElementById('set-metric-' + metricId(key))!);
const notice = () => document.querySelector('.noticebar .grow')!.textContent;
const draw = () =>
  render(
    <>
      <Deleted />
      <NoticeBar />
    </>,
  );

test('a deleted metric says when it is erased for good; Restore brings it back, and Undo deletes it again', async () => {
  draw();
  expect(row('coffee').getByText(/^Erased for good on \d+ December$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Erase/ })).toBeNull();
  await act(async () => fireEvent.click(row('coffee').getByRole('button', { name: 'Restore Coffee' })));
  expect(notice()).toBe('Coffee is back, with every value.');
  expect(DEFS!.deleted).toEqual([]);
  expect(document.getElementById('setting-deleted')).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: Coffee as it was' })));
  expect(DEFS!.deleted.map((d) => d.def.metric.id)).toEqual([metricId('coffee')]);
});

test('a deleted category lists its metrics; one restored alone comes back in "Other", the category brings back the rest', async () => {
  await repo.deleteCategory(categoryId('mood'), 'Mood');
  setDefinitions(await repo.getDefinitions());
  draw();
  const mood = within(document.getElementById('set-delcat-' + categoryId('mood'))!);
  expect(mood.getByText('Mood')).toBeTruthy();
  expect(mood.getByText('4')).toBeTruthy();
  expect(mood.getByText(/^Erased for good on/)).toBeTruthy();
  expect(screen.getByText('A metric restored on its own comes back in “Other”; the rest still goes.')).toBeTruthy();
  // Coffee, deleted on its own before, is listed apart.
  const names = [...document.querySelectorAll('#setting-deleted li b')].map((b) => b.textContent);
  expect(names).toEqual(['Happiness', 'Energy', 'Anger', 'Reading', 'Coffee']);

  await act(async () => fireEvent.click(row('happy').getByRole('button', { name: 'Restore Happiness' })));
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('happy'))?.metric.category_id).toBeNull();
  expect(mood.getByText('3')).toBeTruthy();

  await act(async () => fireEvent.click(mood.getByRole('button', { name: 'Restore the category Mood' })));
  expect(notice()).toBe('The category Mood is back, with its 3 metrics.');
  expect(DEFS!.categories.map((c) => c.id)).toContain(categoryId('mood'));
  expect(DEFS!.deleted.map((d) => d.def.metric.id)).toEqual([metricId('coffee')]);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('energy'))?.metric.category_id).toBe(categoryId('mood'));
});

test('a deleted year goal is on a card of the goals; Restore brings it back, and Undo deletes it again', async () => {
  const run = yearGoal('sum', { name: 'Run', target: 300, first_day: '2026-01-01', last_day: '2026-12-31' }, [
    ['2026-05-01', 340],
  ]);
  seedStore({ yearGoals: [run] });
  await repository().deleteYearGoal(run.goal.id);
  setYearGoals(await repository().getYearGoals());
  expect(deletedText()).toMatch(/^1 goal, erased on \d+ December$/);
  draw();
  const goals = within(screen.getByRole('region', { name: 'Year goals' }));
  expect(goals.getByText(/^Erased for good on \d+ December$/)).toBeTruthy();
  await act(async () => fireEvent.click(goals.getByRole('button', { name: 'Restore Run' })));
  expect(notice()).toBe('Run is back, with all it had.');
  expect(yearGoals().map((g) => g.goal.name)).toEqual(['Run']);
  expect(screen.getByText(/^Nothing is deleted/)).toBeTruthy();
  expect(deletedText()).toBe('None');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: Run as it was' })));
  expect(deletedYearGoals().map((d) => d.goal.goal.name)).toEqual(['Run']);
  await act(async () => void (await new Promise((resolve) => requestAnimationFrame(resolve))));
  expect(document.activeElement!.getAttribute('aria-label')).toBe('Restore Run');
});
