// @vitest-environment jsdom
// The Missing data tab as the user meets it: blank days newest first, filled in or skipped, and skipped values
// brought back. Opening a day on the Log tab is only recorded here (LogView.test.tsx covers the tab).
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { setEntries } from '../data';
import { getDayState, loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import type { Config } from '../types';
import { longDate } from '../util';
import { MissingView } from './MissingView';

const CONFIG: Config = {
  startDate: '2026-12-04',
  metrics: [
    { key: 'sleep', label: 'Sleep', type: 'number', stat: 'avg', required: true },
    { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', required: true, since: '2026-12-06' },
    { key: 'mood', label: 'Mood', type: 'scale', min: 1, max: 10, stat: 'avg' },
  ],
};

let repo: MemoryRepository;
const showView = vi.fn();

beforeEach(() => {
  fakeToday('2026-12-07'); // the 4th to the 6th can be missing
  vi.clearAllMocks();
  repo = memoryRepository(CONFIG);
  seedStore({ config: CONFIG, entries: [{ day: '2026-12-05', values: { mood: 6 } }], repository: repo });
  registerNav({ showView, saveHash: () => {} });
});

/** The rows of the list, each as its date line and its chips. */
const rows = () =>
  [...document.querySelectorAll<HTMLElement>('.stack > .missrow')]
    .filter((r) => !r.closest('#missing-skipped'))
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

test('a skipped value leaves the list, is saved, and can be brought back from Skipped', async () => {
  render(<MissingView />);
  fireEvent.click(skipButton('Sleep', '2026-12-04')!);
  await waitFor(() => expect(skipButton('Sleep', '2026-12-04')).toBeNull());
  expect(await repo.listSkipped()).toEqual([{ day: '2026-12-04', metric: 'sleep' }]);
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
  expect(await repo.listSkipped()).toEqual([
    { day: '2026-12-06', metric: 'gym' },
    { day: '2026-12-06', metric: 'sleep' },
  ]);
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
  setEntries(['2026-12-04', '2026-12-05', '2026-12-06'].map((day) => ({ day, values: { sleep: 7, gym: false } })));
  render(<MissingView />);
  expect(screen.getByText('All caught up — nothing left to fill in.')).toBeTruthy();
  expect(rows()).toEqual([]);
});

test('a change in the store from elsewhere (a day saved on the Log tab) redraws the list', () => {
  render(<MissingView />);
  act(() => setEntries([{ day: '2026-12-06', values: { sleep: 8, gym: true } }]));
  expect(rows().map((r) => r.day)).toEqual([longDate('2026-12-05'), longDate('2026-12-04')]);
});
