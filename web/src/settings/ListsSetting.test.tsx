// @vitest-environment jsdom
// Settings → Metrics → Lists (step 5.9c): a list made in place, its metrics ticked and put in order, saved whole; one
// with a name taken is refused at its field; an edit changes only the list; a list moves; deleting one is done at once,
// with Undo, and never touches a metric. The focus stays where a keyboard user left it.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import { setDefinitions } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { ListsSetting } from './ListsSetting';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  closeNotice();
});

const stored = async () => (await repo.getDefinitions()).lists.map((l) => [l.list.name, l.metrics]);
const form = (name: string) => screen.getByRole('form', { name });
const order = (f: HTMLElement) => [...f.querySelectorAll('.listorder li .grow')].map((n) => n.textContent);
const tick = (f: HTMLElement, name: string) => fireEvent.click(within(f).getByRole('checkbox', { name }));
const later = () => act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));

test('a list made in place: its name, the metrics ticked, their order; saved whole, the focus on its Edit', async () => {
  render(<ListsSetting />);
  expect(screen.getByText('No lists yet.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '+ New list' }));
  const f = form('New list');
  expect(document.activeElement).toBe(within(f).getByRole('textbox', { name: 'Name' }));
  fireEvent.change(within(f).getByRole('textbox', { name: 'Name' }), { target: { value: 'Morning' } });
  tick(f, 'Sleep');
  tick(f, 'Happiness');
  tick(f, 'Gym');
  expect(order(f)).toEqual(['Sleep', 'Happiness', 'Gym']);
  const up = within(f).getByRole('button', { name: 'Move Gym up in the list' });
  up.focus();
  fireEvent.click(up);
  expect(order(f)).toEqual(['Sleep', 'Gym', 'Happiness']);
  await later();
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Move Gym up in the list');
  tick(f, 'Happiness'); // taken out again
  expect(order(f)).toEqual(['Sleep', 'Gym']);
  await act(async () => fireEvent.submit(f));
  expect(await stored()).toEqual([['Morning', [metricId('sleep'), metricId('gym')]]]);
  expect(document.getElementById('setting-lists')!.textContent).toContain('2 metrics: Sleep, Gym');
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit the list Morning' })),
  );
});

test('a name another list has is refused at the form, and nothing is written; Escape leaves it', async () => {
  await repo.createList({ name: 'Morning', metrics: [] });
  setDefinitions(await repo.getDefinitions());
  render(<ListsSetting />);
  fireEvent.click(screen.getByRole('button', { name: '+ New list' }));
  const f = form('New list');
  fireEvent.change(within(f).getByRole('textbox', { name: 'Name' }), { target: { value: ' morning' } });
  await act(async () => fireEvent.submit(f));
  expect(within(f).getByRole('alert').textContent).toBe('Another list is already called “Morning”.');
  expect(await stored()).toEqual([['Morning', []]]);
  fireEvent.keyDown(within(f).getByRole('textbox', { name: 'Name' }), { key: 'Escape' });
  expect(screen.queryByRole('form', { name: 'New list' })).toBeNull();
  await later();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '+ New list' }));
});

test('an edit changes only the list; the lists move; an archived metric is offered, marked', async () => {
  await repo.setArchived(metricId('read'), true);
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep'), metricId('gym')] });
  await repo.createList({ name: 'Evening', metrics: [] });
  setDefinitions(await repo.getDefinitions());
  const metrics = (await repo.getDefinitions()).metrics;
  render(<ListsSetting />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit the list Morning' }));
  const f = form('Edit the list Morning');
  expect(within(f).getByRole('checkbox', { name: 'Reading Archived' })).toBeTruthy();
  fireEvent.change(within(f).getByRole('textbox', { name: 'Name' }), { target: { value: 'Mornings' } });
  tick(f, 'Reading Archived');
  await act(async () => fireEvent.submit(f));
  expect(await stored()).toEqual([
    ['Mornings', [metricId('sleep'), metricId('gym'), metricId('read')]],
    ['Evening', []],
  ]);
  expect((await repo.getDefinitions()).metrics).toEqual(metrics);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move the list Evening up' })));
  expect((await stored()).map(([name]) => name)).toEqual(['Evening', 'Mornings']);
  await later();
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Move the list Evening down');
});

test('a list deleted at once, its metrics untouched; Undo brings it back with them', async () => {
  await repo.createList({ name: 'Morning', metrics: [metricId('sleep')] });
  setDefinitions(await repo.getDefinitions());
  render(
    <>
      <ListsSetting />
      <NoticeBar />
    </>,
  );
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete the list Morning' })));
  expect(await stored()).toEqual([]);
  expect(screen.getByText('No lists yet.')).toBeTruthy();
  expect(document.querySelector('.noticebar')!.textContent).toContain(
    'Deleted the list Morning. Its metrics stay as they are.',
  );
  const undo = screen.getByRole('button', { name: 'Undo: the list Morning as it was' });
  await act(async () => fireEvent.click(undo));
  expect(await stored()).toEqual([['Morning', [metricId('sleep')]]]);
  expect(document.querySelector('.noticebar')!.textContent).toContain('The list Morning is back.');
});
