// @vitest-environment jsdom
// A metric counted with +1 on the Log, on the fake repository: quick taps all count, even with another metric saved in
// the middle; the total, pressed, opens the row, and what Done keeps there takes back the newest taps when that is what
// is left, or else is the hand correction; taps still being written are said apart, never in the total, which keeps its
// width; at the highest value, +1 is off.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { loggedDay } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { box, finish, openRow, rowOf as card, says } from '../testing/rows';
import { LogView } from './LogView';
import { flushSave, getDayState, loadDay, setDayUi } from './session';

let repo: MemoryRepository;
const plusOne = (rows: EditableRows) => Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 });

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository(undefined, [], plusOne);
  seedStore({ define: plusOne, repository: repo });
  setDayUi({});
  loadDay('2026-12-08');
});

afterEach(async () => {
  await act(() => flushSave());
});

const save = () => act(() => flushSave());
const plus = () => screen.getByRole('button', { name: 'Add 1: Coffee' });
const minus = () => within(openRow('Coffee')).getByRole('button', { name: 'Decrease Coffee' });
/** Coffee's rows as stored, in order: each tap's amount and time, and what a correction added or took. */
const taps = () => (repo.rows().get('metric_increments') ?? []).filter((r) => r.deleted_at === null);
const rows = () => taps().map((r) => r.amount);

test('20 quick taps make 20, with another metric saved in the middle, and +1 replaces − and +', async () => {
  render(<LogView />);
  expect(within(card('Coffee')).queryByRole('button', { name: 'Increase Coffee' })).toBeNull();
  expect(plus().textContent).toBe('+1'); // one word, not an icon and a number
  expect(says('Coffee')).toBe('0'); // the default, in quiet text
  expect(card('Coffee').querySelector('.tap-total')!.classList.contains('is-default')).toBe(true);
  expect(within(card('Coffee').querySelector('.answer') as HTMLElement).getAllByRole('button').length).toBe(2); // the total and "+1"
  await act(async () => {
    for (let i = 0; i < 10; i++) fireEvent.click(plus());
    fireEvent.click(within(card('Gym')).getByRole('button', { name: 'Done' }));
    void flushSave();
    for (let i = 0; i < 10; i++) fireEvent.click(plus());
  });
  await save();
  expect(says('Coffee')).toBe('20');
  expect(card('Coffee').classList.contains('is-open')).toBe(false); // a tap opens nothing
  expect(rows()).toEqual(Array(20).fill(1));
  expect(loggedDay('2026-12-08')?.values[metricId('gym')]?.value).toBe(1);
  expect(getDayState().draft).toEqual({}); // a +1 metric never enters the draft
  // At the highest value (20), +1 is off but keeps the focus; a press does nothing.
  expect(plus().getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(plus());
  expect(getDayState().writes).toEqual([]);
});

test('one press too many is the total, −, Done: the newest tap goes, and the others stay', async () => {
  render(<LogView />);
  for (let i = 0; i < 3; i++) fireEvent.click(plus());
  await save();
  expect(says('Coffee')).toBe('3');
  const before = taps();
  fireEvent.click(minus());
  expect(box('Coffee').value).toBe('2');
  await save();
  expect(rows()).toEqual([1, 1, 1]); // only shown until Done
  finish('Coffee');
  expect(says('Coffee')).toBe('2');
  expect(document.activeElement).toBe(card('Coffee').querySelector('.tap-total'));
  await save();
  expect(taps()).toEqual(before.slice(0, 2)); // with their own times
  // Back to nothing: the default again, and no row of the day.
  fireEvent.click(minus());
  fireEvent.click(minus());
  finish('Coffee');
  await save();
  expect(says('Coffee')).toBe('0');
  expect(card('Coffee').querySelector('.tap-total')!.classList.contains('is-default')).toBe(true);
  expect(rows()).toEqual([]);
});

test('3 taps, 5 typed, one more tap: 6; taking 1 back is that tap, and any other total is a correction', async () => {
  render(<LogView />);
  for (let i = 0; i < 3; i++) fireEvent.click(plus());
  fireEvent.change(box('Coffee'), { target: { value: '5' } });
  finish('Coffee');
  fireEvent.click(plus());
  await save();
  expect(says('Coffee')).toBe('6');
  expect(rows()).toEqual([1, 1, 1, 2, 1]);
  fireEvent.click(minus());
  finish('Coffee');
  await save();
  expect(rows()).toEqual([1, 1, 1, 2]);
  // The taps before a correction are part of the total it says.
  fireEvent.click(minus());
  finish('Coffee');
  await save();
  expect(says('Coffee')).toBe('4');
  expect(rows()).toEqual([1, 1, 1, 2, -1]);
});

test('Clear is in the open total only once something is logged; it takes every tap back, and the focus to the total', async () => {
  render(<LogView />);
  const clear = () => within(openRow('Coffee')).queryByRole('button', { name: 'Clear: Coffee' });
  expect(clear()).toBeNull();
  fireEvent.click(within(card('Coffee')).getByRole('button', { name: 'Close: Coffee' }));
  fireEvent.click(plus());
  fireEvent.click(plus());
  await save();
  fireEvent.click(clear()!);
  expect(says('Coffee')).toBe('0');
  expect(document.activeElement).toBe(card('Coffee').querySelector('.tap-total'));
  await save();
  expect(rows()).toEqual([]);
});

test('taps still being written are said apart, never in the total, and nothing beside it moves', async () => {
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
  expect(says('Coffee')).toBe('0'); // nothing stored yet: still the default
  expect(plus().title).toBe('Taps still being saved');
  expect(plus().querySelector('.is-saving [data-icon="loader-circle"]')).not.toBeNull();
  // The total has the room of every total it can reach (20 cups at most), so "+1" beside it never moves.
  expect((card('Coffee').querySelector('.tap-total .steady') as HTMLElement).dataset.widest).toBe('88');
  expect(screen.getByRole('status').textContent).toBe('Saving…');
  await act(async () => {
    open();
    await flushSave();
  });
  expect(says('Coffee')).toBe('2');
  expect([plus().title, plus().querySelector('.is-saving')]).toEqual(['', null]);
});
