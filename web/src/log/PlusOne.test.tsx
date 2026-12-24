// @vitest-environment jsdom
// A metric counted with +1 on the Log, on the fake repository: quick taps all count, even with another metric saved in
// the middle; the box is the hand correction; Undo +1 takes back only the taps after it; taps still being written
// show beside the total, never in it, in a box that keeps its width; at the highest value, +1 is off.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { loggedDay } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { LogView } from './LogView';
import { flushSave, getDayState, loadDay, setDayUi } from './session';

let repo: MemoryRepository;
const plusOne = (rows: EditableRows) => Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 });

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository(undefined, [], plusOne);
  seedStore({ define: plusOne, repository: repo });
  setDayUi({ confirm: () => true, present: (apply) => apply() });
  loadDay('2026-12-08');
});

afterEach(async () => {
  await act(() => flushSave());
});

const save = () => act(() => flushSave());
const card = (name: string) => screen.getByText(name, { selector: '.name' }).closest('.metric') as HTMLElement;
const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const plus = () => screen.getByRole('button', { name: 'Add 1 to Coffee' });
const undo = () => screen.queryByRole('button', { name: 'Undo the last +1 of Coffee' });
/** The day's Coffee as stored: its taps and corrections summed. */
const stored = async () =>
  ((await repo.getLog({ from: '2026-12-08' }))[0]?.taps[metricId('coffee')] ?? []).reduce((s, t) => s + t.amount, 0);

test('20 quick taps make 20, with another metric saved in the middle, and +1 replaces − and +', async () => {
  render(<LogView />);
  expect(within(card('Coffee')).queryByRole('button', { name: 'Increase Coffee' })).toBeNull();
  expect(plus().textContent).toBe('+1');
  expect(undo()).toBeNull(); // nothing to take back yet
  await act(async () => {
    for (let i = 0; i < 10; i++) fireEvent.click(plus());
    fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
    void flushSave();
    for (let i = 0; i < 10; i++) fireEvent.click(plus());
  });
  await save();
  expect(box('Coffee').value).toBe('20');
  expect(await stored()).toBe(20);
  expect(loggedDay('2026-12-08')?.values[metricId('gym')]?.value).toBe(1);
  expect(getDayState().draft).toEqual({}); // a +1 metric never enters the draft
  // At the highest value (20), +1 is off but keeps the focus; a press does nothing.
  expect(plus().getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(plus());
  expect(getDayState().writes).toEqual([]);
});

test('3 taps, a correction to 5, one tap: 6; Undo +1 gives 5 and goes, and the focus goes to +1', async () => {
  render(<LogView />);
  for (let i = 0; i < 3; i++) fireEvent.click(plus());
  await save();
  expect(box('Coffee').value).toBe('3');
  expect(undo()).not.toBeNull();
  fireEvent.focus(box('Coffee'));
  fireEvent.change(box('Coffee'), { target: { value: '5' } });
  fireEvent.blur(box('Coffee'));
  expect(undo()).toBeNull(); // the taps before a correction are part of the total it says
  await save();
  expect(box('Coffee').value).toBe('5');
  fireEvent.click(plus());
  await save();
  expect(box('Coffee').value).toBe('6');
  undo()!.focus();
  fireEvent.click(undo()!);
  await save();
  expect(box('Coffee').value).toBe('5');
  expect(undo()).toBeNull();
  expect(document.activeElement).toBe(plus());
  expect(await stored()).toBe(5);
});

test('taps still being written show beside the total, never in it', async () => {
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  const real = repo.tap.bind(repo);
  repo.tap = async (day, metric) => {
    await gate;
    return real(day, metric);
  };
  render(<LogView />);
  fireEvent.click(plus());
  fireEvent.click(plus());
  expect(box('Coffee').value).toBe(''); // nothing stored yet: the default 0 is only the placeholder
  expect(within(card('Coffee')).getByText('+2…')).toBeTruthy();
  // Its box is as wide as 99 taps' count, drawn unseen in its place, so "+1" beside it doesn't move as it grows.
  const pending = card('Coffee').querySelector('.pending') as HTMLElement;
  expect([pending.classList.contains('steady'), pending.dataset.widest]).toEqual([true, '+99…']);
  expect(screen.getByRole('status').textContent).toBe('Saving…');
  await act(async () => {
    open();
    await flushSave();
  });
  expect(box('Coffee').value).toBe('2');
  // No count still being written (the menu's "Pause…" ends with an ellipsis too: only the count's is looked for).
  expect(within(card('Coffee')).queryByText(/^[+−-]\d+…$/)).toBeNull();
});
