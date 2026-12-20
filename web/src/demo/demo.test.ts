// The demo: the same days for the same seed, marked as the demo's in the same transaction as its rows, and data the
// model's checks pass, read through LocalRepository as the page will read it.
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { checkModel } from '../model/check';
import { readInfo } from '../model/database';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import { fakeToday } from '../testing/clock';
import { demoStatements, fillDemo, type DemoOptions } from '.';
import { EVENTS, METRICS } from './metrics';

const TODAY = '2026-12-15';

async function demo(options: Partial<DemoOptions> = {}) {
  const db = await memoryDriver();
  await fillDemo(db, { today: TODAY, ...options });
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  return { db, repo, config: await repo.getConfig(), days: await repo.getDays() };
}

/** The days with each value under its metric's name: ids differ from one database to the next, names don't. */
async function byName(options: Partial<DemoOptions> = {}) {
  const { config, days } = await demo(options);
  const name = new Map(config.metrics.map((m) => [m.key, m.label]));
  return days.map((d) => ({
    day: d.day,
    values: Object.fromEntries(Object.entries(d.values).map(([k, v]) => [name.get(k), v])),
  }));
}

test('the same seed gives the same days, and another seed other ones', async () => {
  const once = await byName();
  expect(await byName()).toEqual(once);
  expect(await byName({ seed: 8 })).not.toEqual(once);
});

test('its days end yesterday and go back as far as asked, now and then one left out', async () => {
  fakeToday(TODAY);
  const { config, days } = await demo();
  expect(config.startDate).toBe('2026-07-18'); // 150 days before
  expect(days.at(-1)?.day).toBe('2026-12-14');
  expect((days[0]?.day ?? '') >= '2026-07-18').toBe(true);
  expect(days.length).toBeGreaterThan(130);
  expect(days.length).toBeLessThan(150);
  const five = await demo({ days: 1825 });
  expect(five.config.startDate).toBe('2021-12-16');
  expect(five.days.length).toBeGreaterThan(1700);
});

test('its metrics, categories, tags and events, as the page reads them', async () => {
  const { config, repo } = await demo();
  expect(config.metrics.map((m) => m.label)).toEqual(METRICS.map((d) => d.metric.name));
  expect(config.categories?.map((c) => c.label)).toEqual(['Mind & learning', 'Body & health', 'Home', 'Mood']);
  expect(config.eventMarkersOn).toEqual([config.categories?.[3]?.key]);
  expect(config.dayStartsAtHour).toBe(4);
  expect(config.eventTags?.map((t) => t.key)).toEqual(['milestone', 'change', 'health', 'travel', 'work', 'social']);
  const events = await repo.listEvents();
  expect(events.map((e) => [e.title, e.tags])).toEqual(
    EVENTS.map(([, title, , tags]) => [title, tags.slice().sort((a, b) => order(a) - order(b))]),
  );
});

const TAG_ORDER = ['milestone', 'change', 'health', 'travel', 'work', 'social'];
const order = (tag: string) => TAG_ORDER.indexOf(tag);

test('coffee is a +1 metric: each cup its own row, the day’s total their sum', async () => {
  const { db, config, days } = await demo();
  const coffee = config.metrics.find((m) => m.label === 'Coffee')?.key ?? '';
  const cups = days.reduce((sum, d) => sum + Number(d.values[coffee] ?? 0), 0);
  const [rows] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM metric_increments WHERE amount = 1');
  expect(rows?.n).toBe(cups);
  expect(cups).toBeGreaterThan(150);
});

test('it is marked as the demo’s in the one transaction that writes it, and passes the model’s checks', async () => {
  const statements = demoStatements({ today: TODAY });
  const db = await memoryDriver();
  // The transaction failing at its very end leaves nothing: no tables, so no mark either.
  await expect(db.batch([...statements, { sql: 'INSERT INTO no_such_table VALUES (1)' }])).rejects.toThrow();
  expect(await readInfo(db)).toBeNull();
  await db.batch(statements);
  expect((await readInfo(db))?.origin).toBe('demo');
  expect(await checkModel(db)).toEqual([]);
});
