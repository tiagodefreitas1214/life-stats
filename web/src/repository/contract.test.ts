// What every Repository must do, run on each of them: the fake and LocalRepository (on SQLite WASM in memory, with the
// test config written into it as the data model's rows). Each test starts from an empty log and default settings,
// cleared through the repository itself. Both give a test config's metric the id metricId derives from its key; after
// each test, the fake's rows must pass checkRows and LocalRepository's database checkModel.
//
// The suite lives in this test file, not in a helper module: on Windows, a helper that imports vitest gets a second
// copy of it when the terminal's path starts with a lowercase "c:" (as VS Code's does), and its tests never register.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { versionOn } from '../metrics/defs';
import { readDay } from '../metrics/reading';
import type { MetricVersionRow } from '../model/types';
import { SETTING_OPTIONS } from '../settings/options';
import { TEST_DEFS, TEST_METRICS, TEST_START } from '../testing/definitions';
import { DEFAULT_SETTINGS } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { draftOf } from './edit';
import { bySkip } from './rules';
import type { Answer, EventDraft, LoggedDay, Repository, Skip } from './types';

type AnswerParts = Partial<Omit<MetricVersionRow, 'id' | 'metric_id' | 'valid_from'>>;

/** A metric changed from a day, through the editor's method: these fields of its answer, the rest as they are. */
async function newVersion(repo: Repository, metric: string, from: string, parts: AnswerParts) {
  const def = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === metric);
  if (!def) throw new Error('no metric ' + metric);
  const draft = draftOf(def);
  await repo.editMetric(metric, { ...draft, answer: { ...draft.answer, ...parts } }, { from });
}

const day = (n: number) => '2026-01-' + String(n).padStart(2, '0');
const draft = (d: Partial<EventDraft> = {}): EventDraft => ({ day: day(5), title: 'Moved', text: '', tags: [], ...d });
/** A test metric's id, by its key. */
const id = metricId;
const START = TEST_START;
/** A day after the metrics' first one, from which one can be measured another way. */
const LATER = '2026-12-20';
const n = (value: number): Answer => ({ value });

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the Repository contract', () => {
    let subject: Subject;
    let repo: Repository;
    /** A level of the test metrics' anger, by its name. */
    let anger: (level: string) => Answer;
    /** A day's typed number for a metric. */
    const held = (d: LoggedDay | null | undefined, key: string) => d?.values[id(key)]?.value;
    /** The day's total of a metric as the readings show it. */
    const reads = async (on: string, key: string) => {
      const def = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === id(key));
      const [logged] = await repo.getLog({ from: on, to: on });
      if (!def) throw new Error('no metric ' + key);
      return readDay(def, on, logged && { value: logged.values[id(key)], taps: logged.taps[id(key)] }, '2026-12-31')
        .value;
    };

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      const levels = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === id('anger'))?.levels ?? [];
      anger = (level) => ({ level: levels.find((l) => l.name === level)?.id ?? 'no-such-level' });
      for (const e of await repo.getLog()) await repo.deleteDay(e.day);
      for (const ev of await repo.listEvents()) await repo.deleteEvent(ev.id);
      for (const s of await repo.listSkipped())
        await (s.metric === null ? repo.unskipDay(s.day) : repo.unskip(s.day, s.metric));
      await repo.saveSettings(DEFAULT_SETTINGS);
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });

    test('the definitions are the ones in use: every metric with its version, levels and goal', async () => {
      const defs = await repo.getDefinitions();
      expect(defs.metrics.map((m) => m.metric.name)).toEqual(TEST_METRICS.map((m) => m.metric.name));
      expect(defs.metrics.map((m) => m.metric.id)).toEqual(TEST_METRICS.map((m) => id(m.key)));
      // The test's categories, then "Other", which every database has, with no name of its own.
      expect(defs.categories.map((c) => c.name)).toEqual([...(TEST_DEFS.categories ?? []).map(([, name]) => name), '']);
      expect(defs.categories.at(-1)?.key).toBe('other');
      for (const m of defs.metrics) expect(m.versions.map((v) => v.valid_from)).toEqual([START]);
      const angerDef = defs.metrics.find((m) => m.metric.id === id('anger'));
      expect(angerDef?.levels.map((l) => l.name)).toEqual(['None', 'Low', 'Moderate', 'High']);
      expect(defs.metrics.find((m) => m.metric.id === id('gym'))?.goals).toHaveLength(1);
    });

    test('a setting is saved, and every setting comes back', async () => {
      const saved = await repo.saveSettings({ palette: 'green-amber' });
      expect(saved).toEqual({ ...DEFAULT_SETTINGS, palette: 'green-amber' });
      expect(await repo.getSettings()).toEqual(saved);
    });

    test('a setting that does not exist, or a value it does not accept, is refused', async () => {
      await expect(repo.saveSettings({ colour: 'red' })).rejects.toThrow('unknown setting: colour');
      await expect(repo.saveSettings({ palette: 'neon' })).rejects.toThrow(
        'palette must be one of: ' + SETTING_OPTIONS.palette?.join(', '),
      );
      expect(await repo.getSettings()).toEqual(DEFAULT_SETTINGS);
    });

    test('saved values come back as stored, each under the version of its day, a level by its id', async () => {
      const defs = await repo.getDefinitions();
      const version = (key: string) => defs.metrics.find((m) => m.metric.id === id(key))?.versions[0]?.id;
      const saved = await repo.saveValues(day(2), {
        [id('sleep')]: n(7.5),
        [id('gym')]: n(1),
        [id('happy')]: n(6.5),
        [id('anger')]: anger('Low'),
      });
      expect(saved?.day).toBe(day(2));
      expect(saved?.values).toEqual({
        [id('sleep')]: { value: 7.5, level_id: null, version_id: version('sleep') },
        [id('gym')]: { value: 1, level_id: null, version_id: version('gym') },
        [id('happy')]: { value: 6.5, level_id: null, version_id: version('happy') },
        [id('anger')]: {
          value: null,
          level_id: (anger('Low') as { level: string }).level,
          version_id: version('anger'),
        },
      });
      expect(saved?.taps).toEqual({});
      expect(typeof saved?.createdAt).toBe('string');
      expect(await repo.getLog()).toEqual([saved]);
    });

    test('only the metrics named change: no other metric gets a row, a default never does', async () => {
      // Coffee shows 0 on a day with nothing logged, and anger "None": neither is stored.
      const saved = await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      expect(Object.keys(saved?.values ?? {})).toEqual([id('sleep')]);
      await repo.saveValues(day(2), { [id('gym')]: n(0) });
      const [stored] = await repo.getLog();
      expect(Object.keys(stored?.values ?? {}).sort()).toEqual([id('gym'), id('sleep')].sort());
      expect(held(stored, 'sleep')).toBe(7);
    });

    test('saving a value again changes it and keeps when the day was first saved', async () => {
      const first = await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      const again = await repo.saveValues(day(2), { [id('sleep')]: n(8) });
      expect(held(again, 'sleep')).toBe(8);
      expect(again?.createdAt).toBe(first?.createdAt);
      expect(await repo.getLog()).toHaveLength(1);
    });

    test('a value no one touched keeps its own version; a changed one takes the version of its day', async () => {
      const on = '2026-11-12';
      await repo.saveValues(on, { [id('sleep')]: n(7) });
      const [before] = await repo.getLog();
      const old = before?.values[id('sleep')]?.version_id;
      // Optional from 10 November, and up to 12 h on every version that measures in hours.
      await newVersion(repo, id('sleep'), '2026-11-10', { required: 0, max: 12 });
      const sleep = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === id('sleep'))!;
      const later = versionOn(sleep, on)?.id;
      expect(later).not.toBe(old);

      await repo.saveValues(on, { [id('gym')]: n(1) });
      expect((await repo.getLog())[0]?.values[id('sleep')]?.version_id).toBe(old);
      // Checked against the version of its day: this one goes up to 12.
      await expect(repo.saveValues(on, { [id('sleep')]: n(13) })).rejects.toThrow('Sleep must be between 0 and 12');
      await repo.saveValues(on, { [id('sleep')]: n(8) });
      expect((await repo.getLog())[0]?.values[id('sleep')]).toEqual({ value: 8, level_id: null, version_id: later });
    });

    test('a metric the page does not know, or one archived since it loaded, is refused, and nothing is saved', async () => {
      const reload =
        'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved';
      await expect(repo.saveValues(day(2), { [id('sleep')]: n(7), 'no-such-metric': n(1) })).rejects.toThrow(reload);
      await repo.setArchived(id('coffee'), true);
      await expect(repo.saveValues(day(2), { [id('sleep')]: n(7), [id('coffee')]: n(1) })).rejects.toThrow(reload);
      expect(await repo.getLog()).toEqual([]);
    });

    test('each value is checked against its version, and a refused one leaves the day as it was', async () => {
      await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      const before = await repo.getLog();
      const refused = async (key: string, answer: Answer, message: string) =>
        expect(repo.saveValues(day(2), { [id('sleep')]: n(9), [id(key)]: answer })).rejects.toThrow(message);
      await refused('sleep', n(25), 'Sleep must be between 0 and 24');
      await refused('gym', n(2), 'Gym must be yes or no');
      await refused('happy', n(6.125), 'Happiness must go in steps of 0.25');
      await refused('anger', n(1), 'Anger must be one of its levels');
      await refused('anger', { level: 'no-such-level' }, 'Anger must be one of its levels');
      await refused('coffee', n(2.5), 'Coffee must be a whole number');
      await expect(repo.saveValues(day(2), { [id('sleep')]: 'seven' as never })).rejects.toThrow(
        'each answer is a number, a level or null',
      );
      expect(await repo.getLog()).toEqual(before);
    });

    test('clearing a value deletes it; a day left with nothing is gone', async () => {
      await repo.saveValues(day(2), { [id('sleep')]: n(7), [id('anger')]: anger('High') });
      const left = await repo.saveValues(day(2), { [id('sleep')]: null });
      expect(Object.keys(left?.values ?? {})).toEqual([id('anger')]);
      expect(await repo.saveValues(day(2), { [id('anger')]: null })).toBeNull();
      expect(await repo.getLog()).toEqual([]);
      // Saved again, the value comes back.
      expect(held(await repo.saveValues(day(2), { [id('sleep')]: n(6) }), 'sleep')).toBe(6);
    });

    test('a +1 metric’s answer is the day’s total: the difference is one more row, and its taps stay', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1 });
      await repo.saveValues(day(2), { [id('coffee')]: n(3) });
      await repo.saveValues(day(2), { [id('coffee')]: n(5) });
      expect(await reads(day(2), 'coffee')).toBe(5);
      const [once] = await repo.getLog();
      await repo.saveValues(day(2), { [id('coffee')]: n(5) }); // unchanged: nothing written
      expect(await repo.getLog()).toEqual([once]);
      // A save of another metric leaves the taps alone.
      await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      expect(await reads(day(2), 'coffee')).toBe(5);
      await repo.saveValues(day(2), { [id('coffee')]: n(1) });
      expect(await reads(day(2), 'coffee')).toBe(1);
      await repo.saveValues(day(2), { [id('coffee')]: null });
      expect((await repo.getLog())[0]?.taps).toEqual({});
    });

    test('3 taps, then a typed 5, then +1 again: the day shows 5, and the taps are not added back', async () => {
      const plusOne: AnswerParts = { input: 'increment', increment: 1 };
      await newVersion(repo, id('coffee'), START, plusOne);
      await repo.saveValues(day(2), { [id('coffee')]: n(3) });
      await newVersion(repo, id('coffee'), START, { input: 'value' });
      expect(await reads(day(2), 'coffee')).toBe(3); // the taps still add up under a typed version of the same unit
      await repo.saveValues(day(2), { [id('coffee')]: n(5) });
      expect((await repo.getLog())[0]?.taps).toEqual({});
      await newVersion(repo, id('coffee'), START, plusOne);
      expect(await reads(day(2), 'coffee')).toBe(5);
      await repo.saveValues(day(2), { [id('coffee')]: n(6) }); // one more tap adds to the typed 5
      expect(await reads(day(2), 'coffee')).toBe(6);
      expect((await repo.getLog())[0]?.values[id('coffee')]?.value).toBe(5);
    });

    test('20 taps add 20, each its own +1 row under the version in force', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1, max: null });
      for (let i = 0; i < 20; i++) await repo.tap(day(2), id('coffee'));
      expect(await reads(day(2), 'coffee')).toBe(20);
      const [logged] = await repo.getLog();
      expect(logged?.taps[id('coffee')]).toEqual([{ amount: 20, version_id: expect.any(String) as string }]);
      const rows = (await subject.logged()).filter((r) => r.metric_id === id('coffee'));
      expect(rows.map((r) => [r.amount, r.source])).toEqual(Array.from({ length: 20 }, () => [1, 'plus_one']));
      // Another metric's save between taps changes neither.
      await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      await repo.tap(day(2), id('coffee'));
      expect(await reads(day(2), 'coffee')).toBe(21);
      expect(held((await repo.getLog())[0], 'sleep')).toBe(7);
    });

    /** Coffee's live rows on a day, oldest first: what each adds, whether a tap or a correction, and when it was made. */
    const cups = async (on = day(2)) =>
      (await subject.logged())
        .filter((r) => r.metric_id === id('coffee') && r.day === on && r.deleted_at === null)
        .sort((a, b) => (a.created_at! < b.created_at! ? -1 : 1))
        .map((r) => [r.amount, r.source, r.created_at]);

    test('a total that is what is left without the newest taps takes those back, and the others keep their times', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1, max: null });
      for (let i = 0; i < 5; i++) await repo.tap(day(2), id('coffee'));
      const five = await cups();
      await repo.saveValues(day(2), { [id('coffee')]: n(3) });
      expect(await reads(day(2), 'coffee')).toBe(3);
      expect(await cups()).toEqual(five.slice(0, 3));
      // Taken back, not erased: kept as deleted, like every row the page removes.
      expect((await subject.logged()).filter((r) => r.metric_id === id('coffee'))).toHaveLength(5);
      // Every tap taken back leaves the day as if nothing had been logged, not a 0.
      await repo.saveValues(day(2), { [id('coffee')]: n(0) });
      expect(await repo.getLog()).toEqual([]);
    });

    test('quick taps, a correction, more taps: only the taps after the correction are taken back, any other total corrects', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1, max: null });
      for (let i = 0; i < 3; i++) await repo.tap(day(2), id('coffee'));
      await repo.saveValues(day(2), { [id('coffee')]: n(5) });
      for (let i = 0; i < 2; i++) await repo.tap(day(2), id('coffee'));
      const all = await cups();
      expect(all.map(([amount, source]) => [amount, source])).toEqual([
        [1, 'plus_one'],
        [1, 'plus_one'],
        [1, 'plus_one'],
        [2, 'manual'],
        [1, 'plus_one'],
        [1, 'plus_one'],
      ]);
      await repo.saveValues(day(2), { [id('coffee')]: n(6) });
      expect(await cups()).toEqual(all.slice(0, 5));
      await repo.saveValues(day(2), { [id('coffee')]: n(5) });
      expect(await cups()).toEqual(all.slice(0, 4));
      // The correction said 5, so 4 is another correction: nothing before it is touched.
      await repo.saveValues(day(2), { [id('coffee')]: n(4) });
      expect(await reads(day(2), 'coffee')).toBe(4);
      const last = await cups();
      expect(last.slice(0, 4)).toEqual(all.slice(0, 4));
      expect(last[4]?.slice(0, 2)).toEqual([-1, 'manual']);
    });

    test('taps of different sizes are taken back by what each added; a total between two of them is a correction', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 0.1, decimals: 2, max: null });
      await repo.tap(LATER, id('coffee'));
      await repo.tap(LATER, id('coffee'));
      // The step changes that same day: the taps before it stay what they were.
      await newVersion(repo, id('coffee'), LATER, { increment: 0.25 });
      await repo.tap(LATER, id('coffee'));
      const all = await cups(LATER);
      expect(all.map(([amount]) => amount)).toEqual([0.1, 0.1, 0.25]);
      await repo.saveValues(LATER, { [id('coffee')]: n(0.1) }); // 0.45 less 0.25 and 0.1
      expect(await cups(LATER)).toEqual(all.slice(0, 1));
      await repo.tap(LATER, id('coffee')); // 0.35
      await repo.saveValues(LATER, { [id('coffee')]: n(0.2) });
      expect(await reads(LATER, 'coffee')).toBeCloseTo(0.2, 9);
      expect((await cups(LATER)).map(([amount, source]) => [amount, source])).toEqual([
        [0.1, 'plus_one'],
        [0.25, 'plus_one'],
        [-0.15, 'manual'],
      ]);
    });

    test('Clear and its Undo: the same rows come back, each tap with its time and each value with its own version', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1 });
      for (let i = 0; i < 3; i++) await repo.tap(LATER, id('coffee'));
      await repo.saveValues(LATER, { [id('coffee')]: n(5), [id('sleep')]: n(7), [id('anger')]: anger('Low') });
      await repo.tap(LATER, id('coffee'));
      await repo.saveValues(LATER, { [id('coffee')]: n(5) }); // one tap taken back: it isn't Clear's to bring back
      // Asked in another way since: Clear and Undo never move the night to the new version.
      await newVersion(repo, id('sleep'), LATER, { required: 0, max: 12 });
      const before = await subject.logged();
      const [log] = await repo.getLog();
      for (const key of ['coffee', 'sleep', 'anger']) {
        const { saved, cleared } = await repo.clearValue(LATER, id(key));
        expect(saved?.values[id(key)] ?? saved?.taps[id(key)]).toBeUndefined();
        expect(cleared).toMatchObject({ day: LATER, metric: id(key) });
        const back = await repo.undoClear(cleared!);
        expect([back.values, back.taps]).toEqual([log?.values, log?.taps]);
      }
      const as = (rows: typeof before) => rows.map((r) => ({ ...r, updated_at: '' }));
      expect(as(await subject.logged())).toEqual(as(before));
    });

    test('the Undo of a Clear is refused once there is another answer, or when nothing is left to bring back', async () => {
      await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      const { saved, cleared } = await repo.clearValue(day(2), id('sleep'));
      expect(saved).toBeNull();
      await repo.saveValues(day(2), { [id('sleep')]: n(8) });
      await expect(repo.undoClear(cleared!)).rejects.toThrow('another answer');
      expect(held((await repo.getLog())[0], 'sleep')).toBe(8);
      await expect(repo.undoClear({ ...cleared!, day: day(3) })).rejects.toThrow('no longer kept');
      // Nothing to clear: nothing to undo.
      expect(await repo.clearValue(day(3), id('sleep'))).toEqual({ saved: null, cleared: null });
    });

    test('a tap of a typed metric or past the highest is refused', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 2, max: 3 });
      await repo.tap(day(2), id('coffee'));
      expect(await reads(day(2), 'coffee')).toBe(2);
      await expect(repo.tap(day(2), id('coffee'))).rejects.toThrow("Coffee can't go over 3");
      await repo.deleteDay(day(2));
      await expect(repo.tap(day(2), id('sleep'))).rejects.toThrow("Sleep isn't counted with +1 on 2026-01-02");
      expect(await repo.getLog()).toEqual([]);
    });

    test('days come oldest first, and from/to keep only the days between them', async () => {
      for (const d of [9, 3, 6]) await repo.saveValues(day(d), { [id('sleep')]: n(d) });
      expect((await repo.getLog()).map((e) => e.day)).toEqual([day(3), day(6), day(9)]);
      expect((await repo.getLog({ from: day(4), to: day(9) })).map((e) => e.day)).toEqual([day(6), day(9)]);
      expect((await repo.getLog({ to: day(3) })).map((e) => e.day)).toEqual([day(3)]);
    });

    test('a deleted day is gone, its taps too, and deleting a day never logged is fine', async () => {
      await newVersion(repo, id('coffee'), START, { input: 'increment', increment: 1 });
      await repo.saveValues(day(2), { [id('sleep')]: n(7), [id('coffee')]: n(2) });
      await repo.deleteDay(day(2));
      await repo.deleteDay(day(3));
      expect(await repo.getLog()).toEqual([]);
    });

    test('a day that is not a real date is refused', async () => {
      await expect(repo.saveValues('2026-02-30', {})).rejects.toThrow('day must be a real date written as YYYY-MM-DD');
    });

    test('an event is saved trimmed, with each tag once, and listed by day', async () => {
      const later = await repo.createEvent(
        draft({ day: day(9), title: '  New job ', tags: ['change', 'work', 'change'] }),
      );
      const earlier = await repo.createEvent(draft({ day: day(2), title: '', text: 'A long walk' }));
      expect(later).toMatchObject({ day: day(9), title: 'New job', text: '', tags: ['change', 'work'] });
      expect(typeof later.id).toBe('string');
      expect((await repo.listEvents()).map((e) => e.id)).toEqual([earlier.id, later.id]);
    });

    test('events on the same day keep the order they were added in', async () => {
      const a = await repo.createEvent(draft({ title: 'First' }));
      const b = await repo.createEvent(draft({ title: 'Second' }));
      expect((await repo.listEvents()).map((e) => e.id)).toEqual([a.id, b.id]);
    });

    test('an event can be changed and deleted', async () => {
      const ev = await repo.createEvent(draft());
      const changed = await repo.updateEvent(ev.id, draft({ day: day(1), title: 'Moved house', tags: ['milestone'] }));
      expect(changed).toMatchObject({ id: ev.id, day: day(1), title: 'Moved house', tags: ['milestone'] });
      expect(await repo.listEvents()).toEqual([changed]);
      await repo.deleteEvent(ev.id);
      expect(await repo.listEvents()).toEqual([]);
    });

    test('a deleted event comes back as it was, in its place among those of its day; restored twice, once', async () => {
      const before = await repo.createEvent(draft({ title: 'First' }));
      const ev = await repo.createEvent(draft({ title: 'Second', text: 'Its words', tags: ['work', 'health'] }));
      const after = await repo.createEvent(draft({ title: 'Third' }));
      await repo.deleteEvent(ev.id);
      await expect(repo.deleteEvent(ev.id)).rejects.toThrow('no such event');
      await expect(repo.updateEvent(ev.id, draft())).rejects.toThrow('no such event');
      const back = await repo.restoreEvent(ev.id);
      expect({ ...back, updatedAt: ev.updatedAt }).toEqual(ev);
      expect((await repo.listEvents()).map((e) => e.id)).toEqual([before.id, ev.id, after.id]);
      expect(await repo.restoreEvent(ev.id)).toEqual(back); // nothing left to restore: nothing changes
      expect(await repo.listEvents()).toHaveLength(3);
      // Deleted and restored again, as often as it takes.
      await repo.deleteEvent(ev.id);
      expect((await repo.restoreEvent(ev.id)).title).toBe('Second');
    });

    test('an erase that is due leaves a deleted event where it is: it can still be restored', async () => {
      const ev = await repo.createEvent(draft({ title: 'Kept' }));
      await repo.deleteEvent(ev.id);
      await repo.eraseDue(new Date(Date.now() + 60 * 86_400_000));
      expect((await repo.restoreEvent(ev.id)).title).toBe('Kept');
    });

    test('an event that does not exist cannot be changed, deleted or restored', async () => {
      await expect(repo.updateEvent('no-such-event', draft())).rejects.toThrow('no such event');
      await expect(repo.deleteEvent('no-such-event')).rejects.toThrow('no such event');
      await expect(repo.restoreEvent('no-such-event')).rejects.toThrow('no such event');
    });

    test('an event needs a title or a description, and a day that is not in the future', async () => {
      await expect(repo.createEvent(draft({ title: '  ', text: '' }))).rejects.toThrow(
        'write a title or a description first',
      );
      await expect(repo.createEvent(draft({ day: '2999-01-01' }))).rejects.toThrow(
        "an event can't be dated in the future",
      );
      expect(await repo.listEvents()).toEqual([]);
    });

    test('values can be skipped once each, and asked for again', async () => {
      const sleep = id('sleep');
      const gym = id('gym');
      const sorted = (list: Skip[]) => [...list].sort(bySkip);
      expect(await repo.skip(day(4), [sleep, gym])).toEqual(
        sorted([
          { day: day(4), metric: gym },
          { day: day(4), metric: sleep },
        ]),
      );
      await repo.skip(day(4), [sleep]);
      await repo.skip(day(2), [gym]);
      expect((await repo.listSkipped()).length).toBe(3);
      expect(await repo.unskip(day(4), gym)).toEqual(
        sorted([
          { day: day(2), metric: gym },
          { day: day(4), metric: sleep },
        ]),
      );
    });

    test('any metric in use can be skipped, required or not; not an archived one', async () => {
      const inUse = 'metrics must list metrics in use on that day';
      expect(await repo.skip(day(4), [id('happy')])).toEqual([{ day: day(4), metric: id('happy') }]);
      await expect(repo.skip(day(4), [])).rejects.toThrow(inUse);
      await repo.setArchived(id('read'), true);
      await expect(repo.skip(day(4), [id('read')])).rejects.toThrow(inUse);
      await repo.setArchived(id('read'), false);
    });

    test('a whole day is skipped with one mark, first in its day, and asked for again; never a day to come', async () => {
      const whole = (d: string): Skip => ({ day: d, metric: null });
      expect(await repo.skipDays([day(4), day(5), day(4)])).toEqual([whole(day(4)), whole(day(5))]);
      await repo.skip(day(4), [id('sleep')]);
      expect(await repo.skipDays([day(4)])).toEqual([
        whole(day(4)),
        { day: day(4), metric: id('sleep') },
        whole(day(5)),
      ]);
      expect(await repo.unskipDay(day(4))).toEqual([{ day: day(4), metric: id('sleep') }, whole(day(5))]);
      expect(await repo.unskip(day(4), id('sleep'))).toEqual([whole(day(5))]);
      await expect(repo.skipDays(['2999-01-01'])).rejects.toThrow("a day still to come can't be skipped");
      await expect(repo.skipDays([])).rejects.toThrow('days must list at least one day');
      await expect(repo.skipDays(['2026-02-30'])).rejects.toThrow('real date');
      expect(await repo.listSkipped()).toEqual([whole(day(5))]);
    });
  });
}
