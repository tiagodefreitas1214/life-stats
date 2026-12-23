// The open day's saving: a short wait after the last change, one save at a time, only what was touched sent, failures
// kept for Retry, the guard against an old list of metrics, deleting, and moving between days.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loggedDay, setDefinitions } from '../data';
import type { MemoryRepository } from '../repository/memory';
import type { Answer, LoggedDay, Repository } from '../repository/types';
import { logged, memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import {
  AUTOSAVE_MS,
  deleteDay,
  flushSave,
  getDayState,
  goDay,
  isDirty,
  isSaving,
  loadDay,
  newDayStarted,
  setDayUi,
  setTotal,
  setValue,
  tapMetric,
  undoTapMetric,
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

describe('a metric counted with +1', () => {
  const plusOne = (rows: EditableRows) =>
    Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 });
  /** The day's Coffee as the store reads it: its taps and corrections summed. */
  const total = (day: string) => (loggedDay(day)?.taps[id('coffee')] ?? []).reduce((s, t) => s + t.amount, 0);
  /** How many writes ran at once, at most. */
  let most = 0;

  beforeEach(() => {
    repo = memoryRepository(undefined, [], plusOne);
    seedStore({ define: plusOne, repository: repo });
    most = 0;
    let running = 0;
    for (const name of ['saveValues', 'tap', 'undoTap'] as const) {
      const real = repo[name].bind(repo) as (...a: unknown[]) => Promise<unknown>;
      (repo as unknown as Record<string, unknown>)[name] = async (...a: unknown[]) => {
        most = Math.max(most, ++running);
        try {
          return await real(...a);
        } finally {
          running--;
        }
      };
    }
    loadDay('2026-12-08');
  });

  test('taps, Undo +1 and a typed total are written in the order made, one at a time, never beside a save', async () => {
    for (let i = 0; i < 10; i++) tapMetric(id('coffee'));
    setValue(id('sleep'), n(7));
    void flushSave();
    for (let i = 0; i < 10; i++) tapMetric(id('coffee'));
    expect(isDirty()).toBe(true);
    expect(await flushSave()).toBe(true);
    expect(total('2026-12-08')).toBe(20);
    expect(held('2026-12-08', 'sleep')).toBe(7);
    expect(most).toBe(1);
    expect(getDayState()).toMatchObject({ draft: {}, writes: [], typing: {}, status: { kind: 'saved' } });
    // A total typed just before a tap is written before it; Undo +1 then takes back only that tap.
    setTotal(id('coffee'), n(5));
    tapMetric(id('coffee'));
    expect(getDayState().writes.map((w) => w.kind)).toEqual(['set', 'tap']);
    await flushSave();
    expect(total('2026-12-08')).toBe(6);
    undoTapMetric(id('coffee'));
    undoTapMetric(id('coffee')); // nothing left to take back: the correction stands
    await flushSave();
    expect(total('2026-12-08')).toBe(5);
    expect(getDayState().draft).toEqual({});
  });

  test('a total typed waits until the typing stops, and is one correction', async () => {
    const save = vi.spyOn(repo, 'saveValues');
    setTotal(id('coffee'), n(1));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS / 2);
    setTotal(id('coffee'), n(12));
    expect(getDayState().typing).toEqual({ [id('coffee')]: n(12) });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    await vi.waitFor(() => expect(getDayState().status.kind).toBe('saved'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]).toEqual(['2026-12-08', { [id('coffee')]: n(12) }]);
    expect(total('2026-12-08')).toBe(12);
  });

  test('a write that fails waits with the ones after it, says why, and Retry writes them in order', async () => {
    const real = repo.tap;
    let fail = true;
    repo.tap = (day, metric) => {
      if (!fail) return real(day, metric);
      fail = false;
      return Promise.reject(new Error('the disk is full'));
    };
    tapMetric(id('coffee'));
    tapMetric(id('coffee'));
    await vi.waitFor(() => expect(getDayState().status.kind).toBe('failed'));
    expect(getDayState()).toMatchObject({ retry: true, status: { message: 'the disk is full' } });
    expect(getDayState().writes).toHaveLength(2);
    expect(isDirty()).toBe(true);
    expect(await flushSave()).toBe(true);
    expect(total('2026-12-08')).toBe(2);
    expect(getDayState()).toMatchObject({ retry: false, writes: [], status: { kind: 'saved' } });
  });

  test('leaving a day whose taps could not be written asks, and dropping them leaves the next day clean', async () => {
    repo.tap = () => Promise.reject(new Error('the disk is full'));
    tapMetric(id('coffee'));
    await vi.waitFor(() => expect(getDayState().status.kind).toBe('failed'));
    confirm.mockReturnValueOnce(false);
    expect(await goDay('2026-12-07')).toBe(false);
    expect(getDayState()).toMatchObject({ day: '2026-12-08', writes: [{ kind: 'tap' }] });
    expect(await goDay('2026-12-07')).toBe(true);
    expect(getDayState()).toMatchObject({ day: '2026-12-07', writes: [], typing: {} });
    expect(isDirty()).toBe(false);
    expect(loggedDay('2026-12-08')).toBeUndefined();
  });

  test('deleting the day drops the taps not written yet', async () => {
    let finish: () => void = () => {};
    const real = repo.tap;
    repo.tap = async (day, metric) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return real(day, metric);
    };
    tapMetric(id('coffee'));
    tapMetric(id('coffee'));
    tapMetric(id('coffee'));
    const deleting = deleteDay();
    await vi.advanceTimersByTimeAsync(0);
    finish(); // the tap being written finishes; the two after it never start
    await deleting;
    expect(getDayState().writes).toEqual([]);
    expect(await repo.getLog({ from: '2026-12-08' })).toEqual([]);
    expect(loggedDay('2026-12-08')).toBeUndefined();
  });
});
