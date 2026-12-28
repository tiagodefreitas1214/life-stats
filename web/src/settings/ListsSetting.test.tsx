// @vitest-environment jsdom
// Settings, "Lists" (step 5.9c): a list made in its sheet, its metrics ticked and put in order, the chosen ones first; one
// with a name taken is refused at its field; an edit changes only the list; a list moves; deleting one is done at once,
// with Undo, and never touches a metric.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import { setDefinitions } from '../data';
import { EditorHost } from '../editor/EditorHost';
import { closeEditor } from '../editor/open';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { nextFrame, offered, pick } from '../testing/menus';
import { answering } from '../testing/questions';
import { ListsSetting } from './ListsSetting';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  closeNotice();
  return () => act(() => closeEditor());
});

const draw = () =>
  render(
    <>
      <ListsSetting />
      <EditorHost />
      <NoticeBar />
    </>,
  );
const NONE = /^No lists yet\./;
const stored = async () => (await repo.getDefinitions()).lists.map((l) => [l.list.name, l.metrics]);
const sheet = () => within(screen.getByRole('dialog'));
const nameBox = () => sheet().getByRole<HTMLInputElement>('textbox', { name: 'Name' });
const type = (name: string) => fireEvent.change(nameBox(), { target: { value: name } });
const tick = (name: string) => {
  const box = sheet().getByRole('checkbox', { name });
  box.focus();
  fireEvent.click(box);
};
const save = () => act(async () => fireEvent.click(sheet().getByRole('button', { name: 'Save' })));
/** Every metric in the sheet, in its order; the chosen ones, which come first, with a check. */
const lines = () =>
  [...document.querySelectorAll('.listed li')].map(
    (li) => (li.querySelector('input')!.checked ? '✓ ' : '') + li.querySelector('[data-user-text]')!.textContent,
  );
const place = (name: string) => sheet().getByRole('slider', { name: `Place of ${name} in the list` });

test('a list is made in a sheet: its name, the metrics ticked, their order; then the focus is on it', async () => {
  draw();
  expect(screen.getByText(NONE)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'New list' }));
  expect(screen.getByRole('dialog', { name: 'New list' })).toBeTruthy();
  expect(document.activeElement).toBe(nameBox());
  expect(lines()).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time', 'Happiness', 'Energy', 'Anger', 'Reading']);
  type('Morning');
  tick('Happiness');
  expect(screen.queryByRole('slider')).toBeNull(); // one alone has no order
  tick('Sleep');
  tick('Gym');
  expect(lines().slice(0, 4)).toEqual(['✓ Happiness', '✓ Sleep', '✓ Gym', 'Coffee']);
  expect(document.activeElement).toBe(sheet().getByRole('checkbox', { name: 'Gym' }));
  // Taken out again: back among the others, in their order, and it keeps the focus.
  tick('Sleep');
  expect(lines().slice(0, 4)).toEqual(['✓ Happiness', '✓ Gym', 'Sleep', 'Coffee']);
  expect(document.activeElement).toBe(sheet().getByRole('checkbox', { name: 'Sleep' }));
  await save();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await stored()).toEqual([['Morning', [metricId('happy'), metricId('gym')]]]);
  expect(document.getElementById('setting-lists')!.textContent).toBe('MorningHappiness and Gym');
  await nextFrame();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for the list Morning' }));
});

test('the arrow keys on a handle move a metric, keep the focus on it and say its new place', async () => {
  const [sleep, gym, coffee] = ['sleep', 'gym', 'coffee'].map(metricId) as [string, string, string];
  await repo.createList({ name: 'Morning', metrics: [sleep, gym, coffee] });
  setDefinitions(await repo.getDefinitions());
  draw();
  await pick('Options for the list Morning', 'Edit');
  expect(screen.getByRole('dialog', { name: 'Edit list' })).toBeTruthy();
  const at = (name: string) => place(name).getAttribute('aria-valuetext');
  const press = (name: string, key: string) => {
    place(name).focus();
    fireEvent.keyDown(place(name), { key });
  };
  expect(at('Coffee')).toBe('3 of 3');
  press('Coffee', 'ArrowUp');
  expect(lines().slice(0, 3)).toEqual(['✓ Sleep', '✓ Coffee', '✓ Gym']);
  expect(at('Coffee')).toBe('2 of 3');
  expect(document.activeElement).toBe(place('Coffee'));
  press('Coffee', 'Home');
  press('Coffee', 'ArrowUp'); // it can't go further
  press('Sleep', 'End');
  expect(lines().slice(0, 3)).toEqual(['✓ Coffee', '✓ Gym', '✓ Sleep']);
  expect(document.activeElement).toBe(place('Sleep'));
  await save();
  expect(await stored()).toEqual([['Morning', [coffee, gym, sleep]]]);
});

test('a name another list has is refused at its field; closed with something typed, it asks first', async () => {
  await repo.createList({ name: 'Morning', metrics: [] });
  setDefinitions(await repo.getDefinitions());
  draw();
  expect(document.getElementById('setting-lists')!.textContent).toBe('MorningNo metrics yet');
  await pick('Options for the list Morning', 'Edit');
  await act(async () => fireEvent.click(sheet().getByRole('button', { name: 'Close' })));
  expect(screen.queryByRole('dialog')).toBeNull(); // nothing changed, nothing asked

  await repo.createList({ name: 'Evening', metrics: [] });
  await act(async () => setDefinitions(await repo.getDefinitions()));
  await pick('Options for the list Evening', 'Edit');
  type(' morning');
  await save();
  expect(sheet().getByText('Another list is already called “Morning”.')).toBeTruthy();
  expect(await stored()).toEqual([
    ['Morning', []],
    ['Evening', []],
  ]);
  const answer = answering();
  answer.mockReturnValueOnce(false);
  await act(async () => fireEvent.click(sheet().getByRole('button', { name: 'Close' })));
  expect(nameBox().value).toBe(' morning');
  await act(async () => fireEvent.click(sheet().getByRole('button', { name: 'Close' })));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(answer).toHaveBeenCalledTimes(2);
});

test('an edit changes only the list; an archived metric is offered, marked; the lists move', async () => {
  await repo.setArchived(metricId('read'), true);
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep'), metricId('gym')] });
  await repo.createList({ name: 'Evening', metrics: [] });
  setDefinitions(await repo.getDefinitions());
  const { metrics } = await repo.getDefinitions();
  draw();
  await pick('Options for the list Morning', 'Edit');
  expect(lines().slice(0, 3)).toEqual(['✓ Sleep', '✓ Gym', 'Coffee']);
  type('Mornings');
  tick('Reading Archived');
  await save();
  expect(await stored()).toEqual([
    ['Mornings', [metricId('sleep'), metricId('gym'), metricId('read')]],
    ['Evening', []],
  ]);
  expect((await repo.getDefinitions()).metrics).toEqual(metrics);
  expect(offered('Options for the list Mornings')).toEqual(['Edit', 'Move down', 'Delete']);
  await pick('Options for the list Evening', 'Move up');
  expect((await stored()).map(([name]) => name)).toEqual(['Evening', 'Mornings']);
  expect(document.querySelector('.vh[aria-live]')!.textContent).toBe('Evening: 1 of 2');
  await nextFrame();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for the list Evening' }));
});

test('a deleted metric keeps its place in a list that is edited meanwhile', async () => {
  const ids = ['sleep', 'gym', 'coffee'].map(metricId);
  await repo.createList({ name: 'Morning', metrics: ids });
  await repo.deleteMetric(metricId('gym'), 'Gym');
  setDefinitions(await repo.getDefinitions());
  draw();
  await pick('Options for the list Morning', 'Edit');
  expect(lines().slice(0, 3)).toEqual(['✓ Sleep', '✓ Coffee', 'Screen time']);
  type('Mornings');
  await save();
  await repo.restoreMetric(metricId('gym'));
  expect(await stored()).toEqual([['Mornings', ids]]);
});

test('a list deleted at once, its metrics untouched; Undo brings it back with them', async () => {
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  setDefinitions(await repo.getDefinitions());
  draw();
  await pick('Options for the list Morning', 'Delete');
  expect(await stored()).toEqual([]);
  expect(screen.getByText(NONE)).toBeTruthy();
  expect(document.querySelector('.noticebar')!.textContent).toContain(
    'Deleted the list Morning. Its metrics stay as they are.',
  );
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: the list Morning as it was' })));
  expect(await stored()).toEqual([['Morning', [metricId('sleep')]]]);
  expect(document.querySelector('.noticebar')!.textContent).toContain('The list Morning is back.');
});
