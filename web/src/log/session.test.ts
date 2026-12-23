// The open day's saving: a short wait after the last change, one save at a time, only what was touched sent, failures
// kept for Retry, the guard against an old list of metrics, deleting, and moving between days.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loggedDay, setDefinitions } from '../data';
import type { MemoryRepository } from '../repository/memory';
import type { Answer, LoggedDay, Repository } from '../repository/types';
import { logged, memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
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
const id = metricId;
const n = (value: number): Answer => ({ value });
/** A metric's typed number on a day, as the store holds it. */
const held = (day: string, key: string) => loggedDay(day)?.values[id(key)]?.value;

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 8, 12) }); // Tuesday 8 December, noon
  repo = memoryRepository();
  await repo.saveValues('2026-12-07', { [id('sleep')]: n(7) });
  seedStore({ log: await repo.getLog(), repository: repo });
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
});

test('a change is saved a moment after the last one, so quick changes make one save of only what was touched', async () => {
  const save = vi.spyOn(repo, 'saveValues');
  setValue(id('sleep'), n(7));
  expect(getDayState().status).toEqual({ kind: 'saving' });
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS / 2);
  setValue(id('sleep'), n(7.5));
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS - 1);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]).toEqual(['2026-12-08', { [id('sleep')]: n(7.5) }]);
  await vi.waitFor(() => expect(getDayState().status.kind).toBe('saved'));
  expect(getDayState()).toMatchObject({ dirty: false, retry: false, draft: {}, status: { day: '2026-12-08' } });
  expect(held('2026-12-08', 'sleep')).toBe(7.5);
  expect(Object.keys(loggedDay('2026-12-08')?.values ?? {})).toEqual([id('sleep')]);
});

test('one save at a time: a second save waits for the first, and a change made meanwhile is kept', async () => {
  let finish: (d: LoggedDay | null) => void = () => {};
  const save = vi
    .spyOn(repo as Repository, 'saveValues')
    .mockImplementationOnce(() => new Promise<LoggedDay | null>((resolve) => (finish = resolve)));
  setValue(id('sleep'), n(6));
  const first = flushSave();
  expect(isSaving()).toBe(true);
  setValue(id('sleep'), n(6.5));
  const second = flushSave();
  await vi.advanceTimersByTimeAsync(0);
  expect(save).toHaveBeenCalledTimes(1);
  finish(logged('2026-12-08', { sleep: 6 }));
  expect(await first).toBe(true);
  expect(await second).toBe(true);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]?.[1]).toEqual({ [id('sleep')]: n(6.5) });
  expect(isSaving()).toBe(false);
  expect(held('2026-12-08', 'sleep')).toBe(6.5);
});

test('a failed save keeps the changes, says why, and Retry saves them', async () => {
  vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(new Error("can't reach the tracker server"));
  setValue(id('gym'), n(1));
  expect(await flushSave()).toBe(false);
  expect(getDayState()).toMatchObject({
    dirty: true,
    retry: true,
    status: { kind: 'failed', message: "can't reach the tracker server" },
  });
  expect(getDayState().draft[id('gym')]).toEqual(n(1));
  expect(await flushSave()).toBe(true);
  expect(getDayState()).toMatchObject({ dirty: false, retry: false, status: { kind: 'saved' } });
  expect(held('2026-12-08', 'gym')).toBe(1);
});

test('a metric archived since the page loaded is refused, and nothing is saved', async () => {
  await repo.setArchived(id('coffee'), true);
  setValue(id('sleep'), n(8));
  setValue(id('coffee'), n(2));
  expect(await flushSave()).toBe(false);
  const status = getDayState().status;
  expect(status.kind === 'failed' && status.message).toContain('different list of metrics; reload it (F5)');
  expect(loggedDay('2026-12-08')).toBeUndefined();
  expect(await repo.getLog({ from: '2026-12-08' })).toEqual([]);
});

test('deleting a day asks first, cancels its pending save and empties it', async () => {
  loadDay('2026-12-07');
  const save = vi.spyOn(repo, 'saveValues');
  setValue(id('sleep'), n(6));
  await deleteDay();
  expect(confirm).toHaveBeenCalledWith('Delete everything logged for Monday, 7 December 2026?');
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 2);
  expect(save).not.toHaveBeenCalled();
  expect(await repo.getLog()).toEqual([]);
  expect(loggedDay('2026-12-07')).toBeUndefined();
  expect(getDayState()).toMatchObject({ day: '2026-12-07', dirty: false, draft: {}, status: { kind: 'deleted' } });
});

test('deleting a day keeps, in the store too, the value of a metric the Log no longer shows', async () => {
  await repo.saveValues('2026-12-07', { [id('coffee')]: n(2) });
  await repo.setArchived(id('coffee'), true);
  seedStore({ log: await repo.getLog(), repository: repo });
  setDefinitions(await repo.getDefinitions());
  loadDay('2026-12-07');
  await deleteDay();
  expect(held('2026-12-07', 'sleep')).toBeUndefined();
  expect(held('2026-12-07', 'coffee')).toBe(2);
});

test('saying no to deleting changes nothing; a delete that fails keeps the changes', async () => {
  loadDay('2026-12-07');
  confirm.mockReturnValueOnce(false);
  await deleteDay();
  expect(await repo.getLog()).toHaveLength(1);

  vi.spyOn(repo, 'deleteDay').mockRejectedValueOnce(new Error('busy'));
  setValue(id('sleep'), n(5));
  await deleteDay();
  expect(getDayState()).toMatchObject({ dirty: true, retry: true, status: { kind: 'deleteFailed', message: 'busy' } });
  expect(await repo.getLog()).toHaveLength(1);
});

test('moving to another day saves the open one first; any past day opens, a future one does not', async () => {
  setValue(id('coffee'), n(2));
  expect(await goDay('2026-12-07')).toBe(true);
  expect(held('2026-12-08', 'coffee')).toBe(2);
  expect(getDayState()).toMatchObject({ day: '2026-12-07', draft: {}, status: { kind: 'stored' } });
  await goDay('2027-01-01');
  expect(getDayState().day).toBe('2026-12-08');
  // No lower limit: the first day is each metric's own, and a day before it can still be logged (ADR 0015).
  await goDay('2000-01-01');
  expect(getDayState()).toMatchObject({ day: '2000-01-01', status: { kind: 'none' } });
  expect(directions).toEqual(['day-back', 'day-forward', 'day-back']);
});

test('when the open day cannot be saved, moving away asks; keeping the changes stays on the day', async () => {
  vi.spyOn(repo, 'saveValues').mockRejectedValue(new Error('offline'));
  setValue(id('sleep'), n(9));
  confirm.mockReturnValueOnce(false);
  expect(await goDay('2026-12-07')).toBe(false);
  expect(confirm).toHaveBeenCalledWith("Changes for Tuesday, 8 December 2026 couldn't be saved. Discard them?");
  expect(getDayState()).toMatchObject({ day: '2026-12-08', dirty: true });

  expect(await goDay('2026-12-07')).toBe(true); // this time they are thrown away
  expect(getDayState()).toMatchObject({ day: '2026-12-07', dirty: false });
  vi.mocked(repo.saveValues).mockRestore();
});

test('a new day opens by itself when the page stayed open on the old one with nothing unsaved', () => {
  newDayStarted('2026-12-08', '2026-12-09');
  expect(getDayState().day).toBe('2026-12-09');

  loadDay('2026-12-07');
  newDayStarted('2026-12-09', '2026-12-10');
  expect(getDayState().day).toBe('2026-12-07'); // another day was open

  loadDay('2026-12-10');
  setValue(id('sleep'), n(6));
  const loads = getDayState().loads;
  newDayStarted('2026-12-10', '2026-12-11');
  expect(getDayState()).toMatchObject({ day: '2026-12-10', loads }); // unsaved changes stay
});
