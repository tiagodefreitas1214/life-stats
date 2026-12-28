// @vitest-environment jsdom
// The question before a delete (ADR 0025): what goes, in numbers, the day it is erased, "Archive instead", the export, and
// the name typed as shown, without which nothing is deleted. With nothing logged, the delete is done at once, with
// Undo. The chains a delete hides are named.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, setDefinitions } from '../data';
import { draftOf } from '../repository/edit';
import type { MemoryRepository } from '../repository/memory';
import type { DeleteSummary } from '../repository/types';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { EditorHost } from './EditorHost';
import { whatGoes } from './DeleteDialog';
import { askDelete } from './lifecycle';
import { closeEditor } from './open';

let repo: MemoryRepository;

beforeEach(async () => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  await repo.saveValues('2026-12-06', { [metricId('sleep')]: { value: 7 }, [metricId('happy')]: { value: 5 } });
  await repo.saveValues('2026-12-07', { [metricId('sleep')]: { value: 8 }, [metricId('happy')]: { value: 6 } });
  setDefinitions(await repo.getDefinitions());
  render(
    <>
      <EditorHost />
      <NoticeBar />
    </>,
  );
});

afterEach(() => {
  act(() => closeEditor());
  act(() => closeNotice());
});

const dialog = () => within(screen.getByRole('dialog'));
const press = (name: string) => act(async () => fireEvent.click(dialog().getByRole('button', { name })));
const isDeleted = (key: string) => DEFS!.deleted.some((d) => d.def.metric.id === metricId(key));
const del = () => dialog().getByRole<HTMLButtonElement>('button', { name: 'Delete' });
const box = () => dialog().getByRole('textbox');
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
/** What Enter in the box does. */
const enter = () => act(async () => fireEvent.submit(box()));
const goes = () => [...document.querySelectorAll('.deleting li')].map((li) => li.textContent);

test('it says what goes, until when it can be restored and where; Escape and ✕ delete nothing', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(screen.getByRole('dialog', { name: 'Delete Sleep?' })).toBeTruthy();
  expect(document.activeElement!.textContent).toBe('Delete Sleep?');
  expect(dialog().getByText('You can restore it until 15 December')).toBeTruthy();
  expect(goes()).toEqual([
    '2 values on 2 days',
    'Its goals and its History',
    'On 15 December it is erased for good. Until then it is in Settings → Deleted.',
  ]);
  expect(dialog().getByRole('button', { name: 'Export first' })).toBeTruthy();
  expect(del().disabled).toBe(true);
  type('Sleep');
  expect(del().disabled).toBe(false);
  fireEvent.keyDown(box(), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();

  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(del().disabled).toBe(true); // what was typed before is gone
  await press('Close');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(false);
  expect((await repo.getDefinitions()).deleted).toEqual([]);
});

test('neither the button nor Enter deletes until the name is there as shown', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(dialog().getByRole('textbox', { name: 'Type “Sleep” to delete it' })).toBe(box());
  for (const text of ['', ' ', 'sleep', 'SLEEP', 'Slee', 'S leep', 'Sleep.', 'Sueño']) {
    type(text);
    expect(del().disabled, text).toBe(true);
    await enter();
    expect(screen.queryByRole('dialog'), text).toBeTruthy();
  }
  expect(isDeleted('sleep')).toBe(false);
  type('Sleep');
  await enter();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(true);
});

test('a name with two spaces in a row or a loose accent is typed as it is seen', async () => {
  const draft = draftOf(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))!);
  await repo.editMetric(
    metricId('sleep'),
    { ...draft, metric: { ...draft.metric, name: 'Cafe\u0301  frío' } },
    { from: '2026-12-08' },
  );
  setDefinitions(await repo.getDefinitions());
  await act(() => askDelete({ metric: metricId('sleep') }));
  type('Cafe frío');
  expect(del().disabled).toBe(true);
  type('Café frío');
  await press('Delete');
  expect(isDeleted('sleep')).toBe(true);
});

test('its name typed, it is deleted, and the message gives the erase day, with Undo', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  type(' Sleep ');
  await press('Delete');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(true);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'Deleted Sleep: erased for good on 15 Dec, unless you restore it in Settings → Deleted.',
  );
  const undo = screen.getByRole('button', { name: 'Undo: Sleep as it was' });
  expect(document.activeElement).toBe(undo);
  await act(async () => fireEvent.click(undo));
  expect(isDeleted('sleep')).toBe(false);
});

test('Archive instead archives, and deletes nothing; it is not offered for what is archived already', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  await press('Archive');
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))?.metric.state).toBe('archived');
  expect(isDeleted('sleep')).toBe(false);
  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(dialog().queryByRole('button', { name: 'Archive' })).toBeNull();
  expect(dialog().queryByText('Archive instead?')).toBeNull();
});

test('a category: its metrics named, what goes with them, and its own name typed, not one of theirs', async () => {
  await act(() => askDelete({ category: categoryId('mood') }));
  expect(screen.getByRole('dialog', { name: 'Delete the category Mood?' })).toBeTruthy();
  expect(goes()[0]).toBe('4 metrics, 2 values on 2 daysHappiness, Energy, Anger, Reading');
  expect(dialog().getByText('Happiness, Energy, Anger, Reading').closest('[data-user-text]')).toBeTruthy();
  expect(dialog().getByText('To keep a metric, move it to another category first.')).toBeTruthy();
  expect(dialog().getByRole('textbox', { name: 'Type “Mood” to delete it with its 4 metrics' })).toBeTruthy();
  type('Happiness');
  expect(del().disabled).toBe(true);
  type('Mood');
  await press('Delete');
  expect(DEFS!.categories.map((c) => c.id)).not.toContain(categoryId('mood'));
  expect(DEFS!.deletedCategories[0]?.metrics).toHaveLength(4);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'The category Mood and its 4 metrics will be erased for good on 15 Dec.',
  );
});

test('with nothing logged, no question: deleted at once, with Undo', async () => {
  await act(() => askDelete({ metric: metricId('gym') }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('gym')).toBe(true);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: Gym as it was' })));
  expect(isDeleted('gym')).toBe(false);
});

test('what goes, in words: each count only when there is some', () => {
  const s = (p: Partial<DeleteSummary>): DeleteSummary => ({
    metrics: 1,
    names: [],
    values: 0,
    taps: 0,
    days: 0,
    lists: 0,
    chains: 0,
    nothingLogged: false,
    ...p,
  });
  expect(whatGoes(s({ metrics: 5, values: 640, days: 134 }), true)).toBe('5 metrics, 640 values on 134 days');
  expect(whatGoes(s({ values: 2, taps: 5, days: 3 }), false)).toBe('2 values and 5 +1 taps on 3 days');
  expect(whatGoes(s({ taps: 1, days: 1 }), false)).toBe('1 +1 tap on 1 day');
});

test('it names the chains it hides (step 5.12), each name the user’s own', async () => {
  await repo.editMetric(
    metricId('gym'),
    { ...draftOf(DEFS!.metrics.find((d) => d.metric.id === metricId('gym'))!), after: metricId('sleep') },
    { from: '2026-12-08' },
  );
  setDefinitions(await repo.getDefinitions());
  await act(() => askDelete({ metric: metricId('sleep') }));
  const item = [...document.querySelectorAll('.deleting li')].find((li) => li.textContent!.startsWith('1 chain'))!;
  expect(item.textContent).toBe('1 chain with another metric, hidden until it is restored:Gym after Sleep');
  expect([...item.querySelectorAll('[data-user-text]')].map((n) => n.textContent)).toEqual(['Gym', 'Sleep']);
});
