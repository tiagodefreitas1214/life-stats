// @vitest-environment jsdom
// The two questions before a delete (step 5.9b): the first says what goes, in numbers, with the export and "Archive
// instead"; the second asks for the name typed as shown. Neither alone deletes anything. With nothing logged, the
// delete is done at once, with Undo. The chains a delete hides are named.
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

test('the first question says what goes; Cancel, Back and Escape delete nothing', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(screen.getByRole('dialog', { name: 'Delete Sleep?' })).toBeTruthy();
  expect(dialog().getByText('This goes, and is erased for good on 15 Dec:')).toBeTruthy();
  expect(document.querySelector('.del-list li')!.textContent).toBe('Sleep: 2 values on 2 days');
  expect(dialog().getByText('Until 15 Dec you can restore it in Settings → Metrics → Deleted.')).toBeTruthy();
  expect(dialog().getByRole('button', { name: 'Export everything first' })).toBeTruthy();
  const archive = dialog().getByRole('button', { name: 'Archive instead' });
  expect(archive.className).toContain('primary');

  // The first question alone deletes nothing: Cancel closes it.
  await press('Cancel');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(false);

  // The second alone neither: Delete waits for the name typed as shown; Back goes back.
  await act(() => askDelete({ metric: metricId('sleep') }));
  await press('Continue to delete…');
  expect(screen.getByRole('dialog', { name: 'Delete Sleep for good?' })).toBeTruthy();
  const name = dialog().getByRole('textbox', { name: 'Type the metric’s name to delete it.' });
  expect(document.activeElement).toBe(name);
  const del = dialog().getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
  expect(del.disabled).toBe(true);
  fireEvent.change(name, { target: { value: 'sleep' } });
  expect(del.disabled).toBe(true);
  fireEvent.submit(name);
  expect(isDeleted('sleep')).toBe(false);
  await press('Back');
  expect(screen.getByRole('dialog', { name: 'Delete Sleep?' })).toBeTruthy();
  fireEvent(screen.getByRole('dialog'), new Event('cancel')); // Escape
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(false);
  expect((await repo.getDefinitions()).deleted).toEqual([]);
});

test('both questions answered, it is deleted, and the message gives the erase day, with Undo', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  await press('Continue to delete…');
  fireEvent.change(dialog().getByRole('textbox'), { target: { value: ' Sleep ' } });
  await press('Delete');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(isDeleted('sleep')).toBe(true);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'Deleted Sleep: erased for good on 15 Dec, unless you restore it in Settings → Metrics.',
  );
  const undo = screen.getByRole('button', { name: 'Undo: Sleep as it was' });
  expect(document.activeElement).toBe(undo);
  await act(async () => fireEvent.click(undo));
  expect(isDeleted('sleep')).toBe(false);
});

test('Archive instead archives, and deletes nothing; it is not offered for what is archived already', async () => {
  await act(() => askDelete({ metric: metricId('sleep') }));
  await press('Archive instead');
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))?.metric.state).toBe('archived');
  expect(isDeleted('sleep')).toBe(false);
  await act(() => askDelete({ metric: metricId('sleep') }));
  expect(dialog().queryByRole('button', { name: 'Archive instead' })).toBeNull();
});

test('a category: its metrics named, what goes with them, and its own name typed', async () => {
  await act(() => askDelete({ category: categoryId('mood') }));
  expect(screen.getByRole('dialog', { name: 'Delete Mood?' })).toBeTruthy();
  expect(document.querySelector('.del-list li')!.textContent).toBe(
    'Mood: 4 metrics, 2 values on 2 daysHappiness, Energy, Anger, Reading',
  );
  expect(dialog().getByText('Happiness, Energy, Anger, Reading')).toBeTruthy();
  expect(dialog().getByText('To keep a metric, move it to another category first.')).toBeTruthy();
  await press('Continue to delete…');
  const name = dialog().getByRole('textbox', { name: 'Type the category’s name to delete it and its 4 metrics.' });
  fireEvent.change(name, { target: { value: 'Mood' } });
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

test('the first question names the chains it hides (step 5.12), each name the user’s own', async () => {
  await repo.editMetric(
    metricId('gym'),
    { ...draftOf(DEFS!.metrics.find((d) => d.metric.id === metricId('gym'))!), after: metricId('sleep') },
    { from: '2026-12-08' },
  );
  setDefinitions(await repo.getDefinitions());
  await act(() => askDelete({ metric: metricId('sleep') }));
  const item = [...document.querySelectorAll('.del-list li')].find((li) => li.textContent!.startsWith('1 chain'))!;
  expect(item.textContent).toBe('1 chain with another metric, hidden until it is restored:Gym after Sleep');
  expect([...item.querySelectorAll('[data-user-text]')].map((n) => n.textContent)).toEqual(['Gym', 'Sleep']);
});
