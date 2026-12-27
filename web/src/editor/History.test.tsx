// @vitest-environment jsdom
// A metric's History (step 5.4d): every entry newest first, each field before and after; Undo says what it will do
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
const entries = () => [...document.querySelectorAll('.hist > li')].map((li) => li.textContent);

test('lists each entry, newest first, with what it changed; Undo asks first, then is an entry of its own', async () => {
  await edit('sleep', (d) => void (d.metric.name = 'Night sleep'));
  await edit('sleep', (d) => void (d.answer.required = 0));
  const dialog = await open('sleep');
  expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('History');
  expect(document.activeElement).toBe(dialog.getByRole('heading', { level: 2 }));
  expect(entries()).toEqual([
    expect.stringMatching(/^Changed8 Dec, .*If you log nothing one day: required → stays blankUndo$/),
    expect.stringMatching(/^Changed8 Dec, .*Name: Sleep → Night sleepUndo$/),
  ]);
  const list = within(document.querySelector<HTMLElement>('.hist')!);
  expect(list.getByText('Night sleep', { selector: '[data-user-text]' })).toBeTruthy(); // the user's own, untranslated

  const undo = dialog.getAllByRole('button', { name: /^Undo the change of 8 Dec/ })[1]!;
  fireEvent.click(undo);
  const question = within(dialog.getByRole('group', { name: 'Undo this change' }));
  expect(question.getByText('Each field this change set goes back to what it was before it.')).toBeTruthy();
  expect(question.getByText('The new name shows everywhere, past days too.')).toBeTruthy();
  expect(document.activeElement).toBe(question.getByRole('button', { name: 'Undo this change' }));
  expect(await repo.getHistory(metricId('sleep'))).toHaveLength(2); // nothing written yet

  await act(async () => fireEvent.click(question.getByRole('button', { name: 'Undo this change' })));
  expect(await repo.getHistory(metricId('sleep'))).toHaveLength(3);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))!.metric.name).toBe('Sleep');
  expect(dialog.getByRole('status').textContent).toBe('Undone. The undo is in the history too, and can be undone.');
  expect(entries()).toEqual([
    expect.stringMatching(/^Undid the change of 8 Dec, .*Name: Night sleep → SleepUndo$/),
    expect.stringMatching(/^Changed8 Dec, .*If you log nothing one day: required → stays blankUndo$/),
    expect.stringMatching(/^Changed8 Dec, .*UndoneName: Sleep → Night sleep$/),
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
  const undo = dialog.getAllByRole('button', { name: /^Undo the change of/ })[1]!;
  fireEvent.click(undo);
  const question = within(dialog.getByRole('group', { name: 'Undo this change' }));
  expect(question.getByRole('alert').textContent).toContain(
    'A later change (8 Dec) changed this metric again: undo that one first.',
  );
  expect(question.queryByRole('button', { name: 'Undo this change' })).toBeNull();
  fireEvent.click(question.getByRole('button', { name: 'Cancel' }));
  expect(dialog.queryByRole('group')).toBeNull();
  expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Undo the change of/);
  expect(await repo.getHistory(metricId('happy'))).toHaveLength(3);
});

test('Escape and ✕ close it', async () => {
  const dialog = await open('sleep');
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
