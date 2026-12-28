// @vitest-environment jsdom
// A metric's History: every entry newest first, each field before and after; Undo says on the same sheet what it will do
// before writing, and the undo is a new entry; one that doesn't fit says why, and writes nothing.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, putMetric } from '../data';
import { draftOf } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { MemoryRepository } from '../repository/memory';
import type { EditChoices, MetricDraft } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { EditorHost } from './EditorHost';
import { closeEditor, openHistory } from './open';

const TODAY = '2026-12-08';
let repo: MemoryRepository;

beforeEach(() => {
  fakeToday(TODAY);
  repo = memoryRepository();
  seedStore({ repository: repo });
});

afterEach(() => act(() => closeEditor()));

async function edit(key: string, change: (d: MetricDraft) => void, choices: Partial<EditChoices> = {}) {
  const def = (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId(key))!;
  const draft = structuredClone(draftOf(def));
  change(draft);
  putMetric(await repo.editMetric(def.metric.id, draft, { from: TODAY, ...choices })); // as the editor does
}

async function open(key: string) {
  render(<EditorHost />);
  await act(() => openHistory(metricId(key)));
  return within(screen.getByRole('dialog'));
}
const title = () => screen.getByRole('heading', { level: 2 });
const entries = () => [...document.querySelectorAll('.hist > li')].map((li) => li.textContent);

test('lists each entry, newest first, with what it changed; Undo asks first, then is an entry of its own', async () => {
  await edit('sleep', (d) => void (d.metric.name = 'Night sleep'));
  await edit('sleep', (d) => void (d.answer.required = 0));
  const dialog = await open('sleep');
  expect(title().textContent).toBe('History');
  expect(document.activeElement).toBe(title());
  expect(entries()).toEqual([
    expect.stringMatching(/^If you log nothing one day8 Dec 2026, .*it was required → and became stays blankUndo$/),
    expect.stringMatching(/^Name8 Dec 2026, .*it was Sleep → and became Night sleepUndo$/),
  ]);
  const list = within(document.querySelector<HTMLElement>('.hist')!);
  expect(list.getByText('Night sleep', { selector: '[data-user-text]' })).toBeTruthy(); // the user's own, untranslated
  expect(dialog.getByText('No change touches the days you logged.')).toBeTruthy();

  fireEvent.click(dialog.getAllByRole('button', { name: /^Undo the change of 8 Dec/ })[1]!);
  expect(title().textContent).toBe('Undo this change?');
  expect(document.activeElement).toBe(title());
  expect(document.querySelector('.hist-asked')!.textContent).toMatch(/^Name8 Dec 2026, /);
  expect(dialog.getByText('Each field this change set goes back to what it was before it.')).toBeTruthy();
  expect(dialog.getByText('The new name shows everywhere, past days too.')).toBeTruthy();
  expect(await repo.getHistory(metricId('sleep'))).toHaveLength(2); // nothing written yet

  await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Undo' })));
  expect(await repo.getHistory(metricId('sleep'))).toHaveLength(3);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))!.metric.name).toBe('Sleep');
  expect(document.activeElement).toBe(title());
  expect(dialog.getByRole('status').textContent).toBe('Undone. The undo is in the history too, and can be undone.');
  expect(entries()).toEqual([
    expect.stringMatching(/^Undid the change of 8 Dec, .*Name: it was Night sleep → and became SleepUndo$/),
    expect.stringMatching(/^If you log nothing one day8 Dec 2026, .*Undo$/),
    expect.stringMatching(/^Name8 Dec 2026, .*it was Sleep → and became Night sleepUndone$/),
  ]);
});

test('an undo that would not fit says why and which change to undo first, and offers no way to write it', async () => {
  await edit('happy', (d) => {
    d.goal = { ...ENDING, target_level: null, ideal_level: null, measure: 'day', direction: 'at_least', target: 6 };
  });
  await edit('happy', (d) => {
    d.answer.max = 20;
    d.goal = { ...d.goal!, target: 12 };
  });
  await edit('happy', (d) => void (d.goal = { ...d.goal!, target: 18 }));
  const dialog = await open('happy');
  // Left by its button, by the arrow before its title, and by Escape: the list again, and the focus on that same Undo.
  const leave = [
    () => fireEvent.click(dialog.getByRole('button', { name: 'Cancel' })),
    () => fireEvent.click(dialog.getByRole('button', { name: 'Back' })),
    () => fireEvent.keyDown(title(), { key: 'Escape' }),
  ];
  for (const way of leave) {
    fireEvent.click(dialog.getAllByRole('button', { name: /^Undo the change of/ })[1]!);
    expect(dialog.getByRole('alert').textContent).toContain(
      'A later change (8 Dec) changed this metric again: undo that one first.',
    );
    expect(dialog.queryByRole('button', { name: 'Undo' })).toBeNull();
    way();
    expect(title().textContent).toBe('History');
    expect(document.activeElement).toBe(dialog.getAllByRole('button', { name: /^Undo the change of/ })[1]);
  }
  expect(await repo.getHistory(metricId('happy'))).toHaveLength(3);
});

test('an undo that can’t be saved says why, on the same page, and nothing changes', async () => {
  await edit('sleep', (d) => void (d.metric.name = 'Night sleep'));
  const dialog = await open('sleep');
  repo.undoChange = () => Promise.reject(new Error('The disk is full.'));
  fireEvent.click(dialog.getByRole('button', { name: /^Undo the change of/ }));
  await act(async () => fireEvent.click(dialog.getByRole('button', { name: 'Undo' })));
  expect(dialog.getByRole('alert').textContent).toBe('Not saved: The disk is full.');
  expect(title().textContent).toBe('Undo this change?');
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))!.metric.name).toBe('Night sleep');
});

test('Escape and ✕ close it', async () => {
  const dialog = await open('sleep');
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  await act(() => openHistory(metricId('sleep')));
  fireEvent.keyDown(title(), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
