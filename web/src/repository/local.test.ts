// What only LocalRepository does, beyond the contract every repository keeps (contract.test.ts): how it writes the
// data model's rows (ADR 0013) — each save in one transaction, +1 taps never lost, values under the version of their
// day, levels by id, settings by scope, nothing ever erased — and the config it reads back from them.
import { afterEach, expect, test } from 'vitest';
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { checkModel } from '../model/check';
import { readInfo } from '../model/database';
import { makeRows } from '../model/rows';
import { insert, TABLE_NAMES, TABLES, update } from '../model/schema';
import { SETTING_SCOPES } from '../model/settings';
import { SETTING_OPTIONS } from '../settings/options';
import { fakeToday } from '../testing/clock';
import { TEST_CONFIG } from '../testing/config';
import { keysOf, localRepository, type LocalTest } from '../testing/local';
import { NOW } from '../testing/model';
import type { Value, Values } from '../types';
import { LocalRepository } from './local';

let open: SqlDriver[] = [];

afterEach(async () => {
  for (const db of open) expect(await checkModel(db)).toEqual([]);
  open = [];
});

/** The test config's repository, its metrics' keys by their test config names, and a way to fill in a day. */
async function setUp(db?: SqlDriver) {
  const local: LocalTest = await localRepository(TEST_CONFIG, db);
  open.push(local.db);
  const key = keysOf(TEST_CONFIG, await local.repo.getConfig());
  const values = (given: Record<string, Value> = {}): Values =>
    Object.fromEntries(TEST_CONFIG.metrics.map((m) => [key[m.key], given[m.key] ?? null]));
  const id = (name: string) => key[name] ?? '';
  return { ...local, key, id, values };
}

/** setUp, with the database's info. */
async function withInfo() {
  const local = await setUp();
  const info = await readInfo(local.db);
  if (!info) throw new Error('no database_info');
  return { ...local, info };
}

/** Every row of every table, to compare a database before and after. */
async function everything(db: SqlDriver) {
  const out: Record<string, unknown[]> = {};
  for (const table of TABLE_NAMES) out[table] = await db.query(`SELECT * FROM ${table} ORDER BY id`);
  return out;
}

/** A driver that keeps each batch it is given and can make the next one fail at a chosen place, inside its transaction. */
function spy(inner: SqlDriver) {
  const batches: Statement[][] = [];
  let failAt: number | null = null;
  const driver: SqlDriver = {
    query: inner.query.bind(inner),
    close: () => inner.close(),
    batch: async (statements) => {
      batches.push(statements);
      if (failAt === null) return inner.batch(statements);
      const failing = [...statements];
      failing.splice(failAt, 0, { sql: 'INSERT INTO no_such_table VALUES (1)' });
      failAt = null;
      return inner.batch(failing);
    },
  };
  return { driver, batches, failNextAt: (at: number) => (failAt = at) };
}

test('every save is one transaction: a failure at any of its statements leaves the database as it was', async () => {
  const s = spy(await memoryDriver());
  const { repo, id, values } = await setUp(s.driver);
  await repo.saveDay('2026-01-02', values({ sleep: 7, gym: true, anger: 2 }));
  const moved = await repo.createEvent({ day: '2026-01-03', title: 'Moved', text: '', tags: ['change'] });
  await repo.skip('2026-01-04', [id('sleep')]);
  const second = Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([k, v]) => [k, v[1] ?? v[0] ?? '']));
  const saves: [string, () => Promise<unknown>][] = [
    ['saveSettings', () => repo.saveSettings(second)],
    ['saveDay', () => repo.saveDay('2026-01-02', values({ sleep: 8, gym: false, anger: 3, coffee: 4 }))],
    ['saveDay, a new day', () => repo.saveDay('2026-01-05', values({ sleep: 6, happy: 5 }))],
    ['deleteDay', () => repo.deleteDay('2026-01-02')],
    ['createEvent', () => repo.createEvent({ day: '2026-01-06', title: 'Trip', text: '', tags: ['travel', 'change'] })],
    ['updateEvent', () => repo.updateEvent(moved.id, { day: '2026-01-07', title: 'Moved', text: '', tags: ['work'] })],
    ['deleteEvent', () => repo.deleteEvent(moved.id)],
    ['skip', () => repo.skip('2026-01-08', [id('sleep'), id('gym')])],
    ['unskip', () => repo.unskip('2026-01-04', id('sleep'))],
  ];
  for (const [name, save] of saves) {
    const before = await everything(s.driver);
    // Fail at each place in turn, the very end included: every attempt is one batch, and leaves nothing behind.
    for (let at = 0; ; at++) {
      s.batches.length = 0;
      s.failNextAt(at);
      await expect(save(), name).rejects.toThrow('no such table');
      expect(s.batches, name).toHaveLength(1);
      expect(await everything(s.driver), `${name}, failing at statement ${at}`).toEqual(before);
      if (at >= (s.batches[0]?.length ?? 0)) break;
    }
    s.batches.length = 0;
    await save();
    expect(s.batches, name).toHaveLength(1);
    expect(await everything(s.driver), name).not.toEqual(before);
  }
});

test('the config comes back as written: the metrics keyed by their ids, the categories by theirs', async () => {
  const { repo, key } = await setUp();
  const config = await repo.getConfig();
  const categoryKey = (testKey: string) => {
    const label = TEST_CONFIG.categories?.find((c) => c.key === testKey)?.label;
    return config.categories?.find((c) => c.label === label)?.key;
  };
  // fromYes read the old log's yes/no values: the data model stores a level by its id instead. Not counted as done
  // and counted as days without are one rule in schema version 2, "lower is better" (ADR 0015).
  const expected = TEST_CONFIG.metrics.map((m) => {
    const out = { ...m, key: key[m.key], ...(m.category ? { category: categoryKey(m.category) } : {}) };
    delete out.fromYes;
    if (out.countsAsDone === false) out.plainCount = true;
    return out;
  });
  expect(config.metrics).toEqual(expected);
  expect(config.startDate).toBe(TEST_CONFIG.startDate);
  expect(config.categories?.map((c) => c.label)).toEqual(TEST_CONFIG.categories?.map((c) => c.label));
});

test('a value is checked against, and stored under, the version of its metric in force on its day', async () => {
  fakeToday('2026-12-15');
  const { repo, db, info, id, values } = await withInfo();
  const [first] = await db.query<{ id: string }>('SELECT id FROM metric_versions WHERE metric_id = ?', [id('sleep')]);
  const later = makeRows(info.profile_id, NOW).version(id('sleep'), '2026-11-20', { min: 0, max: 12 });
  await db.batch([insert('metric_versions', later)]);

  await expect(repo.saveDay('2026-12-01', values({ sleep: 13 }))).rejects.toThrow('Sleep must be between 0 and 12');
  await repo.saveDay('2026-11-10', values({ sleep: 13 }));
  await repo.saveDay('2026-12-01', values({ sleep: 10 }));
  const stored = await db.query('SELECT day, version_id FROM metric_values WHERE metric_id = ? ORDER BY day', [
    id('sleep'),
  ]);
  expect(stored).toEqual([
    { day: '2026-11-10', version_id: first?.id },
    { day: '2026-12-01', version_id: later.id },
  ]);
  const sleep = (await repo.getConfig()).metrics.find((m) => m.key === id('sleep'));
  expect(sleep?.max).toBe(12);
});

test('a +1 metric adds up its taps: a hand correction is one more row, and no device’s tap is lost', async () => {
  const { repo, db, info, id, values } = await withInfo();
  const coffee = id('coffee');
  await db.batch([
    { sql: "UPDATE metric_versions SET input = 'increment', increment = 1 WHERE metric_id = ?", params: [coffee] },
  ]);
  const [version] = await db.query<{ id: string }>('SELECT id FROM metric_versions WHERE metric_id = ?', [coffee]);
  const day = '2026-01-02';
  const tap = () =>
    insert('metric_increments', makeRows(info.profile_id, NOW).increment(coffee, day, version?.id ?? '', 1));
  const total = async () => (await repo.getDays({ from: day, to: day }))[0]?.values[coffee];
  const rows = async () =>
    db.query('SELECT amount, source FROM metric_increments WHERE metric_id = ? ORDER BY created_at, amount', [coffee]);

  await db.batch([tap(), tap(), tap()]); // three taps, from two devices
  expect(await total()).toBe(3);
  await repo.saveDay(day, values({ coffee: 5 }));
  expect(await total()).toBe(5);
  await repo.saveDay(day, values({ coffee: 1 }));
  await repo.saveDay(day, values({ coffee: 1 })); // unchanged: nothing written
  expect(await total()).toBe(1);
  expect((await rows()).filter((r) => (r as { source: string }).source === 'manual')).toEqual([
    { amount: 2, source: 'manual' },
    { amount: -4, source: 'manual' },
  ]);
  await db.batch([tap()]); // a tap synced in late still counts
  expect(await total()).toBe(2);
});

test('a level is stored by its id alone, read back through it, so renaming it changes nothing logged', async () => {
  const { repo, db, id, values } = await setUp();
  await repo.saveDay('2026-01-02', values({ anger: 2 }));
  const [row] = await db.query<{ value: number | null; name: string; level_id: string }>(
    `SELECT v.value, l.name, v.level_id FROM metric_values v JOIN metric_levels l ON l.id = v.level_id
     WHERE v.metric_id = ?`,
    [id('anger')],
  );
  // Its row holds no number (ADR 0015): the score is the level's, so a level is read before a missing number.
  expect(row).toMatchObject({ value: null, name: 'Moderate' });
  expect((await repo.getDays())[0]?.values[id('anger')]).toBe(2);
  await db.batch([update('metric_levels', row?.level_id ?? '', { name: 'Medium' })]);
  expect((await repo.getDays())[0]?.values[id('anger')]).toBe(2);
  expect((await repo.getConfig()).metrics.find((m) => m.key === id('anger'))?.levels?.[2]).toBe('Medium');
});

test('values of a metric that left the config stay with their day, untouched by saving it', async () => {
  const { repo, db, id, values } = await setUp();
  await repo.saveDay('2026-01-02', values({ sleep: 7, coffee: 2 }));
  await db.batch([update('metrics', id('coffee'), { state: 'archived' })]);
  const left = Object.fromEntries(Object.entries(values({ sleep: 8 })).filter(([k]) => k !== id('coffee')));
  const saved = await repo.saveDay('2026-01-02', left);
  expect(saved.values[id('coffee')]).toBe(2);
  expect(saved.values[id('sleep')]).toBe(8);
});

test('deleting a day hides its rows and keeps them; saving it again brings the same rows back', async () => {
  const { repo, db, values } = await setUp();
  await repo.saveDay('2026-01-02', values({ sleep: 7 }));
  const ids = await db.query('SELECT id FROM metric_values ORDER BY id');
  await repo.deleteDay('2026-01-02');
  expect(await repo.getDays()).toEqual([]);
  expect(await db.query('SELECT id FROM metric_values WHERE deleted_at IS NOT NULL ORDER BY id')).toEqual(ids);
  await repo.saveDay('2026-01-02', values({ sleep: 6 }));
  expect(await db.query('SELECT id FROM metric_values WHERE deleted_at IS NULL ORDER BY id')).toEqual(ids);
});

test('each setting is saved in the table of its scope', async () => {
  const { repo, db } = await setUp();
  const second = Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([k, v]) => [k, v[1] ?? v[0] ?? '']));
  expect(await repo.saveSettings(second)).toEqual(second);
  const user = await db.query<{ key: string }>('SELECT key FROM user_settings');
  const device = await db.query<{ key: string }>('SELECT key FROM device_settings');
  for (const key of Object.keys(second)) {
    const table = SETTING_SCOPES[key] === 'user' ? user : device;
    expect(
      table.map((r) => r.key),
      key,
    ).toContain(key);
  }
});

test('every row it writes carries the profile id', async () => {
  const { repo, db, info, id, values } = await withInfo();
  await repo.saveDay('2026-01-02', values({ sleep: 7, anger: 1 }));
  await repo.createEvent({ day: '2026-01-03', title: 'Moved', text: '', tags: ['change', 'New tag'] });
  await repo.skip('2026-01-04', [id('gym')]);
  await repo.saveSettings({ language: SETTING_OPTIONS.language?.[1] ?? 'es' });
  for (const table of TABLE_NAMES.filter((t) => TABLES[t].scope === 'synced')) {
    const owners = await db.query<{ user_id: string }>(`SELECT DISTINCT user_id FROM ${table}`);
    expect(
      owners.every((o) => o.user_id === info.profile_id),
      table,
    ).toBe(true);
  }
});

test('an event carries a built-in tag by its key and the user’s own by name; a new name becomes a tag', async () => {
  const db = await memoryDriver();
  await fillDemo(db, { today: '2026-12-15', days: 10 });
  open.push(db);
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  const event = await repo.createEvent({ day: '2026-12-14', title: 'Climbed', text: '', tags: ['Climbing', 'health'] });
  expect(event.tags).toEqual(['health', 'Climbing']); // in the order of the tag list, the new one last
  const tags = (await repo.getConfig()).eventTags ?? [];
  expect(tags.at(-1)).toEqual({ key: 'Climbing', label: 'Climbing' });
  expect(tags.find((t) => t.key === 'health')).toEqual({ key: 'health', label: 'Health' });
});

test('an empty database is made as the user’s; the demo’s stays the demo’s', async () => {
  const empty = await memoryDriver();
  await LocalRepository.open(empty, { settingOptions: SETTING_OPTIONS });
  expect((await readInfo(empty))?.origin).toBe('user');
  const demo = await memoryDriver();
  await fillDemo(demo, { today: '2026-12-15', days: 10 });
  await LocalRepository.open(demo, { settingOptions: SETTING_OPTIONS });
  expect((await readInfo(demo))?.origin).toBe('demo');
});
