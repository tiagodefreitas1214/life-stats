// @vitest-environment jsdom
// The Missing data tab as the user meets it: blank days newest first, filled in or skipped, and skipped values
// brought back. The Log tab is still an old module, so what it does is only recorded.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setConfig, setEntries, setRepository, setSkipped } from '../data';
import { goDay, renderReminder } from '../log.js';
import { registerNav } from '../nav';
import { DEFAULT_SETTINGS, SETTING_VALUES } from '../repository/fixtures';
import { MemoryRepository } from '../repository/memory';
import type { Config } from '../types';
import { longDate } from '../util';
import { MissingView } from './MissingView';

vi.mock('../log.js', () => ({ goDay: vi.fn(), renderReminder: vi.fn() }));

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
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12)); // 7 December, noon: the 4th to the 6th can be missing
  vi.clearAllMocks();
  repo = new MemoryRepository({ config: CONFIG, settings: DEFAULT_SETTINGS, settingOptions: SETTING_VALUES });
  setRepository(repo);
  setConfig(CONFIG);
  setEntries([{ day: '2026-12-05', values: { mood: 6 } }]);
  setSkipped([]);
  registerNav({ showView, saveHash: () => {} });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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
  expect(renderReminder).toHaveBeenCalledTimes(1);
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
  expect(renderReminder).not.toHaveBeenCalled();
});

test('Fill in opens that day on the Log tab', () => {
  render(<MissingView />);
  const row = screen.getByText(longDate('2026-12-05')).closest('.missrow') as HTMLElement;
  fireEvent.click(within(row).getByRole('button', { name: 'Fill in' }));
  expect(showView).toHaveBeenCalledWith('today', undefined);
  expect(goDay).toHaveBeenCalledWith('2026-12-05');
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
