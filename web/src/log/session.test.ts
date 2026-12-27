// The open day's writes: each answer at once, in the order made, one at a time, failures kept for Retry, the guard against
// an old list of metrics, deleting, and moving between days. And the open row: what it holds is stored only by "Done",
// and every other way of closing it says what wasn't.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loggedDay, setDefinitions } from '../data';
import { answer, ask, getQuestion } from '../parts/ask';
import type { MemoryRepository } from '../repository/memory';
import type { Answer, Cleared, LoggedDay, Repository } from '../repository/types';
import { logged, memoryRepository, seedStore, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import {
  changeRow,
  clearRow,
  closeRow,
  deleteDay,
  flushSave,
  getDayState,
  goDay,
  isDirty,
  isRowChanged,
  isSaving,
  keepRow,
  loadDay,
  newDayStarted,
  openRow,
  setDayUi,
  setValue,
  tapMetric,
  undoClear,
  type DayUi,
  type Unsaved,
} from './session';

let repo: MemoryRepository;
const asked = vi.fn<DayUi['ask']>();
const directions: string[] = [];
/** What the page was told: rows closed with a change, and answers cleared. */
const lost: Unsaved[] = [];
const cleared: [Cleared, string][] = [];
const id = metricId;
const n = (value: number): Answer => ({ value });
/** A metric's typed number on a day, as the store holds it. */
const held = (day: string, key: string) => loggedDay(day)?.values[id(key)]?.value;

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 8, 12) }); // Tuesday 8 December, noon
  repo = memoryRepository();
  await repo.saveValues('2026-12-07', { [id('sleep')]: n(7) });
  seedStore({ log: await repo.getLog(), repository: repo });
  asked.mockReset();
  asked.mockResolvedValue(true);
  directions.length = lost.length = cleared.length = 0;
  setDayUi({
    unsaved: (x) => void lost.push(x),
    cleared: (what, said) => void cleared.push([what, said]),
    ask: asked,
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

test('an answer is written at once, alone, and stays on its row until the store has it', async () => {
  const save = vi.spyOn(repo, 'saveValues');
  setValue(id('sleep'), n(7));
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]).toEqual(['2026-12-08', { [id('sleep')]: n(7) }]);
  expect(getDayState()).toMatchObject({ draft: { [id('sleep')]: n(7) }, status: { kind: 'saving' } });
  expect(isSaving()).toBe(true);
  expect(await flushSave()).toBe(true);
  expect(isSaving()).toBe(false);
  expect(getDayState()).toMatchObject({ writes: [], retry: false, draft: {}, last: id('sleep') });
  expect(getDayState().status).toMatchObject({ kind: 'saved', day: '2026-12-08' });
  expect(held('2026-12-08', 'sleep')).toBe(7);
  expect(Object.keys(loggedDay('2026-12-08')?.values ?? {})).toEqual([id('sleep')]);
});

test('one write at a time: while one is being written, only the last answer of a metric waits', async () => {
  let finish: (d: LoggedDay | null) => void = () => {};
  const save = vi
    .spyOn(repo as Repository, 'saveValues')
    .mockImplementationOnce(() => new Promise<LoggedDay | null>((resolve) => (finish = resolve)));
  setValue(id('sleep'), n(6));
  for (const v of [6.25, 6.5]) setValue(id('sleep'), n(v));
  setValue(id('gym'), n(1));
  await vi.advanceTimersByTimeAsync(0);
  expect(save).toHaveBeenCalledTimes(1);
  expect(getDayState().draft).toEqual({ [id('sleep')]: n(6.5), [id('gym')]: n(1) });
  finish(logged('2026-12-08', { sleep: 6 }));
  expect(await flushSave()).toBe(true);
  expect(save.mock.calls.map((c) => c[1])).toEqual([
    { [id('sleep')]: n(6) },
    { [id('sleep')]: n(6.5) },
    { [id('gym')]: n(1) },
  ]);
  expect(held('2026-12-08', 'sleep')).toBe(6.5);
});

test('a failed write keeps the answer, says why, and Retry writes it; a new answer takes its place', async () => {
  const save = vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(new Error('the disk is full'));
  setValue(id('gym'), n(1));
  await vi.waitFor(() => expect(getDayState().status.kind).toBe('failed'));
  expect(getDayState()).toMatchObject({ retry: true, status: { message: 'the disk is full' } });
  expect(getDayState().draft[id('gym')]).toEqual(n(1));
  expect(isDirty()).toBe(true);
  expect(await flushSave()).toBe(true);
  expect(getDayState()).toMatchObject({ writes: [], retry: false, status: { kind: 'saved' } });
  expect(held('2026-12-08', 'gym')).toBe(1);

  // A number the metric can't hold: the next one is written in its place, not after it.
  setValue(id('sleep'), n(99));
  await vi.waitFor(() => expect(getDayState().status.kind).toBe('failed'));
  setValue(id('sleep'), n(9));
  expect(await flushSave()).toBe(true);
  expect(save.mock.calls.at(-1)?.[1]).toEqual({ [id('sleep')]: n(9) });
  expect(held('2026-12-08', 'sleep')).toBe(9);
});

test('a metric archived since the page loaded is refused, and says so', async () => {
  await repo.setArchived(id('coffee'), true);
  setValue(id('coffee'), n(2));
  expect(await flushSave()).toBe(false);
  const status = getDayState().status;
  expect(status.kind === 'failed' && status.message).toContain('different list of metrics; reload it (F5)');
  expect(loggedDay('2026-12-08')).toBeUndefined();
  expect(await repo.getLog({ from: '2026-12-08' })).toEqual([]);
});

test('deleting a day asks first, drops what isn’t being written yet, and empties it', async () => {
  loadDay('2026-12-07');
  const save = vi.spyOn(repo, 'saveValues');
  setValue(id('sleep'), n(6)); // being written already
  setValue(id('gym'), n(1));
  await deleteDay();
  expect(asked.mock.calls[0]?.[0]).toMatchObject({ title: 'Delete this day?', action: 'Delete' });
  expect(save).toHaveBeenCalledTimes(1);
  expect(await repo.getLog()).toEqual([]);
  expect(loggedDay('2026-12-07')).toBeUndefined();
  expect(getDayState()).toMatchObject({ day: '2026-12-07', writes: [], draft: {}, status: { kind: 'deleted' } });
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
  asked.mockResolvedValueOnce(false);
  await deleteDay();
  expect(await repo.getLog()).toHaveLength(1);

  vi.spyOn(repo, 'deleteDay').mockRejectedValueOnce(new Error('busy'));
  vi.spyOn(repo, 'saveValues').mockRejectedValueOnce(new Error('the disk is full'));
  setValue(id('sleep'), n(5));
  await vi.waitFor(() => expect(getDayState().status.kind).toBe('failed'));
  await deleteDay();
  expect(getDayState()).toMatchObject({ retry: true, status: { kind: 'deleteFailed', message: 'busy' } });
  expect(getDayState().draft[id('sleep')]).toEqual(n(5));
  expect(await flushSave()).toBe(true);
  expect(held('2026-12-07', 'sleep')).toBe(5);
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
  await flushSave();
  asked.mockResolvedValueOnce(false);
  expect(await goDay('2026-12-07')).toBe(false);
  expect(asked).toHaveBeenCalledWith({
    title: 'Discard what isn’t saved?',
    text: 'Your answers for Tuesday, 8 December 2026 couldn’t be saved. If you open another day now, they are lost.',
    action: 'Discard',
    safe: 'Stay on this day',
  });
  expect(getDayState()).toMatchObject({ day: '2026-12-08', draft: { [id('sleep')]: n(9) } });

  expect(await goDay('2026-12-07')).toBe(true); // this time they are thrown away
  expect(getDayState()).toMatchObject({ day: '2026-12-07', writes: [], draft: {} });
  vi.mocked(repo.saveValues).mockRestore();
});

test('two quick presses ask once, and the first answer decides', async () => {
  vi.spyOn(repo, 'saveValues').mockRejectedValue(new Error('offline'));
  setValue(id('sleep'), n(9));
  await flushSave();
  setDayUi({ ask });
  const moves = [goDay('2026-12-07'), goDay('2026-12-06')];
  await vi.advanceTimersByTimeAsync(0);
  expect(getQuestion()?.title).toBe('Discard what isn’t saved?');
  answer(true);
  expect(await Promise.all(moves)).toEqual([true, false]);
  expect(getQuestion()).toBeNull();
  expect(getDayState()).toMatchObject({ day: '2026-12-07', writes: [] });
});

test('a move that was waiting to save when a question opened leaves the day as it is', async () => {
  let finish: (saved: LoggedDay | null) => void = () => {};
  vi.spyOn(repo as Repository, 'saveValues').mockImplementationOnce(
    () => new Promise<LoggedDay | null>((resolve) => (finish = resolve)),
  );
  loadDay('2026-12-07');
  setDayUi({ ask });
  setValue(id('gym'), n(1));
  const move = goDay('2026-12-08');
  const gone = deleteDay();
  expect(getQuestion()?.title).toBe('Delete this day?');
  finish(logged('2026-12-07', { sleep: 7, gym: 1 }));
  expect(await move).toBe(false);
  expect(getDayState().day).toBe('2026-12-07');
  answer(true);
  await gone;
  // The day asked about, and no other.
  expect(getDayState()).toMatchObject({ day: '2026-12-07', status: { kind: 'deleted' } });
  expect(held('2026-12-07', 'sleep')).toBeUndefined();
});

test('an answer given once another day is open does nothing', async () => {
  loadDay('2026-12-07');
  let say: (yes: boolean) => void = () => {};
  asked.mockImplementationOnce(() => new Promise((resolve) => (say = resolve)));
  const gone = deleteDay();
  loadDay('2026-12-08');
  say(true);
  await gone;
  expect(held('2026-12-07', 'sleep')).toBe(7);
  expect(getDayState().day).toBe('2026-12-08');
});

test('a new day opens by itself when the page stayed open on the old one with nothing left to store', async () => {
  newDayStarted('2026-12-08', '2026-12-09');
  expect(getDayState().day).toBe('2026-12-09');

  loadDay('2026-12-07');
  newDayStarted('2026-12-09', '2026-12-10');
  expect(getDayState().day).toBe('2026-12-07'); // another day was open

  loadDay('2026-12-10');
  setValue(id('sleep'), n(6));
  const { loads } = getDayState();
  newDayStarted('2026-12-10', '2026-12-11');
  expect(getDayState()).toMatchObject({ day: '2026-12-10', loads }); // still being written
  await flushSave();

  // A number typed at midnight and not kept yet stays, with its row; one only open doesn't hold the day.
  openRow(id('sleep'));
  changeRow(n(7));
  newDayStarted('2026-12-10', '2026-12-11');
  expect(getDayState()).toMatchObject({ day: '2026-12-10', loads, row: { metric: id('sleep'), change: n(7) } });
  closeRow();
  openRow(id('sleep'));
  newDayStarted('2026-12-10', '2026-12-11');
  expect(getDayState()).toMatchObject({ day: '2026-12-11', row: null });
});

describe('an open row', () => {
  const sleep = id('sleep');
  const row = () => getDayState().row;

  test('what it holds is only shown: nothing is written, and leaving the page asks first', async () => {
    const save = vi.spyOn(repo, 'saveValues');
    openRow(sleep);
    expect([isRowChanged(), isDirty()]).toEqual([false, false]);
    for (const v of [6, 6.5, 7]) changeRow(n(v));
    expect(row()).toEqual({ metric: sleep, change: n(7) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await flushSave()).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect([isRowChanged(), isDirty(), getDayState().draft]).toEqual([true, false, {}]);
  });

  test('Done stores it and closes; with nothing in it, it only closes', async () => {
    openRow(sleep);
    changeRow(n(7.5));
    keepRow();
    expect(row()).toBeNull();
    await flushSave();
    expect(held('2026-12-08', 'sleep')).toBe(7.5);
    openRow(id('screen'));
    keepRow();
    expect(row()).toBeNull();
    await flushSave();
    expect(Object.keys(loggedDay('2026-12-08')!.values)).toEqual([sleep]);
    expect(lost).toEqual([]);
  });

  test('Done keeps a default, or the last value, for the day; closing doesn’t', async () => {
    await repo.saveValues('2026-12-07', { [id('screen')]: n(3.75) });
    seedStore({
      define: (rows) => void (versionOf(rows, 'screen').when_blank = 'last'),
      log: await repo.getLog(),
      repository: repo,
    });
    loadDay('2026-12-08');
    for (const key of ['screen', 'coffee', 'anger']) {
      openRow(id(key));
      closeRow();
    }
    await flushSave();
    expect(loggedDay('2026-12-08')).toBeUndefined();
    for (const key of ['screen', 'coffee', 'anger']) {
      openRow(id(key));
      keepRow();
    }
    await flushSave();
    expect([held('2026-12-08', 'screen'), held('2026-12-08', 'coffee')]).toEqual([3.75, 0]);
    expect(loggedDay('2026-12-08')?.values[id('anger')]?.level_id).toBeTruthy();
    expect(lost).toEqual([]);
  });

  // Every way out but Done: what each does, and the day or the row it leaves open.
  const WAYS: [string, () => unknown][] = [
    ['closing it', closeRow],
    ['opening another row', () => openRow(id('coffee'))],
    ['going to another day', () => goDay('2026-12-07')],
  ];
  for (const [way, leave] of WAYS) {
    test(`${way} with a change stores nothing and says what wasn’t; with none it says nothing`, async () => {
      openRow(sleep);
      changeRow(n(6.25));
      await leave();
      expect(row()?.metric).not.toBe(sleep);
      expect(lost).toEqual([{ day: '2026-12-08', metric: sleep, answer: n(6.25), said: '6.25 h' }]);
      await flushSave();
      expect(held('2026-12-08', 'sleep')).toBeUndefined();
      expect(isRowChanged()).toBe(false);

      closeRow();
      await goDay('2026-12-08');
      lost.length = 0;
      openRow(sleep);
      await leave();
      expect(lost).toEqual([]);
    });
  }

  test('a number moved back to what is stored, or to the default shown, is no change; an emptied one is', async () => {
    setValue(sleep, n(7));
    await flushSave();
    openRow(sleep);
    changeRow(n(8));
    changeRow(n(7));
    expect(isRowChanged()).toBe(false);
    openRow(id('coffee')); // 0 when nothing is logged
    changeRow(n(1));
    changeRow(n(0));
    closeRow();
    openRow(id('screen'));
    changeRow(n(1));
    changeRow(null); // emptied again, with nothing stored
    closeRow();
    expect(lost).toEqual([]);
    openRow(sleep);
    changeRow(null);
    closeRow();
    expect(lost).toEqual([{ day: '2026-12-08', metric: sleep, answer: null, said: '7 h' }]);
  });

  test('a change put back in the row is still not stored, and Done stores it', async () => {
    openRow(sleep, n(6.25));
    expect(row()).toEqual({ metric: sleep, change: n(6.25) });
    openRow(sleep); // open already: it keeps what it holds
    expect(row()).toEqual({ metric: sleep, change: n(6.25) });
    await flushSave();
    expect(loggedDay('2026-12-08')).toBeUndefined();
    keepRow();
    await flushSave();
    expect(held('2026-12-08', 'sleep')).toBe(6.25);
  });

  test('Clear takes back what is stored at once, whatever the row holds, and its Undo brings it back', async () => {
    loadDay('2026-12-07');
    openRow(sleep);
    changeRow(n(5));
    clearRow();
    expect(row()).toBeNull();
    expect(getDayState().draft).toEqual({ [sleep]: null });
    await flushSave();
    expect(loggedDay('2026-12-07')).toBeUndefined();
    expect(lost).toEqual([]);
    expect(cleared).toHaveLength(1);
    expect(cleared[0]![1]).toBe('7 h');
    await goDay('2026-12-08'); // its day may not be the open one any more
    await undoClear(cleared[0]![0]);
    expect(held('2026-12-07', 'sleep')).toBe(7);
    await expect(undoClear(cleared[0]![0])).rejects.toThrow('another answer');
  });

  test('Done on a stored number that was emptied is a Clear, with its Undo', async () => {
    loadDay('2026-12-07');
    openRow(sleep);
    changeRow(null);
    keepRow();
    await flushSave();
    expect(loggedDay('2026-12-07')).toBeUndefined();
    expect(cleared.map(([, said]) => said)).toEqual(['7 h']);
  });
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
    for (const name of ['saveValues', 'tap', 'clearValue', 'undoClear'] as const) {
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

  /** The metric's rows as stored, oldest first: what each adds and when it was made, deleted ones left out. */
  const rows = () =>
    (repo.rows().get('metric_increments') ?? [])
      .filter((r) => r.deleted_at === null)
      .map((r) => [r.amount, r.created_at]);

  test('quick taps, a total and another metric are written in the order made, one at a time', async () => {
    for (let i = 0; i < 10; i++) tapMetric(id('coffee'));
    setValue(id('sleep'), n(7));
    for (let i = 0; i < 10; i++) tapMetric(id('coffee'));
    expect(isDirty()).toBe(true);
    expect(await flushSave()).toBe(true);
    expect(total('2026-12-08')).toBe(20);
    expect(held('2026-12-08', 'sleep')).toBe(7);
    expect(most).toBe(1);
    expect(getDayState()).toMatchObject({ draft: {}, writes: [], status: { kind: 'saved' } });
    // A total kept just before a tap is written before it.
    setValue(id('coffee'), n(5));
    tapMetric(id('coffee'));
    expect(getDayState().writes.map((w) => w.kind)).toEqual(['set', 'tap']);
    await flushSave();
    expect(total('2026-12-08')).toBe(6);
  });

  test('quick taps, a correction, more taps, and one too many taken back: the taps that stay keep their times', async () => {
    for (let i = 0; i < 3; i++) tapMetric(id('coffee'));
    openRow(id('coffee'));
    changeRow(n(7));
    keepRow();
    for (let i = 0; i < 4; i++) tapMetric(id('coffee'));
    await flushSave();
    const all = rows();
    expect(all.map(([amount]) => amount)).toEqual([1, 1, 1, 4, 1, 1, 1, 1]);
    // The total, −, Done.
    openRow(id('coffee'));
    changeRow(n(10));
    keepRow();
    await flushSave();
    expect(total('2026-12-08')).toBe(10);
    expect(rows()).toEqual(all.slice(0, -1));
  });

  test('Done on a total never touched stores its 0; every tap taken back leaves the day with nothing logged', async () => {
    openRow(id('coffee'));
    keepRow();
    await flushSave();
    expect(rows().map(([amount]) => amount)).toEqual([0]);
    clearRow(); // no row open: nothing happens
    openRow(id('coffee'));
    clearRow();
    tapMetric(id('coffee'));
    tapMetric(id('coffee'));
    await flushSave();
    expect(total('2026-12-08')).toBe(2);
    openRow(id('coffee'));
    changeRow(n(0));
    keepRow();
    await flushSave();
    expect(loggedDay('2026-12-08')).toBeUndefined();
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
    asked.mockResolvedValueOnce(false);
    expect(await goDay('2026-12-07')).toBe(false);
    expect(getDayState()).toMatchObject({ day: '2026-12-08', writes: [{ kind: 'tap' }] });
    expect(await goDay('2026-12-07')).toBe(true);
    expect(getDayState()).toMatchObject({ day: '2026-12-07', writes: [], draft: {} });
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
