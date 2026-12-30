// The page's database at start (step 5.13b): an empty one comes up empty and marked 'new' (the welcome screen), and
// filled with the demo only when the address asks; one already made is opened as it is and never filled (again), but
// the demo when the address asks for another one. One made for another schema version is rebuilt when it is the demo or new, and refused, untouched, when it is the
// user's (ADR 0015). "Open the demo" works only on a new database and "Start my own" only on the demo; each keeps
// this device's look and the language.
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import type { SqlDriver } from '../db/driver';
import { checkModel } from '../model/check';
import { OtherSchema, openDatabase, readInfo } from '../model/database';
import { SCHEMA_VERSION } from '../model/schema';
import { fakeToday } from '../testing/clock';
import { yearGoal } from '../testing/yearGoals';
import { demoIn, openLocal, startAgain, startDemo, StartRefused, startOwn } from './start';
import { yearGoalDraftOf } from './yearGoals';

const NOON = new Date(2026, 11, 15, 12);

const DEMO = { days: 20 };

test('an empty database comes up empty and new: the welcome screen', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, null, NOON);
  expect((await readInfo(db))?.origin).toBe('new');
  expect(await repo.getOrigin()).toBe('new');
  const defs = await repo.getDefinitions();
  expect(defs.metrics).toEqual([]);
  expect(await repo.getLog()).toEqual([]);
  expect(await checkModel(db)).toEqual([]);
});

test('an empty database comes up filled with the demo when the address asks, marked as the demo’s', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, DEMO, NOON);
  expect((await readInfo(db))?.origin).toBe('demo');
  const days = await repo.getLog();
  expect(days.at(-1)?.day).toBe('2026-12-14');
  expect((days[0]?.day ?? '') >= '2026-11-25').toBe(true);
});

test('a database already in use is never filled', async () => {
  const db = await memoryDriver();
  await openDatabase(db, 'user');
  const repo = await openLocal(db, DEMO, NOON);
  expect((await readInfo(db))?.origin).toBe('user');
  expect(await repo.getLog()).toEqual([]);
});

test('the demo is filled once: opening it again adds nothing', async () => {
  const db = await memoryDriver();
  await openLocal(db, DEMO, NOON);
  const count = async () => (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM metric_values'))[0]?.n;
  const before = await count();
  await openLocal(db, DEMO, new Date(2026, 11, 20, 12));
  expect(await count()).toBe(before);
});

test('the same demo, asked for again, keeps every change made in it, a metric erased for good included', async () => {
  fakeToday('2026-12-15');
  const db = await memoryDriver();
  const repo = await openLocal(db, DEMO, NOON);
  await repo.createEvent({ day: '2026-12-10', title: 'Mine', text: '', tags: [] });
  const [metric] = (await repo.getDefinitions()).metrics;
  await repo.deleteMetric(metric!.metric.id, metric!.metric.name);
  // Two weeks later the deleted metric is erased as the database opens; then it is opened once more.
  for (const day of [15, 29, 30]) await openLocal(db, DEMO, new Date(2026, 11, day, 12));
  expect(await db.query('SELECT id FROM metrics WHERE id = ?', [metric!.metric.id])).toEqual([]);
  expect((await repo.listEvents()).map((e) => e.title)).toContain('Mine');
});

test('an address that asks for other days or other metrics fills the demo again, keeping the look and the language', async () => {
  for (const [ask, metrics, first] of [
    [{ days: 40 }, 23, '2026-11-05'],
    [{ days: 20, metrics: 30 }, 30, '2026-11-25'],
    [{ days: 20, metrics: 5 }, 5, '2026-11-25'],
  ] as const) {
    const db = await memoryDriver();
    const repo = await openLocal(db, DEMO, NOON);
    await repo.saveSettings({ language: 'es', mode: 'dark', palette: 'ink-mint' });
    await repo.createEvent({ day: '2026-12-10', title: 'Mine', text: '', tags: [] });
    const before = await settings(db);
    const again = await openLocal(db, ask, NOON);
    const defs = (await again.getDefinitions()).metrics;
    expect(defs).toHaveLength(metrics);
    expect(defs[0]!.versions[0]!.valid_from).toBe(first);
    expect((await again.listEvents()).map((e) => e.title)).not.toContain('Mine');
    expect((await readInfo(db))?.origin).toBe('demo');
    expect(await settings(db)).toEqual(before);
    expect(await checkModel(db)).toEqual([]);
  }
});

test('a new database and the user’s are never filled by an address that asks for a demo, and the demo not without one', async () => {
  for (const origin of ['new', 'user'] as const) {
    const db = await memoryDriver();
    await openDatabase(db, origin);
    const before = await everything(db);
    await openLocal(db, { days: 40, metrics: 30 }, NOON);
    expect(await everything(db), origin).toEqual(before);
  }
  const demo = await memoryDriver();
  await openLocal(demo, DEMO, NOON);
  const before = await everything(demo);
  await openLocal(demo, null, NOON);
  expect(await everything(demo)).toEqual(before);
});

test('the address asks for the demo, and for a longer one or more metrics, within reason', () => {
  expect(demoIn('')).toBeNull();
  expect(demoIn('?tab=stats')).toBeNull();
  expect(demoIn('?demo-days=1825')).toEqual({ days: 1825 });
  expect(demoIn('?demo-days=365&demo-metrics=200')).toEqual({ days: 365, metrics: 200 });
  for (const wrong of ['?demo-days=', '?demo-days=0', '?demo-days=2.5', '?demo-days=lots', '?demo-days=99999']) {
    expect(demoIn(wrong), wrong).toEqual({ days: 150 });
  }
  expect(demoIn('?demo-days=30&demo-metrics=201&demo-goals=201')).toEqual({ days: 30 });
  expect(demoIn('?demo-days=30&demo-goals=200')).toEqual({ days: 30, goals: 200 });
});

test('a demo with more metrics repeats the demo’s under numbered names', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, { days: 10, metrics: 60 }, NOON);
  const names = (await repo.getDefinitions()).metrics.map((d) => d.metric.name);
  expect(names).toHaveLength(60);
  expect(new Set(names).size).toBe(60);
  expect(await checkModel(db)).toEqual([]);
});

test('an older new database is made new again; the welcome screen', async () => {
  const db = await olderDatabase('new');
  const repo = await openLocal(db, null, NOON);
  expect(await readInfo(db)).toMatchObject({ origin: 'new', schema_version: SCHEMA_VERSION });
  expect((await repo.getDefinitions()).metrics).toEqual([]);
});

/** The settings rows as a start keeps them: without ids or times, which are the new database's. */
const settings = async (db: SqlDriver) => ({
  device: (await db.query<{ key: string; value: string }>('SELECT key, value FROM device_settings ORDER BY key')).map(
    (r) => [r.key, r.value],
  ),
  language: (await db.query<{ value: string }>("SELECT value FROM user_settings WHERE key = 'language'")).map(
    (r) => r.value,
  ),
});

test('"Open the demo" fills a new database, keeping the look and the language', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, null, NOON);
  await repo.saveSettings({ language: 'es', mode: 'dark', palette: 'ink-mint' });
  const before = await settings(db);
  await startDemo(db, NOON);
  expect((await readInfo(db))?.origin).toBe('demo');
  expect(await settings(db)).toEqual(before);
  const reopened = await openLocal(db, null, NOON);
  expect((await reopened.getDefinitions()).metrics.length).toBeGreaterThan(20);
  expect((await reopened.getSettings()).language).toBe('es');
  expect(await checkModel(db)).toEqual([]);
});

test('"Open the demo" is refused on the demo and on the user’s log, which stay as they were', async () => {
  for (const origin of ['demo', 'user'] as const) {
    const db = await memoryDriver();
    await openDatabase(db, origin);
    const before = await everything(db);
    await expect(startDemo(db, NOON)).rejects.toBeInstanceOf(StartRefused);
    expect(await everything(db)).toEqual(before);
  }
});

test('"Start my own" makes the demo, and every change made in it, an empty new log under a new profile', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, DEMO, NOON);
  await repo.saveSettings({ language: 'es', textSize: 'large' });
  await repo.createEvent({ day: '2026-12-10', title: 'Mine', text: '', tags: [] });
  const profile = (await readInfo(db))?.profile_id;
  const before = await settings(db);
  await startOwn(db, NOON);
  const info = await readInfo(db);
  expect(info?.origin).toBe('new');
  expect(info?.profile_id).not.toBe(profile);
  expect(await settings(db)).toEqual(before);
  const reopened = await openLocal(db, null, NOON);
  expect((await reopened.getDefinitions()).metrics).toEqual([]);
  expect(await reopened.getLog()).toEqual([]);
  expect(await reopened.listEvents()).toEqual([]);
  expect((await reopened.getSettings()).language).toBe('es');
  expect(await checkModel(db)).toEqual([]);
});

test('"Start my own" is refused on the user’s log and on a new database, which stay exactly as they were', async () => {
  for (const origin of ['user', 'new'] as const) {
    const db = await memoryDriver();
    await openDatabase(db, origin);
    const before = await everything(db);
    await expect(startOwn(db, NOON)).rejects.toThrow(StartRefused);
    expect(await everything(db)).toEqual(before);
  }
});

test('the Log’s list is not kept: it named a list of the demo', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, DEMO, NOON);
  const list = await repo.createList({ name: 'Morning', metrics: [] });
  await repo.saveSettings({ logList: list.list.id });
  await startOwn(db, NOON);
  const reopened = await openLocal(db, null, NOON);
  expect((await reopened.getSettings()).logList).toBe('all');
});

/** A database as an older schema version left it: one old-style table with a row, and its info saying version 1. */
async function olderDatabase(origin: 'demo' | 'user' | 'new'): Promise<SqlDriver> {
  const db = await memoryDriver();
  await db.batch([
    { sql: 'CREATE TABLE metrics (id TEXT NOT NULL PRIMARY KEY, kind TEXT NOT NULL)' },
    { sql: "INSERT INTO metrics (id, kind) VALUES ('old', 'quit')" },
    {
      sql: `CREATE TABLE database_info (id TEXT NOT NULL PRIMARY KEY, schema_version INTEGER NOT NULL, origin TEXT NOT NULL,
            profile_id TEXT NOT NULL, device_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    },
    {
      sql: `INSERT INTO database_info VALUES ('database', 1, ?, 'p', 'd', '2026-12-01T00:00:00.000Z',
            '2026-12-01T00:00:00.000Z')`,
      params: [origin],
    },
  ]);
  return db;
}

const everything = async (db: SqlDriver) => [
  await db.query('SELECT type, name, sql FROM sqlite_master ORDER BY name'),
  await db.query('SELECT * FROM metrics'),
  await db.query('SELECT * FROM database_info'),
];

test('an older demo database is rebuilt as the new demo, in one go', async () => {
  const db = await olderDatabase('demo');
  const repo = await openLocal(db, DEMO, NOON);
  const info = await readInfo(db);
  expect(info).toMatchObject({ origin: 'demo', schema_version: SCHEMA_VERSION });
  expect(await db.query("SELECT id FROM metrics WHERE id = 'old'")).toEqual([]);
  expect((await repo.getLog()).at(-1)?.day).toBe('2026-12-14');
});

test('an older database of the user’s is refused and left exactly as it was', async () => {
  const db = await olderDatabase('user');
  const before = await everything(db);
  const opened = openLocal(db, DEMO, NOON);
  await expect(opened).rejects.toBeInstanceOf(OtherSchema);
  await expect(opened).rejects.toThrow('It holds your own data, so nothing was changed');
  expect(await everything(db)).toEqual(before);
});

test('"Start from zero" is refused on any database this version can read, which stays as it was', async () => {
  for (const origin of ['user', 'demo', 'new'] as const) {
    const db = await memoryDriver();
    await openDatabase(db, origin);
    const before = await everything(db);
    await expect(startAgain(db, {}, NOON)).rejects.toBeInstanceOf(StartRefused);
    expect(await everything(db)).toEqual(before);
  }
});

test('opened after the last day of a goal that ended reached, the database has its event, on that day', async () => {
  const db = await memoryDriver();
  fakeToday('2026-12-31');
  const repo = await openLocal(db);
  const course = yearGoal('average', { target: 8, direction: 'up', first_day: '2026-01-01', last_day: '2026-12-31' });
  const { goal } = await repo.createYearGoal(yearGoalDraftOf({ ...course, tag: null }));
  await repo.addGoalEntry(goal.id, { day: '2026-12-01', amount: 9 });
  fakeToday('2027-01-01', 2); // the night of the 31st: its day isn't over
  expect(await (await openLocal(db)).listEvents()).toEqual([]);
  fakeToday('2027-01-01', 9);
  expect(await (await openLocal(db)).listEvents()).toMatchObject([{ day: '2026-12-31', goal: goal.id }]);
  expect(await checkModel(db)).toEqual([]);
});

test('opened once an erase is due, the database carries it out before anything reads it; not before', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, DEMO, NOON);
  const energy = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Energy')!.metric.id;
  await repo.deleteMetric(energy, 'Energy');
  const later = (days: number) => new Date(Date.now() + days * 86_400_000);
  await openLocal(db, DEMO, later(6));
  expect((await repo.getDefinitions()).deleted.map((d) => d.def.metric.id)).toEqual([energy]);
  const reopened = await openLocal(db, DEMO, later(8));
  expect((await reopened.getDefinitions()).deleted).toEqual([]);
  expect((await db.query('SELECT 1 FROM metric_values WHERE metric_id = ?', [energy])).length).toBe(0);
  expect(await checkModel(db)).toEqual([]);
});
