// @vitest-environment jsdom
// The days to fill in, on the Log, as the user meets them: one line that opens, the days with an answer left (each
// metric skipped alone, or all at once) and the days with nothing logged at all, in runs; each done at once with Undo;
// and what was skipped, asked for again. The year goals that wait are on it too, counted apart. LogView.test.tsx covers the
// Log it sits on.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { putLogDay, putMetric, setLog, setYearGoals, yearGoals } from '../data';
import { getDayState, loadDay, setDayUi } from '../log/session';
import { registerNav, type Showing } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import type { TestDefs } from '../testing/definitions';
import { logged, memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { yearGoal } from '../testing/yearGoals';
import { longDate } from '../util';
import { DaysToFill } from './DaysToFill';
import { setFillOpen } from './panel';
import { openedGoal } from '../timeline/goals/open';

const DEFS: TestDefs = {
  start: '2026-12-04',
  metrics: [
    { key: 'sleep', metric: { name: 'Sleep' }, version: { type: 'number', required: 1 } },
    { key: 'gym', metric: { name: 'Gym' }, version: { type: 'bool', required: 1 } },
    { key: 'mood', metric: { name: 'Mood' }, version: { type: 'scale', min: 1, max: 10 } },
  ],
};

/** The gym is tracked from the 6th. */
const define = (rows: EditableRows) => void (versionOf(rows, 'gym').valid_from = '2026-12-06');
/** A day with only its mood: something was logged, and its required answers are left. */
const mood = (...days: string[]) => days.map((day) => logged(day, { mood: 6 }));

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-07'); // the 4th to the 6th can be missing
  repo = memoryRepository(DEFS, [], define);
  seed('2026-12-05', '2026-12-06');
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
  setFillOpen(false);
  closeNotice();
});

const seed = (...days: string[]) => seedStore({ defs: DEFS, define, log: mood(...days), repository: repo });
/** The list, open, with the message bar that says what was done. */
function draw() {
  setFillOpen(true);
  return render(
    <>
      <DaysToFill />
      <NoticeBar />
    </>,
  );
}
const head = () => document.getElementById('fill-head')!;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
/** The days with an answer left: each one's title, its metrics and the words of its two buttons. */
const days = () =>
  all('#missing-some .fill-day').map((d) => [
    d.querySelector('h3')!.textContent,
    ...[...d.querySelectorAll('.fill-metrics [data-user-text]')].map((m) => m.textContent),
    ...[...d.querySelectorAll('.fill-do button')].map((b) => b.textContent),
  ]);
/** The runs of days with nothing logged at all. */
const runs = () => all('#missing-nothing h3').map((h) => h.textContent);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const notice = () => document.querySelector('.noticebar')!.textContent;

test('one line says how many days there are, and opens on them, newest first', () => {
  render(<DaysToFill />);
  expect(head().textContent).toBe('3 days to fill in');
  expect(head().getAttribute('aria-expanded')).toBe('false');
  expect(all('.fill-day')).toEqual([]);
  fireEvent.click(head());
  expect(head().getAttribute('aria-expanded')).toBe('true');
  expect(days()).toEqual([
    ['Sunday 6 December', 'Sleep', 'Gym', 'Fill in', 'Skip both'],
    ['Saturday 5 December', 'Sleep', 'Fill in', 'Skip'],
  ]);
  // The 4th has nothing logged at all: said once, not metric by metric too.
  expect(runs()).toEqual(['Friday 4 December']);
  expect(screen.queryByText('Skipped')).toBeNull();
});

test('nothing to fill in: not there, unless it is opened from the menu of the day', () => {
  setLog(['2026-12-04', '2026-12-05', '2026-12-06'].map((day) => logged(day, { sleep: 7, gym: 0 })));
  const { container } = render(<DaysToFill />);
  expect(container.textContent).toBe('');
  act(() => setFillOpen(true));
  expect(head().textContent).toBe('Nothing left to fill in');
});

test('an archived metric is no longer asked for: its blank days are not listed', async () => {
  putMetric(await repo.setArchived(metricId('sleep'), true));
  draw();
  expect(days()).toEqual([['Sunday 6 December', 'Gym', 'Fill in', 'Skip']]);
});

test('a metric skipped alone leaves its day at once, with Undo, and comes back from Skipped', async () => {
  draw();
  press(`Skip Gym, ${longDate('2026-12-06')}`);
  await waitFor(() => expect(days()[0]).toEqual(['Sunday 6 December', 'Sleep', 'Fill in', 'Skip']));
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-06', metric: metricId('gym') }]);
  expect(document.activeElement).toBe(head()); // what was pressed is gone
  press('Undo the skip');
  await waitFor(() => expect(days()[0]).toHaveLength(5));
  expect(await repo.listSkipped()).toEqual([]);

  press(`Skip Gym, ${longDate('2026-12-06')}`);
  await waitFor(() => expect(document.getElementById('missing-skipped')).not.toBeNull());
  press(`Ask for Gym again on ${longDate('2026-12-06')}`);
  await waitFor(() => expect(days()[0]).toHaveLength(5));
  expect(document.getElementById('missing-skipped')).toBeNull();
});

test('"Skip both", and "Skip all" from three on, skip every answer left that day; Undo asks for them again', async () => {
  draw();
  press(`Skip all of ${longDate('2026-12-06')}`);
  await waitFor(() => expect(days().map(([day]) => day)).toEqual(['Saturday 5 December']));
  expect((await repo.listSkipped()).map((s) => s.metric).sort()).toEqual([metricId('gym'), metricId('sleep')].sort());
  press('Undo the skip');
  await waitFor(() => expect(days()).toHaveLength(2));
  expect(await repo.listSkipped()).toEqual([]);
});

test('when skipping fails, nothing moves and the message says why', async () => {
  vi.spyOn(repo, 'skip').mockRejectedValue(new Error('the disk is full'));
  draw();
  press(`Skip Sleep, ${longDate('2026-12-05')}`);
  await waitFor(() => expect(notice()).toContain('the disk is full'));
  expect(days()).toHaveLength(2);
});

test('"Fill in" opens that day on the Log and closes the list', async () => {
  loadDay('2026-12-07');
  window.scrollTo = vi.fn() as never;
  draw();
  press(`Fill in ${longDate('2026-12-05')}`);
  await waitFor(() => expect(getDayState().day).toBe('2026-12-05'));
  await waitFor(() => expect(head().getAttribute('aria-expanded')).toBe('false'));
});

test('a day saved on the Log redraws the list', () => {
  draw();
  act(() => putLogDay('2026-12-06', logged('2026-12-06', { sleep: 8, gym: 1 })));
  expect(days().map(([day]) => day)).toEqual(['Saturday 5 December']);
});

test('an important metric is listed first in its day, marked "Important"; nothing is hidden', () => {
  const important = (rows: EditableRows) => {
    define(rows);
    rows.metrics.find((m) => m.name === 'Gym')!.priority = 'high';
  };
  seedStore({ defs: DEFS, define: important, log: mood('2026-12-05', '2026-12-06'), repository: repo });
  draw();
  expect(days()[0]!.slice(1, 3)).toEqual(['Gym', 'Sleep']);
  expect(all('.importantmark').map((m) => m.closest('li')!.querySelector('[data-user-text]')!.textContent)).toEqual([
    'Gym',
  ]);
});

test('a run of days with nothing logged is said with its ends, and "Nothing to add" skips it whole', async () => {
  seed();
  draw();
  const run = '4 Dec to 6 Dec, 3 days';
  expect(runs()).toEqual([run]);
  expect(head().textContent).toBe('3 days to fill in');
  press('Nothing to add: ' + run);
  await waitFor(() => expect(runs()).toEqual([]));
  // One mark for each day; nothing is asked for on them, and each is listed once under Skipped.
  expect((await repo.listSkipped()).map((s) => [s.day, s.metric])).toEqual([
    ['2026-12-04', null],
    ['2026-12-05', null],
    ['2026-12-06', null],
  ]);
  expect(days()).toEqual([]);
  expect(head().textContent).toBe('Nothing left to fill in');
  expect(within(document.getElementById('missing-skipped')!).getAllByText('The whole day')).toHaveLength(3);

  press(`Ask again for ${longDate('2026-12-06')}`);
  await waitFor(() => expect(runs()).toEqual(['Sunday 6 December']));
  press(`Nothing to add: Sunday 6 December`);
  await waitFor(() => expect(runs()).toEqual([]));
  press('Undo the skip');
  await waitFor(() => expect(runs()).toEqual(['Sunday 6 December']));
});

test('a day of another year says which', () => {
  fakeToday('2027-01-05');
  seed('2026-12-05');
  draw();
  expect(runs()[0]).toMatch(/^6 Dec to 4 Jan, 30 days$/);
  expect(days()[0]![0]).toBe(longDate('2026-12-05'));
});

describe('the year goals that wait to be checked', () => {
  const term = { first_day: '2026-01-01', checked_on: '2026-01-01' };
  const over = { ...term, last_day: '2026-11-30' };
  const read = yearGoal('sum', {
    ...term,
    name: 'Read 12 books',
    target: 12,
    last_day: '2026-12-31',
    reminders: 'half',
  });
  const cook = yearGoal('once', { ...over, name: 'Learn to cook' });
  const wait = (...goals: (typeof read)[]) =>
    setYearGoals({ goals: goals.map((g) => ({ ...g, tag: null })), deleted: [] });
  const logAll = () => setLog(['2026-12-04', '2026-12-05', '2026-12-06'].map((d) => logged(d, { sleep: 7, gym: 0 })));
  const cards = () => all('#missing-goals .fill-goal').map((c) => c.textContent);

  test('counted apart from the days, and first once it is open', () => {
    wait(read, cook);
    render(<DaysToFill />);
    expect(head().textContent).toBe('3 days to fill in and 2 goals');
    fireEvent.click(head());
    expect(cards()).toEqual([
      'Check your goal Read 12 books 0 of 12 · far behind',
      'The time is up. Did you do it? Learn to cook Ended on 30 November',
    ]);
    const list = all('.fill-list > .fill-cards').map((x) => x.id);
    expect(list).toEqual(['missing-goals', 'missing-some', 'missing-nothing']);
  });

  test('with only goals it says so, with nothing about days; and with one that doesn’t wait it isn’t there', () => {
    logAll();
    wait(cook);
    const { unmount } = render(<DaysToFill />);
    expect(head().textContent).toBe('1 goal to check');
    fireEvent.click(head());
    expect(cards()).toHaveLength(1);
    expect(screen.queryByText(/^Fill them in/)).toBeNull();
    unmount();
    setFillOpen(false);
    wait(yearGoal('sum', { ...term, target: 12, last_day: null }));
    expect(render(<DaysToFill />).container.textContent).toBe('');
  });

  test('a press opens it in Timeline, as a step from this place of the Log', async () => {
    loadDay('2026-12-07');
    const shown: [string, Showing | undefined][] = [];
    let view = 'today';
    registerNav({
      showView: (to, how) => void (shown.push([to, how]), (view = to)),
      saveHash: () => {},
      openView: () => view,
    });
    wait(cook);
    draw();
    fireEvent.click(document.querySelector('.fill-goal')!);
    const id = yearGoals()[0]!.goal.id;
    await waitFor(() => expect(openedGoal()).toBe(id));
    expect(shown).toEqual([['timeline', { from: { day: '2026-12-07', y: window.scrollY, goal: id } }]]);
    expect(location.hash).toBe(`#timeline&side=goals&goal=${id}`);
  });
});
