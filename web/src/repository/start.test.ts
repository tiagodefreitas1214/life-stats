// The page's database at start: an empty one comes up filled with the demo and marked as the demo's; one already
// made, the user's or the demo's, is opened as it is and never filled (again). One made for another schema version is
// rebuilt as the new demo when it is the demo, and refused, untouched, when it is the user's (ADR 0015).
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import type { SqlDriver } from '../db/driver';
import { checkModel } from '../model/check';
import { OtherSchema, openDatabase, readInfo } from '../model/database';
import { SCHEMA_VERSION } from '../model/schema';
import { demoDaysIn, openLocal } from './start';

const NOON = new Date(2026, 11, 15, 12);

test('an empty database comes up filled with the demo, marked as the demo’s', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, 20, NOON);
  expect((await readInfo(db))?.origin).toBe('demo');
  const days = await repo.getLog();
  expect(days.at(-1)?.day).toBe('2026-12-14');
  expect((days[0]?.day ?? '') >= '2026-11-25').toBe(true);
});

test('a database already in use is never filled', async () => {
  const db = await memoryDriver();
  await openDatabase(db, 'user');
  const repo = await openLocal(db, 20, NOON);
  expect((await readInfo(db))?.origin).toBe('user');
  expect(await repo.getLog()).toEqual([]);
});

test('the demo is filled once: opening it again adds nothing', async () => {
  const db = await memoryDriver();
  await openLocal(db, 20, NOON);
  const count = async () => (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM metric_values'))[0]?.n;
  const before = await count();
  await openLocal(db, 20, new Date(2026, 11, 20, 12));
  expect(await count()).toBe(before);
});

test('the address can ask for a longer demo, within reason', () => {
  expect(demoDaysIn('?demo-days=1825')).toBe(1825);
  expect(demoDaysIn('')).toBe(150);
  for (const wrong of ['?demo-days=', '?demo-days=0', '?demo-days=2.5', '?demo-days=lots', '?demo-days=99999']) {
    expect(demoDaysIn(wrong), wrong).toBe(150);
  }
});

/** A database as an older schema version left it: one old-style table with a row, and its info saying version 1. */
async function olderDatabase(origin: 'demo' | 'user'): Promise<SqlDriver> {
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
  const repo = await openLocal(db, 20, NOON);
  const info = await readInfo(db);
  expect(info).toMatchObject({ origin: 'demo', schema_version: SCHEMA_VERSION });
  expect(await db.query("SELECT id FROM metrics WHERE id = 'old'")).toEqual([]);
  expect((await repo.getLog()).at(-1)?.day).toBe('2026-12-14');
});

test('an older database of the user’s is refused and left exactly as it was', async () => {
  const db = await olderDatabase('user');
  const before = await everything(db);
  const opened = openLocal(db, 20, NOON);
  await expect(opened).rejects.toBeInstanceOf(OtherSchema);
  await expect(opened).rejects.toThrow('It holds your own data, so nothing was changed');
  expect(await everything(db)).toEqual(before);
});

test('opened once an erase is due, the database carries it out before anything reads it; not before', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, 20, NOON);
  const energy = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Energy')!.metric.id;
  await repo.setDeleted(energy, true);
  await repo.requestErase(energy, 'Energy');
  const later = (days: number) => new Date(Date.now() + days * 86_400_000);
  await openLocal(db, 20, later(6));
  expect((await repo.getDefinitions()).deleted.map((d) => d.def.metric.id)).toEqual([energy]);
  const reopened = await openLocal(db, 20, later(8));
  expect((await reopened.getDefinitions()).deleted).toEqual([]);
  expect((await db.query('SELECT 1 FROM metric_values WHERE metric_id = ?', [energy])).length).toBe(0);
  expect(await checkModel(db)).toEqual([]);
});
