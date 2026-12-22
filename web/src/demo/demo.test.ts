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
import { EVENTS, METRICS, type DemoMetric } from './metrics';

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

/** What kind of goal a demo metric has, as ADR 0015's goals table names them. */
function goalKind(goal: DemoMetric['goal']): string | null {
  if (!goal) return null;
  if (goal.direction === 'none') return 'none at all';
  if (goal.measure === 'total' || goal.measure === 'average') return goal.measure;
  if (goal.days_count != null) return 'number of days';
  return goal.direction === 'between' ? 'between' : goal.direction === 'at_most' ? 'stay under' : 'reach';
}

/** Which days a demo goal asks for. */
function whichDays(goal: DemoMetric['goal']): string | null {
  if (!goal || goal.measure === 'total' || goal.measure === 'average' || goal.direction === 'none') return null;
  if (goal.weekdays != null) return 'set weekdays';
  if (goal.every_days != null) return 'every N days';
  if (goal.days_count != null) return `X days a ${goal.period}`;
  return 'every day';
}

/** What a demo metric's day shows with nothing logged, as the spec's "When nothing is logged" table names it. */
function whenBlank({ version: v }: DemoMetric): string {
  if (v.required) return 'required';
  const typed = v.input === 'increment' ? 'with +1' : 'typed';
  if (v.type === 'number') return `${typed} amount: ${v.when_blank === 'default' ? 0 : (v.when_blank ?? 'blank')}`;
  return `${v.type}: ${v.when_blank ?? 'blank'}`;
}

test('between them the demo’s metrics show every kind of goal, of "which days" and of a day with nothing logged', () => {
  const all = (f: (d: DemoMetric) => string | null) => new Set(METRICS.map(f).filter((x) => x !== null));
  expect(all((d) => goalKind(d.goal))).toEqual(
    new Set(['reach', 'stay under', 'between', 'total', 'average', 'number of days', 'none at all']),
  );
  expect(all((d) => whichDays(d.goal))).toEqual(
    new Set(['every day', 'set weekdays', 'X days a week', 'X days a month', 'every N days']),
  );
  // A total and an average per week, an average per month; "at most" a number of days too.
  expect(all((d) => (d.goal?.measure === 'day' ? null : (d.goal?.period ?? null)))).toEqual(new Set(['week', 'month']));
  expect(METRICS.some((d) => d.goal?.days_limit === 'at_most')).toBe(true);
  expect(METRICS.some((d) => d.goal?.ideal != null && d.goal.days_count != null)).toBe(true);
  expect(METRICS.some((d) => d.goal?.direction === 'none' && d.goal.strict === 1)).toBe(true);
  expect(all(whenBlank)).toEqual(
    new Set([
      'required',
      'bool: default',
      'with +1 amount: 0',
      'level: default',
      'level: blank',
      'typed amount: blank',
      'typed amount: 0',
      'typed amount: last',
      'scale: blank',
    ]),
  );
  expect(METRICS).toHaveLength(23);
});

test('it stores only what was logged: no row holds what an optional day shows anyway', async () => {
  const { db } = await demo();
  const defaults = await db.query(
    `SELECT m.name, v.day FROM metric_values v
       JOIN metric_versions ver ON ver.id = v.version_id JOIN metrics m ON m.id = v.metric_id
     WHERE ver.required = 0 AND ver.when_blank = 'default' AND (
       (ver.type = 'level' AND v.level_id = (SELECT id FROM metric_levels l WHERE l.metric_id = v.metric_id
                                             ORDER BY l.score LIMIT 1))
       OR (ver.type <> 'level' AND v.value = ver.empty_value))`,
  );
  expect(defaults).toEqual([]);
  const [noTaps] = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM metric_increments WHERE amount = 0');
  expect(noTaps?.n).toBe(0);
  // A required metric is answered on every day that was logged at all, its first level included.
  const [alcohol] = await db.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM metric_values v JOIN metrics m ON m.id = v.metric_id
       JOIN metric_levels l ON l.id = v.level_id WHERE m.name = 'Alcohol' AND l.name = 'None'`,
  );
  expect(alcohol?.n).toBeGreaterThan(50);
});
