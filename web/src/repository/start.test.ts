// The page's database at start: an empty one comes up filled with the demo and marked as the demo's; one already
// made, the user's or the demo's, is opened as it is and never filled (again).
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { openDatabase, readInfo } from '../model/database';
import { demoDaysIn, openLocal } from './start';

const NOON = new Date(2026, 11, 15, 12);

test('an empty database comes up filled with the demo, marked as the demo’s', async () => {
  const db = await memoryDriver();
  const repo = await openLocal(db, 20, NOON);
  expect((await readInfo(db))?.origin).toBe('demo');
  const days = await repo.getDays();
  expect(days.at(-1)?.day).toBe('2026-12-14');
  expect((days[0]?.day ?? '') >= '2026-11-25').toBe(true);
});

test('a database already in use is never filled', async () => {
  const db = await memoryDriver();
  await openDatabase(db, 'user');
  const repo = await openLocal(db, 20, NOON);
  expect((await readInfo(db))?.origin).toBe('user');
  expect(await repo.getDays()).toEqual([]);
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
