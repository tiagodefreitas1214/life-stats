// The open day's saving: a short wait after the last change, one save at a time, failures kept for Retry, the guard
// against an old list of metrics, deleting, and moving between days.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { entries, setConfig, setEntries, setRepository } from '../data';
import { DEFAULT_SETTINGS } from '../repository/fixtures';
import { SETTING_OPTIONS } from '../settings/options';
import { MemoryRepository } from '../repository/memory';
import type { Entry } from '../repository/types';
import { LOG_CONFIG } from './fixtures';
import {
  AUTOSAVE_MS,
  deleteDay,
  flushSave,
  getDayState,
  goDay,
  isSaving,
  loadDay,
  newDayStarted,
  setDayUi,
  setValue,
} from './session';

let repo: MemoryRepository;
const confirm = vi.fn<(question: string) => boolean>(() => true);
const directions: string[] = [];

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 8, 12) }); // Tuesday 8 December, noon
  repo = new MemoryRepository({ config: LOG_CONFIG, settings: DEFAULT_SETTINGS, settingOptions: SETTING_OPTIONS });
  await repo.saveDay('2026-12-07', { ...allBlank(), sleep: 7 });
  setRepository(repo);
  setConfig(LOG_CONFIG);
  setEntries(await repo.getDays());
  confirm.mockClear();
  confirm.mockReturnValue(true);
  directions.length = 0;
  setDayUi({
    confirm,
    present: (apply, direction) => {
      directions.push(direction);
      apply();
    },
  });
  loadDay('2026-12-08');
});

afterEach(async () => {
  await flushSave(); // nothing left running into the next test
  vi.useRealTimers();
});

function allBlank() {
  return Object.fromEntries(LOG_CONFIG.metrics.map((m) => [m.key, null]));
}

test('a change is saved a moment after the last one, so quick changes make one save', async () => {
  const save = vi.spyOn(repo, 'saveDay');
  setValue('sleep', 7);
  expect(getDayState().status).toEqual({ kind: 'saving' });
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS / 2);
  setValue('sleep', 7.5);
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS - 1);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]?.[1]).toMatchObject({ sleep: 7.5, gym: false, coffee: 0, happy: null });
  await vi.waitFor(() => expect(getDayState().status.kind).toBe('saved'));
  expect(getDayState()).toMatchObject({ dirty: false, retry: false, status: { day: '2026-12-08' } });
  expect(entries['2026-12-08']?.values.sleep).toBe(7.5);
});

test('one save at a time: a second save waits for the first', async () => {
  let finish: (e: Entry) => void = () => {};
  const save = vi
    .spyOn(repo, 'saveDay')
    .mockImplementationOnce(
      (day, values) => new Promise<Entry>((resolve) => (finish = () => resolve({ day, values }))),
    );
  setValue('sleep', 6);
  const first = flushSave();
  expect(isSaving()).toBe(true);
  setValue('sleep', 6.5);
  const second = flushSave();
  await vi.advanceTimersByTimeAsync(0);
  expect(save).toHaveBeenCalledTimes(1);
  finish({ day: '2026-12-08', values: {} });
  expect(await first).toBe(true);
  expect(await second).toBe(true);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]?.[1]).toMatchObject({ sleep: 6.5 });
  expect(isSaving()).toBe(false);
});

test('a failed save keeps the changes, says why, and Retry saves them', async () => {
  vi.spyOn(repo, 'saveDay').mockRejectedValueOnce(new Error("can't reach the tracker server"));
  setValue('gym', true);
  expect(await flushSave()).toBe(false);
  expect(getDayState()).toMatchObject({
    dirty: true,
    retry: true,
    status: { kind: 'failed', message: "can't reach the tracker server" },
  });
  expect(getDayState().draft.gym).toBe(true);
  expect(await flushSave()).toBe(true);
  expect(getDayState()).toMatchObject({ dirty: false, retry: false, status: { kind: 'saved' } });
  expect(entries['2026-12-08']?.values.gym).toBe(true);
});

test('a page holding an old list of metrics saves nothing, so it cannot blank a metric', async () => {
  repo.setConfig({ ...LOG_CONFIG, metrics: LOG_CONFIG.metrics.filter((m) => m.key !== 'coffee') });
  setValue('sleep', 8);
  expect(await flushSave()).toBe(false);
  const status = getDayState().status;
  expect(status.kind === 'failed' && status.message).toContain('different list of metrics');
  expect(entries['2026-12-08']).toBeUndefined();
});

test('deleting a day asks first, cancels its pending save and empties it', async () => {
  loadDay('2026-12-07');
  const save = vi.spyOn(repo, 'saveDay');
  setValue('sleep', 6);
  await deleteDay();
  expect(confirm).toHaveBeenCalledWith('Delete everything logged for Monday, 7 December 2026?');
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 2);
  expect(save).not.toHaveBeenCalled();
  expect(await repo.getDays()).toEqual([]);
  expect(entries['2026-12-07']).toBeUndefined();
  expect(getDayState()).toMatchObject({ day: '2026-12-07', dirty: false, status: { kind: 'deleted' } });
  expect(getDayState().draft).toMatchObject({ sleep: null, gym: false, coffee: 0 });
});

test('saying no to deleting changes nothing; a delete that fails keeps the changes', async () => {
  loadDay('2026-12-07');
  confirm.mockReturnValueOnce(false);
  await deleteDay();
  expect(await repo.getDays()).toHaveLength(1);

  vi.spyOn(repo, 'deleteDay').mockRejectedValueOnce(new Error('busy'));
  setValue('sleep', 5);
  await deleteDay();
  expect(getDayState()).toMatchObject({ dirty: true, retry: true, status: { kind: 'deleteFailed', message: 'busy' } });
  expect(await repo.getDays()).toHaveLength(1);
});

test('moving to another day saves the open one first and stays between the start date and today', async () => {
  setValue('coffee', 2);
  expect(await goDay('2026-12-07')).toBe(true);
  expect(entries['2026-12-08']?.values.coffee).toBe(2);
  expect(getDayState()).toMatchObject({ day: '2026-12-07', status: { kind: 'stored' } });
  expect(getDayState().draft.sleep).toBe(7);
  await goDay('2027-01-01');
  expect(getDayState().day).toBe('2026-12-08');
  expect(getDayState().draft.coffee).toBe(2);
  await goDay('2000-01-01');
  expect(getDayState().day).toBe('2026-11-01');
  expect(directions).toEqual(['day-back', 'day-forward', 'day-back']);
});

test('when the open day cannot be saved, moving away asks; keeping the changes stays on the day', async () => {
  vi.spyOn(repo, 'saveDay').mockRejectedValue(new Error('offline'));
  setValue('sleep', 9);
  confirm.mockReturnValueOnce(false);
  expect(await goDay('2026-12-07')).toBe(false);
  expect(confirm).toHaveBeenCalledWith("Changes for Tuesday, 8 December 2026 couldn't be saved. Discard them?");
  expect(getDayState()).toMatchObject({ day: '2026-12-08', dirty: true });

  expect(await goDay('2026-12-07')).toBe(true); // this time they are thrown away
  expect(getDayState()).toMatchObject({ day: '2026-12-07', dirty: false });
  vi.mocked(repo.saveDay).mockRestore();
});

test('a new day opens by itself when the page stayed open on the old one with nothing unsaved', () => {
  newDayStarted('2026-12-08', '2026-12-09');
  expect(getDayState().day).toBe('2026-12-09');

  loadDay('2026-12-07');
  newDayStarted('2026-12-09', '2026-12-10');
  expect(getDayState().day).toBe('2026-12-07'); // another day was open

  loadDay('2026-12-10');
  setValue('sleep', 6);
  const loads = getDayState().loads;
  newDayStarted('2026-12-10', '2026-12-11');
  expect(getDayState()).toMatchObject({ day: '2026-12-10', loads }); // unsaved changes stay
});
