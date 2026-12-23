// @vitest-environment jsdom
// The Missing data tab as the user meets it: blank days newest first, filled in or skipped, and skipped values
// brought back; the days with nothing logged at all, skipped whole with "Nothing to add" and asked for again. Opening a day on the Log tab is only recorded here (LogView.test.tsx covers the tab).
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { putLogDay, putMetric, setLog } from '../data';
import { getDayState, loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { logged, memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import type { TestDefs } from '../testing/definitions';
import { longDate } from '../util';
import { MissingView } from './MissingView';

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

let repo: MemoryRepository;
const showView = vi.fn();

beforeEach(() => {
  fakeToday('2026-12-07'); // the 4th to the 6th can be missing
  vi.clearAllMocks();
  repo = memoryRepository(DEFS, [], define);
  seedStore({ defs: DEFS, define, log: [logged('2026-12-05', { mood: 6 })], repository: repo });
  registerNav({ showView, saveHash: () => {} });
});

/** The rows of the list, each as its date line and its chips. */
const rows = () =>
  [...document.querySelectorAll<HTMLElement>('.stack > .missrow')]
    .filter((r) => !r.closest('#missing-skipped, #missing-nothing'))
    .map((r) => ({
      day: r.querySelector('.missday')?.firstChild?.textContent,
      neverSaved: !!r.querySelector('.pill'),
      skipAll: !!within(r).queryByRole('button', { name: 'Skip all' }),
      chips: [...r.querySelectorAll('.misschip [data-user-text]')].map((c) => c.textContent),
    }));
const skipButton = (label: string, day: string) =>
  screen.queryByRole('button', { name: `Skip ${label}, ${longDate(day)}` });

test('blank days newest first, with their blank required metrics; Skip all only with more than one', () => {
  render(<MissingView />);
  expect(screen.getByRole('heading', { name: 'Missing data' })).toBeTruthy();
  expect(rows()).toEqual([
    { day: longDate('2026-12-06'), neverSaved: true, skipAll: true, chips: ['Sleep', 'Gym'] },
    { day: longDate('2026-12-05'), neverSaved: false, skipAll: false, chips: ['Sleep'] },
    { day: longDate('2026-12-04'), neverSaved: true, skipAll: false, chips: ['Sleep'] },
  ]);
  expect(screen.queryByText('Skipped')).toBeNull();
});

test('an archived metric is no longer asked for: its blank days are not missing', async () => {
  putMetric(await repo.setArchived(metricId('sleep'), true));
  render(<MissingView />);
  expect(rows()).toEqual([{ day: longDate('2026-12-06'), neverSaved: true, skipAll: false, chips: ['Gym'] }]);
});

test('a skipped value leaves the list, is saved, and can be brought back from Skipped', async () => {
  render(<MissingView />);
  fireEvent.click(skipButton('Sleep', '2026-12-04')!);
  await waitFor(() => expect(skipButton('Sleep', '2026-12-04')).toBeNull());
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-04', metric: metricId('sleep') }]);
  expect(rows().map((r) => r.day)).toEqual([longDate('2026-12-06'), longDate('2026-12-05')]);

  const skipped = document.querySelector('#missing-skipped details')!;
  expect(within(skipped as HTMLElement).getByText('Skipped')).toBeTruthy();
  fireEvent.click(
    within(skipped as HTMLElement).getByRole('button', { name: `Undo Sleep, ${longDate('2026-12-04')}` }),
  );
  await waitFor(() => expect(skipButton('Sleep', '2026-12-04')).not.toBeNull());
  expect(await repo.listSkipped()).toEqual([]);
  expect(document.querySelector('#missing-skipped details')).toBeNull();
});

test('Skip all skips every blank metric of the day', async () => {
  render(<MissingView />);
  fireEvent.click(screen.getByRole('button', { name: 'Skip all' }));
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(await repo.listSkipped()).toEqual(
    [
      { day: '2026-12-06', metric: metricId('gym') },
      { day: '2026-12-06', metric: metricId('sleep') },
    ].sort((a, b) => (a.metric < b.metric ? -1 : 1)),
  );
});

test('when skipping fails, nothing moves and the page says why', async () => {
  vi.spyOn(repo, 'skip').mockRejectedValue(new Error("can't reach the tracker server"));
  render(<MissingView />);
  fireEvent.click(skipButton('Gym', '2026-12-06')!);
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe("Not skipped: can't reach the tracker server"),
  );
  expect(skipButton('Gym', '2026-12-06')).not.toBeNull();
});

test('Fill in opens that day on the Log tab', async () => {
  // The real day session, not a mock: with isolate off, a mock may miss a view another file imported first.
  setDayUi({ confirm: () => true, present: (apply) => apply() });
  loadDay('2026-12-07');
  render(<MissingView />);
  const row = screen.getByText(longDate('2026-12-05')).closest('.missrow') as HTMLElement;
  fireEvent.click(within(row).getByRole('button', { name: 'Fill in' }));
  expect(showView).toHaveBeenCalledWith('today', undefined);
  await waitFor(() => expect(getDayState().day).toBe('2026-12-05'));
});

test('with every required value logged, it says so', () => {
  setLog(['2026-12-04', '2026-12-05', '2026-12-06'].map((day) => logged(day, { sleep: 7, gym: 0 })));
  render(<MissingView />);
  expect(screen.getByText('All caught up — nothing left to fill in.')).toBeTruthy();
  expect(rows()).toEqual([]);
});

test('a change in the store from elsewhere (a day saved on the Log tab) redraws the list', () => {
  render(<MissingView />);
  act(() => putLogDay('2026-12-06', logged('2026-12-06', { sleep: 8, gym: 1 })));
  expect(rows().map((r) => r.day)).toEqual([longDate('2026-12-05'), longDate('2026-12-04')]);
});

test('an important metric is listed first in its day, marked "★ Important"; nothing is hidden', () => {
  const important = (rows: EditableRows) => {
    define(rows);
    rows.metrics.find((m) => m.name === 'Gym')!.priority = 'high';
  };
  seedStore({ defs: DEFS, define: important, log: [logged('2026-12-05', { mood: 6 })], repository: repo });
  render(<MissingView />);
  expect(rows().map((r) => r.chips)).toEqual([['Gym', 'Sleep'], ['Sleep'], ['Sleep']]);
  const chip = screen.getByText('Gym', { selector: '[data-user-text]' }).closest('.misschip')!;
  expect(chip.querySelector('.importantmark')!.textContent).toBe('★ Important');
  expect(document.querySelectorAll('.importantmark')).toHaveLength(1);
});

/** The runs of days with nothing logged, as listed. */
const runs = () =>
  [...document.querySelectorAll<HTMLElement>('#missing-nothing .missrow .missday')].map((r) => r.textContent);

test('the days with nothing logged at all: "Nothing to add" skips them whole, and each comes back with Ask again', async () => {
  render(<MissingView />);
  // The 5th has a mood logged; the 4th and the 6th have nothing at all.
  expect(runs()).toEqual([longDate('2026-12-06'), longDate('2026-12-04')]);
  fireEvent.click(screen.getByRole('button', { name: `Nothing to add: ${longDate('2026-12-06')}` }));
  await waitFor(() => expect(runs()).toEqual([longDate('2026-12-04')]));
  expect(screen.getByRole('status').textContent).toContain(longDate('2026-12-06'));
  // One mark for the day; its metrics are no longer missing on it, and it is listed once under Skipped.
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-06', metric: null }]);
  expect(rows().map((r) => r.day)).toEqual([longDate('2026-12-05'), longDate('2026-12-04')]);
  const skipped = document.querySelector<HTMLElement>('#missing-skipped details')!;
  expect(within(skipped).getByText('The whole day')).toBeTruthy();
  fireEvent.click(within(skipped).getByRole('button', { name: `Ask again for ${longDate('2026-12-06')}` }));
  await waitFor(() => expect(runs()).toEqual([longDate('2026-12-06'), longDate('2026-12-04')]));
  expect(await repo.listSkipped()).toEqual([]);
  expect(rows()[0]!.day).toBe(longDate('2026-12-06'));
});

test('a run of days is said with its ends and its length, and skipped whole at once', async () => {
  seedStore({ defs: DEFS, define, repository: repo });
  render(<MissingView />);
  expect(runs()).toEqual(['4 Dec to 6 Dec, 3 days']);
  fireEvent.click(screen.getByRole('button', { name: 'Nothing to add: 4 Dec to 6 Dec, 3 days' }));
  await waitFor(() => expect(runs()).toEqual([]));
  expect((await repo.listSkipped()).map((s) => s.day)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06']);
  expect(screen.getByText('All caught up — nothing left to fill in.')).toBeTruthy();
});
