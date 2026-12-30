// database_info: the local profile id is made once and kept; the origin says demo or user; a database of another
// schema version is refused; and making a database with its first rows is one transaction.
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { isUuid } from './ids';
import { OtherSchema, createStatements, newInfo, openDatabase, readInfo } from './database';
import { insert, SCHEMA_VERSION } from './schema';
import { makeRows } from './rows';

test('the profile id is made once, when the database is made, and every later open reuses it', async () => {
  const db = await memoryDriver();
  expect(await readInfo(db)).toBeNull();
  const first = await openDatabase(db, 'user');
  expect(isUuid(first.profile_id)).toBe(true);
  expect(isUuid(first.device_id)).toBe(true);
  expect(first.profile_id).not.toBe(first.device_id);
  const again = await openDatabase(db, 'demo');
  expect(again).toEqual(first);
  expect(again.origin).toBe('user');
});

test('two databases get two profiles', async () => {
  const a = await openDatabase(await memoryDriver(), 'user');
  const b = await openDatabase(await memoryDriver(), 'user');
  expect(a.profile_id).not.toBe(b.profile_id);
});

test('the demo marks its database demo in the same transaction as its rows, or nothing is made', async () => {
  const db = await memoryDriver();
  const statements = createStatements(newInfo('demo'));
  const profile = String(statements.at(-1)!.params![3]);
  const rows = makeRows(profile, '2026-12-19T20:30:00.000Z');
  await db.batch([...statements, insert('categories', rows.category({ name: 'Body' }))]);
  expect((await readInfo(db))!.origin).toBe('demo');

  const broken = await memoryDriver();
  await expect(
    broken.batch([...createStatements(newInfo('demo')), { sql: 'INSERT INTO no_such_table VALUES (1)' }]),
  ).rejects.toThrow();
  expect(await readInfo(broken)).toBeNull();
});

test('a database of another schema version is refused, with what to do, and the user’s is told nothing changed', async () => {
  for (const [origin, version] of [
    ['user', SCHEMA_VERSION - 1],
    ['user', SCHEMA_VERSION + 1],
    ['demo', SCHEMA_VERSION - 1],
  ] as const) {
    const db = await memoryDriver();
    await openDatabase(db, origin);
    await db.batch([{ sql: `UPDATE database_info SET schema_version = ${version} WHERE id = 'database'` }]);
    const refused = openDatabase(db, origin);
    await expect(refused).rejects.toBeInstanceOf(OtherSchema);
    await expect(refused).rejects.toThrow(
      new RegExp(`schema version ${version}, and this app reads version ${SCHEMA_VERSION}.*start again`),
    );
    if (origin === 'user') await expect(refused).rejects.toThrow('It holds your own data, so nothing was changed');
  }
});
