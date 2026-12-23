// @vitest-environment jsdom
// Settings → Deleted metrics: Erase says what will go, offers the export first, and asks for the name typed as
// written before it waits its 7 days; the row then says when, and Cancel takes it back. Nothing goes before then.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, putMetric } from '../data';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { DeletedMetrics, summaryText } from './DeletedMetrics';

let repo: MemoryRepository;

beforeEach(async () => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
  await repo.saveValues('2026-12-06', { [metricId('coffee')]: { value: 2 } });
  await repo.saveValues('2026-12-07', { [metricId('coffee')]: { value: 3 } });
  putMetric(await repo.setDeleted(metricId('coffee'), true));
});

afterEach(() => act(() => closeNotice()));

const row = () => within(document.getElementById('set-metric-' + metricId('coffee'))!);

test('Erase says what goes and waits for the name typed as written; then the row says when, and Cancel takes it back', async () => {
  render(
    <>
      <DeletedMetrics />
      <NoticeBar />
    </>,
  );
  expect(row().getByText('Deleted 8 Dec')).toBeTruthy();
  await act(async () => fireEvent.click(row().getByRole('button', { name: 'Erase Coffee for good' })));
  const ask = within(screen.getByRole('group', { name: 'Erase Coffee for good?' }));
  expect(ask.getByText(/It removes everything logged for it, 2 days: 2 values, with its history/)).toBeTruthy();
  expect(ask.getByText('It happens in 7 days. Until then you can cancel it, or restore the metric.')).toBeTruthy();
  expect(ask.getByRole('button', { name: 'Export everything (JSON)' })).toBeTruthy();
  const erase = ask.getByRole('button', { name: 'Erase in 7 days' }) as HTMLButtonElement;
  const name = ask.getByRole('textbox', { name: 'Type Coffee to confirm' });
  expect(document.activeElement).toBe(name);
  expect(erase.disabled).toBe(true);
  fireEvent.change(name, { target: { value: 'coffee' } });
  expect(erase.disabled).toBe(true);
  fireEvent.change(name, { target: { value: 'Coffee' } });
  expect(erase.disabled).toBe(false);
  await act(async () => fireEvent.click(erase));

  expect(screen.queryByRole('group', { name: 'Erase Coffee for good?' })).toBeNull();
  expect(row().getByText('Erased on 15 Dec, unless you cancel it')).toBeTruthy();
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'Coffee will be erased on 15 Dec. You can cancel it until then.',
  );
  expect(DEFS!.deleted[0]?.eraseDueAt).not.toBeNull();
  expect(await repo.eraseDue(new Date(Date.now() + 6 * 86_400_000))).toEqual([]);

  await act(async () => fireEvent.click(row().getByRole('button', { name: 'Cancel the erase of Coffee' })));
  expect(row().getByText('Deleted 8 Dec')).toBeTruthy();
  expect((await repo.getDefinitions()).deleted[0]?.eraseDueAt).toBeNull();
  expect(row().getByRole('button', { name: 'Erase Coffee for good' })).toBeTruthy();
});

test('a metric with nothing logged says so; Cancel closes the question and nothing is asked for', async () => {
  putMetric(await repo.setDeleted(metricId('gym'), true));
  render(<DeletedMetrics />);
  const gym = within(document.getElementById('set-metric-' + metricId('gym'))!);
  await act(async () => fireEvent.click(gym.getByRole('button', { name: 'Erase Gym for good' })));
  expect(gym.getByText('Nothing was logged for it. It removes its history, goals and levels.')).toBeTruthy();
  fireEvent.click(gym.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('group')).toBeNull();
  expect((await repo.getDefinitions()).deleted.every((d) => d.eraseDueAt === null)).toBe(true);
});

test('what goes, in words: each count only when there is some', () => {
  expect(summaryText({ days: 3, values: 2, taps: 5 })).toMatch(
    /^It removes everything logged for it, 3 days: 2 values and 5 \+1 taps, with/,
  );
  expect(summaryText({ days: 1, values: 0, taps: 1 })).toMatch(
    /^It removes everything logged for it, 1 day: 1 \+1 tap, with/,
  );
});
