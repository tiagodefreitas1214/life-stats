// @vitest-environment jsdom
// How long a pause is: with one press, or by its first and last day, both inside it; under them the day it comes back.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { DEFS, setDefinitions } from '../data';
import { draftOf } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { MemoryRepository } from '../repository/memory';
import type { GoalDraft, PauseScope } from '../repository/types';
import { closeNotice } from '../shell/notice';
import { fakeToday } from '../testing/clock';
import { typeDate } from '../testing/dates';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { EditorHost } from './EditorHost';
import { closeEditor, openPause } from './open';
import { comesBack, lastDayOf } from './pause';

const TODAY = '2026-12-27';
let repo: MemoryRepository;

beforeEach(() => {
  fakeToday(TODAY);
  repo = memoryRepository();
  seedStore({ repository: repo });
  render(<EditorHost />);
});

afterEach(() =>
  act(() => {
    closeEditor();
    closeNotice();
  }),
);

const ask = (scope: PauseScope, name: string) => act(async () => openPause({ for: { scope, name }, options: {} }));
const dialog = () => within(screen.getByRole('dialog'));
const press = (name: string) => fireEvent.click(dialog().getByRole('button', { name }));
const box = (name: 'From' | 'Until') => dialog().getByRole<HTMLInputElement>('textbox', { name });
/** The two dates, the length that is on, and what is said under them. */
const shows = () => [
  box('From').value,
  box('Until').value,
  document.querySelector('.lengths [aria-pressed="true"]')?.textContent ?? null,
  document.querySelector('.pausing > [aria-live]')!.textContent!.split('. ')[0],
];
const submit = () => act(async () => press('Pause'));
/** The days the metric is paused, as stored. */
const paused = (key: string) =>
  DEFS!.metrics
    .find((d) => d.metric.id === metricId(key))!
    .pauses.filter((p) => p.deleted_at === null)
    .map((p) => [p.from_day, p.to_day]);

describe('the last day', () => {
  test('a week and a month end the day before the one they come back on', () => {
    expect(lastDayOf('today', TODAY)).toBe(TODAY);
    expect(lastDayOf('open', TODAY)).toBe('');
    expect(lastDayOf('week', TODAY)).toBe('2027-01-02');
    expect(lastDayOf('month', TODAY)).toBe('2027-01-26');
    // Back on the same day of the next month, or on its last one when it has no such day.
    expect(lastDayOf('month', '2027-01-31')).toBe('2027-02-27');
    expect(lastDayOf('month', '2028-01-31')).toBe('2028-02-28');
    expect(lastDayOf('month', '2027-02-28')).toBe('2027-03-27');
    expect(lastDayOf('month', '2026-03-01')).toBe('2026-03-31');
  });

  test('what is said of the day it comes back', () => {
    expect(comesBack('metric', '2027-01-02')).toBe('It comes back by itself on Sunday, 3 January 2027.');
    expect(comesBack('category', '2027-01-26')).toBe('They come back by themselves on Wednesday, 27 January 2027.');
    expect(comesBack('metric', TODAY)).toBe('It comes back by itself on Monday 28 December.');
    expect(comesBack('metric', null)).toBe('It lasts until you press “Resume”.');
    expect(comesBack('metric', '2026-12-26')).toBe('It is over already: only those days are left out.');
  });
});

test('it opens on a week from today; each length puts its two dates', async () => {
  await ask({ metric: metricId('gym') }, 'Gym');
  expect(screen.getByRole('dialog', { name: 'Pause Gym' })).toBeTruthy();
  const back = 'It comes back by itself on ';
  expect(shows()).toEqual(['27 Dec 2026', '2 Jan 2027', 'A week', back + 'Sunday, 3 January 2027']);
  press('A month');
  expect(shows()).toEqual(['27 Dec 2026', '26 Jan 2027', 'A month', back + 'Wednesday, 27 January 2027']);
  press('Until I resume');
  expect(shows()).toEqual(['27 Dec 2026', '', 'Until I resume', 'It lasts until you press “Resume”']);
  press('Today');
  expect(shows()).toEqual(['27 Dec 2026', '27 Dec 2026', 'Today', back + 'Monday 28 December']);
  press('A week');
  await submit();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(paused('gym')).toEqual([['2026-12-27', '2027-01-02']]);
});

test('a length follows its first day; a last day picked by itself is no length, and stays', async () => {
  await ask({ metric: metricId('gym') }, 'Gym');
  typeDate(box('From'), '20 Dec 2026');
  expect(shows().slice(0, 3)).toEqual(['20 Dec 2026', '26 Dec 2026', 'A week']);
  expect(shows()[3]).toBe('It is over already: only those days are left out');
  typeDate(box('Until'), '5 Jan 2027');
  expect(shows().slice(0, 3)).toEqual(['20 Dec 2026', '5 Jan 2027', null]);
  typeDate(box('From'), '22 Dec 2026');
  expect(shows().slice(0, 3)).toEqual(['22 Dec 2026', '5 Jan 2027', null]);
  // Without a last day it lasts until it is resumed.
  typeDate(box('Until'), '');
  expect(shows().slice(0, 3)).toEqual(['22 Dec 2026', '', 'Until I resume']);
  await submit();
  expect(paused('gym')).toEqual([['2026-12-22', null]]);
});

test('nothing is paused from a day to come, nor up to one before it starts', async () => {
  await ask({ metric: metricId('gym') }, 'Gym');
  const button = dialog().getByRole<HTMLButtonElement>('button', { name: 'Pause' });
  typeDate(box('From'), '28 Dec 2026');
  expect([box('From').getAttribute('aria-invalid'), button.disabled]).toEqual(['true', true]);
  press('Today'); // a length starts today when the day there isn't one
  expect([box('From').value, button.disabled]).toEqual(['27 Dec 2026', false]);
  typeDate(box('Until'), '26 Dec 2026');
  expect([box('Until').getAttribute('aria-invalid'), button.disabled]).toEqual(['true', true]);
  await act(async () => fireEvent.submit(box('From')));
  expect(paused('gym')).toEqual([]);
});

test('a category and everything say how many metrics they pause', async () => {
  await ask({ category: categoryId('mood') }, 'Mood');
  expect(screen.getByRole('dialog', { name: 'Pause the category Mood' })).toBeTruthy();
  expect(dialog().getByText('This pauses 4 metrics in use.')).toBeTruthy();
  expect(shows()[3]).toBe('They come back by themselves on Sunday, 3 January 2027');
  await submit();
  expect(paused('happy')).toEqual([['2026-12-27', '2027-01-02']]);
  expect(paused('gym')).toEqual([]);
  await ask({ everything: true }, '');
  expect(screen.getByRole('dialog', { name: 'Pause everything' })).toBeTruthy();
});

test('with a “None at all” goal in it, it says that a slip still counts', async () => {
  const slips = 'For a “None at all” goal, a slip logged on a paused day still counts as a slip.';
  await ask({ metric: metricId('coffee') }, 'Coffee');
  expect(dialog().queryByText(slips)).toBeNull();
  act(() => closeEditor());
  const draft = draftOf(DEFS!.metrics.find((d) => d.metric.id === metricId('coffee'))!);
  const goal: GoalDraft = { ...ENDING, target_level: null, ideal_level: null, measure: 'day', direction: 'none' };
  await repo.editMetric(metricId('coffee'), { ...draft, goal }, { from: TODAY });
  setDefinitions(await repo.getDefinitions());
  await ask({ everything: true }, '');
  expect(dialog().getByText(slips)).toBeTruthy();
});
