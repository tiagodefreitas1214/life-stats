// What every Repository must do, run on each of them: the fake and LocalRepository (on SQLite WASM in memory, with the
// test config written into it as the data model's rows). Each test starts from an empty log and default settings,
// cleared through the repository itself. LocalRepository gives its metrics new ids for keys, so the tests name a metric
// as the test config does and look its key up by label; after each test, its database must pass checkModel.
//
// The suite lives in this test file, not in a helper module: on Windows, a helper that imports vitest gets a second
// copy of it when the terminal's path starts with a lowercase "c:" (as VS Code's does), and its tests never register.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { checkModel, type Problem } from '../model/check';
import { SETTING_OPTIONS } from '../settings/options';
import { TEST_CONFIG } from '../testing/config';
import { DEFAULT_SETTINGS, memoryRepository } from '../testing/fixtures';
import { keysOf, localRepository } from '../testing/local';
import type { Value, Values } from '../types';
import { bySkip } from './rules';
import type { EventDraft, Repository, Skip } from './types';

interface Subject {
  repo: Repository;
  /** What is wrong with the data underneath, for a repository on the data model. */
  problems?: () => Promise<Problem[]>;
}

const REPOSITORIES: [string, () => Promise<Subject>][] = [
  ['MemoryRepository', async () => ({ repo: memoryRepository() })],
  [
    'LocalRepository',
    async () => {
      const { repo, db } = await localRepository();
      return { repo, problems: () => checkModel(db) };
    },
  ],
];

/** Every metric of the test config, blank, by its key in the test config. */
const BLANK: Record<string, Value> = Object.fromEntries(TEST_CONFIG.metrics.map((m) => [m.key, null]));
const day = (n: number) => '2026-01-' + String(n).padStart(2, '0');
const draft = (d: Partial<EventDraft> = {}): EventDraft => ({ day: day(5), title: 'Moved', text: '', tags: [], ...d });

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the Repository contract', () => {
    let subject: Subject;
    let repo: Repository;
    /** A test config key → the repository's key for that metric, and back. */
    let key: Record<string, string>;
    let named: Record<string, string>;
    /** Every metric blank, with `given` (named as in the test config), keyed as the repository keys them. */
    const values = (given: Record<string, Value> = {}): Values =>
      Object.fromEntries(TEST_CONFIG.metrics.map((m) => [key[m.key], given[m.key] ?? null]));
    /** Values as the test config names them. */
    const byName = (v: Values) => Object.fromEntries(Object.entries(v).map(([k, x]) => [named[k] ?? k, x]));

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      key = keysOf(TEST_CONFIG, await repo.getConfig());
      named = Object.fromEntries(Object.entries(key).map(([name, k]) => [k, name]));
      for (const e of await repo.getDays()) await repo.deleteDay(e.day);
      for (const ev of await repo.listEvents()) await repo.deleteEvent(ev.id);
      for (const s of await repo.listSkipped()) await repo.unskip(s.day, s.metric);
      await repo.saveSettings(DEFAULT_SETTINGS);
    });

    afterEach(async () => {
      expect((await subject.problems?.()) ?? []).toEqual([]);
    });

    test('the config is the one in use', async () => {
      const config = await repo.getConfig();
      expect(config.metrics.map((m) => m.label)).toEqual(TEST_CONFIG.metrics.map((m) => m.label));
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

    test('a saved day comes back as stored: a blank value becomes the metric’s empty value', async () => {
      const saved = await repo.saveDay(day(2), values({ sleep: 7.5, gym: true, happy: 6.5, anger: 1 }));
      expect(saved.day).toBe(day(2));
      expect(byName(saved.values)).toEqual({ ...BLANK, sleep: 7.5, gym: true, happy: 6.5, anger: 1, coffee: 0 });
      expect(typeof saved.createdAt).toBe('string');
      expect(await repo.getDays()).toEqual([saved]);
    });

    test('saving a day again changes its values and keeps when it was first saved', async () => {
      const first = await repo.saveDay(day(2), values({ sleep: 7 }));
      const again = await repo.saveDay(day(2), values({ sleep: 8 }));
      expect(byName(again.values).sleep).toBe(8);
      expect(again.createdAt).toBe(first.createdAt);
      expect((await repo.getDays()).length).toBe(1);
    });

    test('a day saved from a page that knows other metrics is refused, and nothing is saved', async () => {
      const older = values({ sleep: 7 });
      delete older[key.coffee ?? ''];
      await expect(repo.saveDay(day(2), older)).rejects.toThrow(
        'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved',
      );
      await expect(repo.saveDay(day(2), { ...values(), steps: 9000 })).rejects.toThrow('different list of metrics');
      expect(await repo.getDays()).toEqual([]);
    });

    test('each value is checked against its metric', async () => {
      const refused = async (given: Record<string, Value>, message: string) =>
        expect(repo.saveDay(day(2), values(given))).rejects.toThrow(message);
      await refused({ sleep: 25 }, 'Sleep must be between 0 and 24');
      await refused({ gym: 1 }, 'Gym must be true or false');
      await refused({ happy: 6.125 }, 'Happiness must go in steps of 0.25');
      await refused({ anger: 4 }, 'Anger must be a whole number from 0 to 3');
      await refused({ coffee: 2.5 }, 'Coffee must be a whole number');
      expect(await repo.getDays()).toEqual([]);
    });

    test('days come oldest first, and from/to keep only the days between them', async () => {
      for (const n of [9, 3, 6]) await repo.saveDay(day(n), values({ sleep: n }));
      expect((await repo.getDays()).map((e) => e.day)).toEqual([day(3), day(6), day(9)]);
      expect((await repo.getDays({ from: day(4), to: day(9) })).map((e) => e.day)).toEqual([day(6), day(9)]);
      expect((await repo.getDays({ to: day(3) })).map((e) => e.day)).toEqual([day(3)]);
    });

    test('a deleted day is gone, and deleting a day never logged is fine', async () => {
      await repo.saveDay(day(2), values({ sleep: 7 }));
      await repo.deleteDay(day(2));
      await repo.deleteDay(day(3));
      expect(await repo.getDays()).toEqual([]);
    });

    test('a day that is not a real date is refused', async () => {
      await expect(repo.saveDay('2026-02-30', values())).rejects.toThrow(
        'day must be a real date written as YYYY-MM-DD',
      );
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
      const sleep = key.sleep ?? '';
      const gym = key.gym ?? '';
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
      expect(await repo.unskip(day(4), gym)).toEqual([
        { day: day(2), metric: gym },
        { day: day(4), metric: sleep },
      ]);
    });

    test('only required metrics can be skipped', async () => {
      await expect(repo.skip(day(4), [key.happy ?? ''])).rejects.toThrow('metrics must list required metrics');
      await expect(repo.skip(day(4), [])).rejects.toThrow('metrics must list required metrics');
      expect(await repo.listSkipped()).toEqual([]);
    });
  });
}
