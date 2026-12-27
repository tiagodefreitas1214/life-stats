// @vitest-environment jsdom
// Months at a glance as the user meets it: the year, its headings and its two groups; a cell opens its month and says
// its label to the mouse and to the keyboard; the arrows go to the other years; and only the rows about to be seen are
// worked out. What is in a cell is months.test.ts; how it looks, e2e/months.spec.ts.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Day } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { MonthsPanel } from './MonthsPanel';

const TODAY = '2026-12-24';
const onMonth = vi.fn();
beforeEach(() => {
  fakeToday(TODAY);
  onMonth.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

/** Study with a goal by week, Mood without one; six days of October with nothing at all. */
function seed(start: Day = '2026-09-01') {
  const study = new TestMetric({ name: 'Study', summary: 'total' });
  const hours = study.version(start, { type: 'number', unit: 'h' });
  study.goal(start, { measure: 'total', period: 'week', target: 7 });
  const mood = new TestMetric({ name: 'Mood', summary: 'average' });
  const rating = mood.version(start, { type: 'scale', min: 0, max: 10 });
  const log = listDays(start, TODAY)
    .filter((d) => d < '2026-10-10' || d > '2026-10-15')
    .map((d) => loggedOn(d, [study, typed(hours, d < '2026-11-01' ? 1 : 0.25)], [mood, typed(rating, 5)]));
  seedMetrics([study, mood], log);
  return { study, mood };
}
const open = () => render(<MonthsPanel version={1} today={TODAY} onMonth={onMonth} />);
const cell = (name: RegExp) => screen.getByRole('button', { name });
const label = () => document.querySelector('.card-label');

test('one year of months: the one still running, the incomplete one and the ones with nothing', () => {
  seed();
  open();
  expect(screen.getByRole('heading', { name: 'Months at a glance · 2026' })).toBeTruthy();
  const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
  expect(heads.filter(Boolean)).toEqual(
    'Jan Feb Mar Apr May Jun Jul Aug Sept Oct6 empty days Nov Decso far'.split(/ (?=[A-Z])/),
  );
  // September to December; nothing to press in the others. And the "i" that explains them.
  expect(document.querySelectorAll('table button')).toHaveLength(8);
  expect(cell(/^How to read it/)).toBeTruthy();
  expect(document.querySelectorAll('td .mcell.is-none')).toHaveLength(16);
  expect(document.querySelectorAll('button.mcell[data-incomplete]')).toHaveLength(2);
});

test('two groups: with a goal its state, sign and number, without one the water over its number', () => {
  seed();
  open();
  const [goals, others] = [screen.getByText('With a goal'), screen.getByText('Without a goal')].map((h) =>
    h.closest('tbody')!,
  );
  expect(within(goals!).getAllByRole('rowheader')[1]!.textContent).toBe('Studyh a week');
  const met = within(goals!).getByRole('button', { name: /^Study, September 2026/ });
  expect(met.className).toBe('mcell s-ok');
  expect(met.querySelector('.ui-icon')).not.toBeNull();
  expect(met.textContent).toBe('7');
  expect(within(goals!).getByRole('button', { name: /^Study, November 2026/ }).className).toBe('mcell s-far');
  expect(goals!.querySelector('.water')).toBeNull();
  const mood = within(others!).getByRole('button', { name: 'Mood, November 2026: 5 / 10' });
  expect(mood.className).toBe('mcell is-water');
  expect(mood.querySelector('.water')).not.toBeNull();
  expect(mood.querySelector('.ui-icon')).toBeNull();
});

test('with one group alone, what is only about the other isn’t there', () => {
  const { study, mood } = seed();
  const log = (m: TestMetric) => listDays('2026-09-01', TODAY).map((d) => loggedOn(d, [m, typed(m.versions[0]!, 1)]));
  seedMetrics([study], log(study));
  const { unmount } = open();
  expect(document.querySelector('.water-key')).toBeNull();
  expect(screen.queryByText('Without a goal')).toBeNull();
  expect(screen.queryByText(/^In a rating from 0 to 10/)).toBeNull();
  expect(document.querySelectorAll('.months-legend li')).toHaveLength(5); // no month is incomplete
  unmount();
  seedMetrics([mood], log(mood));
  open();
  expect(document.querySelector('.water-key')).not.toBeNull();
  expect(screen.queryByText('With a goal')).toBeNull();
  expect(document.querySelector('.months-legend')).toBeNull();
});

test('a press on a cell opens its month', () => {
  const { mood } = seed();
  open();
  fireEvent.click(cell(/^Mood, October 2026/));
  expect(onMonth).toHaveBeenCalledWith(mood.def, '2026-10-01');
});

test('the label: under the mouse and with the keyboard, never under a finger, and gone after a press', () => {
  seed();
  open();
  const september = cell(/^Study, September 2026/);
  fireEvent.pointerEnter(september, { pointerType: 'touch' });
  expect(label()).toBeNull();
  fireEvent.pointerEnter(september, { pointerType: 'mouse' });
  expect(label()!.textContent).toContain('Study · September 2026');
  expect(label()!.textContent).toContain('30 of 28 h in 4 whole weeks');
  fireEvent.pointerEnter(cell(/^Mood, September 2026/), { pointerType: 'mouse' });
  expect(label()!.textContent).toContain('Mood · September 2026');
  fireEvent.click(cell(/^Mood, September 2026/));
  expect(label()).toBeNull();
  fireEvent.pointerEnter(september, { pointerType: 'mouse' });
  fireEvent.pointerLeave(september);
  expect(label()).toBeNull();
  // jsdom takes every focus for one of the keyboard.
  act(() => september.focus());
  expect(label()!.textContent).toContain('Study · September 2026');
  act(() => september.blur());
  expect(label()).toBeNull();
});

test('the arrows go to the years with days, and are not there with only one', () => {
  seed();
  const { unmount } = open();
  expect(screen.queryByRole('button', { name: 'The year before' })).toBeNull();
  unmount();
  seed('2024-11-20');
  open();
  const [before, after] = ['The year before', 'The year after'].map((name) => screen.getByRole('button', { name }));
  expect((after as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(before!);
  fireEvent.click(before!);
  expect(screen.getByRole('heading', { name: 'Months at a glance · 2024' })).toBeTruthy();
  expect((before as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByText('so far')).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Mood, / })).toHaveLength(2); // November and December
});

test('a row is worked out when it is about to be seen, and stays', () => {
  const seen: (() => void)[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly call: (e: object[]) => void) {}
      observe = (target: Element) => seen.push(() => this.call([{ target, isIntersecting: true }]));
      unobserve = () => {};
    },
  );
  seed();
  open();
  expect(screen.queryAllByRole('button', { name: /2026/ })).toHaveLength(0);
  expect(screen.getByText('Study')).toBeTruthy(); // its name, and its place
  act(() => seen[1]!());
  expect(screen.getAllByRole('button', { name: /2026/ })).toHaveLength(4);
  expect(screen.getAllByRole('button', { name: /^Mood/ })).toHaveLength(4);
});
