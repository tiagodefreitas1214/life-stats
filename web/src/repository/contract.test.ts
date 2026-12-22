// What every Repository must do, run on each of them: the fake and LocalRepository (on SQLite WASM in memory, with the
// test config written into it as the data model's rows). Each test starts from an empty log and default settings,
// cleared through the repository itself. Both give a test config's metric the id metricId derives from its key; after
// each test, the fake's rows must pass checkRows and LocalRepository's database checkModel.
//
// The suite lives in this test file, not in a helper module: on Windows, a helper that imports vitest gets a second
// copy of it when the terminal's path starts with a lowercase "c:" (as VS Code's does), and its tests never register.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { readDay } from '../metrics/reading';
import { checkModel, checkRows, type Problem } from '../model/check';
import { readInfo } from '../model/database';
import { makeRows } from '../model/rows';
import { insert } from '../model/schema';
import type { MetricVersionRow } from '../model/types';
import { SETTING_OPTIONS } from '../settings/options';
import { TEST_CONFIG } from '../testing/config';
import { DEFAULT_SETTINGS, memoryRepository } from '../testing/fixtures';
import { localRepository, metricId } from '../testing/local';
import { bySkip } from './rules';
import type { Answer, EventDraft, LoggedDay, Repository, Skip } from './types';

type VersionParts = Partial<Omit<MetricVersionRow, 'id' | 'metric_id' | 'valid_from'>>;

interface Subject {
  repo: Repository;
  /** What is wrong with the rows underneath. */
  problems: () => Promise<Problem[]>;
  /**
   * A new version of a metric from a day, as the metric editor (step 5.4) will make one: a live version that starts
   * the same day is replaced (soft-deleted, ADR 0015).
   */
  newVersion: (metric: string, from: string, parts: VersionParts) => Promise<void>;
  /** The metric archived, as the editor will. */
  archive: (metric: string) => Promise<void>;
}

const REPOSITORIES: [string, () => Promise<Subject>][] = [
  [
    'MemoryRepository',
    async () => {
      const repo = memoryRepository();
      return {
        repo,
        problems: async () => checkRows(repo.rows()),
        newVersion: async (metric, from, parts) =>
          repo.redefine((rows, make, now) => {
            for (const v of rows.versions) {
              if (v.metric_id === metric && v.valid_from === from && v.deleted_at === null) {
                Object.assign(v, { deleted_at: now, updated_at: now });
              }
            }
            rows.versions.push(make.version(metric, from, parts));
          }),
        archive: async (metric) =>
          repo.redefine((rows, _make, now) => {
            const m = rows.metrics.find((r) => r.id === metric);
            if (m) Object.assign(m, { state: 'archived', archived_at: now, updated_at: now });
          }),
      };
    },
  ],
  [
    'LocalRepository',
    async () => {
      const { repo, db } = await localRepository();
      const info = await readInfo(db);
      return {
        repo,
        problems: () => checkModel(db),
        newVersion: async (metric, from, parts) => {
          const now = new Date().toISOString();
          await db.batch([
            {
              sql: `UPDATE metric_versions SET deleted_at = ?, updated_at = ?
                    WHERE metric_id = ? AND valid_from = ? AND deleted_at IS NULL`,
              params: [now, now, metric, from],
            },
            insert('metric_versions', makeRows(info?.profile_id ?? '', now).version(metric, from, parts)),
          ]);
        },
        archive: async (metric) => {
          const now = new Date().toISOString();
          await db.batch([
            {
              sql: `UPDATE metrics SET state = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`,
              params: [now, now, metric],
            },
          ]);
        },
      };
    },
  ],
];

const day = (n: number) => '2026-01-' + String(n).padStart(2, '0');
const draft = (d: Partial<EventDraft> = {}): EventDraft => ({ day: day(5), title: 'Moved', text: '', tags: [], ...d });
/** A test config's metric, by its key there. */
const id = metricId;
const START = TEST_CONFIG.startDate ?? '';
const n = (value: number): Answer => ({ value });

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the Repository contract', () => {
    let subject: Subject;
    let repo: Repository;
    /** A level of the test config's anger, by its name. */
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
      for (const s of await repo.listSkipped()) await repo.unskip(s.day, s.metric);
      await repo.saveSettings(DEFAULT_SETTINGS);
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });

    test('the definitions are the ones in use: every metric with its version, levels and goal', async () => {
      const defs = await repo.getDefinitions();
      expect(defs.metrics.map((m) => m.metric.name)).toEqual(TEST_CONFIG.metrics.map((m) => m.label));
      expect(defs.metrics.map((m) => m.metric.id)).toEqual(TEST_CONFIG.metrics.map((m) => id(m.key)));
      expect(defs.categories.map((c) => c.name)).toEqual(TEST_CONFIG.categories?.map((c) => c.label));
      for (const m of defs.metrics) expect(m.versions.map((v) => v.valid_from)).toEqual([START]);
      const angerDef = defs.metrics.find((m) => m.metric.id === id('anger'));
      expect(angerDef?.levels.map((l) => l.name)).toEqual(['None', 'Low', 'Moderate', 'High']);
      expect(defs.metrics.find((m) => m.metric.id === id('gym'))?.goals).toHaveLength(1);
    });

    test('a setting is saved, and every setting comes back', async () => {
      const saved = await repo.saveSettings({ style: 'graphite' });
      expect(saved).toEqual({ ...DEFAULT_SETTINGS, style: 'graphite' });
      expect(await repo.getSettings()).toEqual(saved);
    });

    test('a setting that does not exist, or a value it does not accept, is refused', async () => {
      await expect(repo.saveSettings({ colour: 'red' })).rejects.toThrow('unknown setting: colour');
      await expect(repo.saveSettings({ style: 'neon' })).rejects.toThrow(
        'style must be one of: ' + SETTING_OPTIONS.style?.join(', '),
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
      await repo.saveValues(day(2), { [id('sleep')]: n(7) });
      const [before] = await repo.getLog();
      const old = before?.values[id('sleep')]?.version_id;
      await subject.newVersion(id('sleep'), day(1), { type: 'number', unit: 'h', min: 0, max: 12, required: 1 });
      const later = (await repo.getDefinitions()).metrics
        .find((m) => m.metric.id === id('sleep'))
        ?.versions.find((v) => v.valid_from === day(1))?.id;

      await repo.saveValues(day(2), { [id('gym')]: n(1) });
      expect((await repo.getLog())[0]?.values[id('sleep')]?.version_id).toBe(old);
      // Checked against the version of its day: this one goes up to 12.
      await expect(repo.saveValues(day(2), { [id('sleep')]: n(13) })).rejects.toThrow('Sleep must be between 0 and 12');
      await repo.saveValues(day(2), { [id('sleep')]: n(8) });
      expect((await repo.getLog())[0]?.values[id('sleep')]).toEqual({ value: 8, level_id: null, version_id: later });
    });

    test('a metric the page does not know, or one archived since it loaded, is refused, and nothing is saved', async () => {
      const reload =
        'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved';
      await expect(repo.saveValues(day(2), { [id('sleep')]: n(7), 'no-such-metric': n(1) })).rejects.toThrow(reload);
      await subject.archive(id('coffee'));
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
      await subject.newVersion(id('coffee'), START, {
        type: 'number',
        input: 'increment',
        increment: 1,
        decimals: 0,
        min: 0,
        max: 20,
      });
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
      const plusOne: VersionParts = { type: 'number', input: 'increment', increment: 1, decimals: 0, min: 0, max: 20 };
      await subject.newVersion(id('coffee'), START, plusOne);
      await repo.saveValues(day(2), { [id('coffee')]: n(3) });
      await subject.newVersion(id('coffee'), START, { type: 'number', decimals: 0, min: 0, max: 20 });
      expect(await reads(day(2), 'coffee')).toBe(3); // the taps still add up under a typed version of the same unit
      await repo.saveValues(day(2), { [id('coffee')]: n(5) });
      expect((await repo.getLog())[0]?.taps).toEqual({});
      await subject.newVersion(id('coffee'), START, plusOne);
      expect(await reads(day(2), 'coffee')).toBe(5);
      await repo.saveValues(day(2), { [id('coffee')]: n(6) }); // one more tap adds to the typed 5
      expect(await reads(day(2), 'coffee')).toBe(6);
      expect((await repo.getLog())[0]?.values[id('coffee')]?.value).toBe(5);
    });

    test('days come oldest first, and from/to keep only the days between them', async () => {
      for (const d of [9, 3, 6]) await repo.saveValues(day(d), { [id('sleep')]: n(d) });
      expect((await repo.getLog()).map((e) => e.day)).toEqual([day(3), day(6), day(9)]);
      expect((await repo.getLog({ from: day(4), to: day(9) })).map((e) => e.day)).toEqual([day(6), day(9)]);
      expect((await repo.getLog({ to: day(3) })).map((e) => e.day)).toEqual([day(3)]);
    });

    test('a deleted day is gone, its taps too, and deleting a day never logged is fine', async () => {
      await subject.newVersion(id('coffee'), START, { type: 'number', input: 'increment', increment: 1 });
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
        draft({ day: day(9), title: '  New job ', tags: ['work', 'work', 'change'] }),
      );
      const earlier = await repo.createEvent(draft({ day: day(2), title: '', text: 'A long walk' }));
      expect(later).toMatchObject({ day: day(9), title: 'New job', text: '', tags: ['work', 'change'] });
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

    test('an event that does not exist cannot be changed or deleted', async () => {
      await expect(repo.updateEvent('no-such-event', draft())).rejects.toThrow('no such event');
      await expect(repo.deleteEvent('no-such-event')).rejects.toThrow('no such event');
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

    test('required values can be skipped once each, and asked for again', async () => {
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

    test('only a metric required on that day can be skipped', async () => {
      await expect(repo.skip(day(4), [id('happy')])).rejects.toThrow('metrics must list required metrics');
      await expect(repo.skip(day(4), [])).rejects.toThrow('metrics must list required metrics');
      // Happiness required from 10 November on: skippable then, not the day before.
      await subject.newVersion(id('happy'), '2026-11-10', { type: 'scale', min: 0, max: 10, step: 0.25, required: 1 });
      await expect(repo.skip('2026-11-09', [id('happy')])).rejects.toThrow('metrics must list required metrics');
      expect(await repo.skip('2026-11-10', [id('happy')])).toEqual([{ day: '2026-11-10', metric: id('happy') }]);
    });
  });
}
