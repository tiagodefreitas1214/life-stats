// @vitest-environment jsdom
// Settings, “Metrics and categories” by dragging (step 5.9d), with pointer events as the mouse and a touch send them: a metric dragged
// by its handle into another category lands where it was dropped, as one History entry; into an empty one, at its
// end; a category among the others. A tap or a small slip of the pointer is no drag, and Esc or a cancelled touch puts
// the row back with nothing written. jsdom lays nothing out, so each row's box is given here, as a browser would.
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from 'vitest';
import { DEFS } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { OTHER_KEY } from '../model/schema';
import { Metrics } from './Metrics';

let repo: MemoryRepository;
let layout: MockInstance<() => DOMRect>;

const ROW = 40;
const TOP = 100;

/** The boxes a browser would give: each category's head, then its rows (or the line saying it is empty), from TOP. */
function boxes(): Map<Element, { top: number; bottom: number }> {
  const map = new Map<Element, { top: number; bottom: number }>();
  let y = TOP;
  for (const group of document.querySelectorAll('[data-drag-row="category"]')) {
    const top = y;
    y += ROW;
    const rows = group.querySelectorAll('[data-drag-row="metric"]');
    if (!rows.length) y += ROW;
    for (const li of rows) {
      map.set(li, { top: y, bottom: y + ROW });
      y += ROW;
    }
    map.set(group, { top, bottom: y });
  }
  return map;
}

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  layout = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = boxes().get(this) ?? { top: 0, bottom: 0 };
    const height = box.bottom - box.top;
    return { x: 0, y: box.top, left: 0, right: 300, width: 300, height, ...box, toJSON: () => box } as DOMRect;
  });
});

afterEach(() => layout.mockRestore());

const row = (key: string) => document.getElementById('set-metric-' + metricId(key))!;
/** A category's id: the tests' own, or the "Other" every database has. */
const catId = (key: string) =>
  key === OTHER_KEY ? DEFS!.categories.find((c) => c.key === OTHER_KEY)!.id : categoryId(key);
const group = (key: string) => document.querySelector(`[data-drag-row="category"][data-id="${catId(key)}"]`)!;
const handleOf = (el: Element) => el.querySelector('[data-drag-handle]')!;
const namesIn = (key: string) =>
  [...group(key).querySelectorAll('[data-drag-row="metric"] b')].map((b) => b.textContent);
const categoryNames = () =>
  [...document.querySelectorAll('#setting-metrics .set-catname h3')].map((b) => b.textContent);
const marked = () =>
  [...document.querySelectorAll('.is-dragging, .drop-before, .drop-end, .drop-after')].map(
    (el) => `${el.getAttribute('data-id')} ${el.className.match(/is-dragging|drop-\w+/g)!.join(' ')}`,
  );

/** One pointer's moves on a handle: down at `from`, then through each height in `to`. */
function drag(handle: Element, from: number, to: number[], pointerType = 'mouse') {
  const at = (clientY: number) => ({ pointerId: 7, pointerType, button: 0, clientX: 12, clientY });
  fireEvent.pointerDown(handle, at(from));
  for (const y of to) fireEvent.pointerMove(handle, at(y));
  return { release: (y: number) => fireEvent.pointerUp(handle, at(y)), at };
}

test('a metric dragged into another category lands where it was dropped, as one History entry', async () => {
  render(<Metrics />);
  // Body: head 100–140, Sleep, Gym, Coffee 220–260, Screen time; Mood: head 300–340, Happiness, Energy, Anger 420–460.
  const held = drag(handleOf(row('coffee')), 240, [244]);
  expect(marked()).toEqual([]); // 4 px: still a tap
  fireEvent.pointerMove(handleOf(row('coffee')), held.at(430));
  expect(marked()).toEqual([`${metricId('coffee')} is-dragging`, `${metricId('anger')} drop-before`]);
  await act(async () => held.release(430));
  await waitFor(() => expect(namesIn('mood')).toEqual(['Happiness', 'Energy', 'Coffee', 'Anger', 'Reading']));
  expect(namesIn('body')).toEqual(['Sleep', 'Gym', 'Screen time']);
  expect(marked()).toEqual([]);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('coffee'))!.metric.category_id).toBe(categoryId('mood'));
  expect(await repo.getHistory(metricId('coffee'))).toHaveLength(1);
});

test('dropped within its own category it moves with no History; dropped on an empty category, at its end', async () => {
  render(<Metrics />);
  await act(async () => drag(handleOf(row('sleep')), 160, [250, 270]).release(270)); // past Coffee, above Screen time's middle
  await waitFor(() => expect(namesIn('body')).toEqual(['Gym', 'Coffee', 'Sleep', 'Screen time']));
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
  // Other, empty: head 500–540 and its line 540–580.
  const held = drag(handleOf(row('read')), 480, [560]);
  expect(marked()).toEqual([`${metricId('read')} is-dragging`, `${catId('other')} drop-end`]);
  await act(async () => held.release(560));
  await waitFor(() => expect(namesIn('other')).toEqual(['Reading']));
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('read'))!.metric.category_id).toBeNull();
});

test('Esc puts the row back, and so does a cancelled touch: nothing is written', async () => {
  render(<Metrics />);
  const before = (await repo.getDefinitions()).metrics.map((d) => [d.metric.name, d.metric.category_id]);
  const held = drag(handleOf(row('sleep')), 160, [300, 450]);
  expect(marked()).toContain(`${metricId('sleep')} is-dragging`);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(marked()).toEqual([]);
  await act(async () => held.release(450));
  const touch = drag(handleOf(row('happy')), 360, [200], 'touch');
  expect(marked()).toContain(`${metricId('happy')} is-dragging`);
  fireEvent.pointerCancel(handleOf(row('happy')), touch.at(200));
  expect(marked()).toEqual([]);
  await act(async () => touch.release(200));
  // A tap on the handle is no drag either.
  await act(async () => drag(handleOf(row('gym')), 200, []).release(200));
  await act(async () => drag(handleOf(row('gym')), 200, [203]).release(203));
  expect(namesIn('body')).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  expect(namesIn('mood')).toEqual(['Happiness', 'Energy', 'Anger', 'Reading']);
  expect((await repo.getDefinitions()).metrics.map((d) => [d.metric.name, d.metric.category_id])).toEqual(before);
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
});

test('a category dragged by touch above another goes before it; dropped where it was, nothing is written', async () => {
  render(<Metrics />);
  const other = handleOf(group('other').querySelector('.set-cathead')!);
  const held = drag(other, 520, [400, 110], 'touch');
  expect(marked()).toEqual([`${catId('body')} drop-before`, `${catId('other')} is-dragging`]);
  await act(async () => held.release(110));
  await waitFor(() => expect(categoryNames()).toEqual(['Other', 'Body', 'Mood']));
  const stored = (await repo.getDefinitions()).categories;
  await act(async () => drag(handleOf(group('body').querySelector('.set-cathead')!), 200, [250]).release(250));
  expect(categoryNames()).toEqual(['Other', 'Body', 'Mood']);
  expect((await repo.getDefinitions()).categories).toEqual(stored);
});
