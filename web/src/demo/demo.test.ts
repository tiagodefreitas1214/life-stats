// The demo: the same days for the same seed, marked as the demo's in the same transaction as its rows, and data the
// model's checks pass, read through LocalRepository as the page will read it.
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { firstDay } from '../metrics/defs';
import { checkModel } from '../model/check';
import { readInfo } from '../model/database';
import { BUILT_IN_TAGS } from '../model/tags';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import { fakeToday } from '../testing/clock';
import { demoStatements, fillDemo, type DemoOptions } from '.';
import { GOALS } from './goals';
import { EVENTS, METRICS, type DemoMetric } from './metrics';

const TODAY = '2026-12-15';

async function demo(options: Partial<DemoOptions> = {}) {
  const db = await memoryDriver();
  await fillDemo(db, { today: TODAY, ...options });
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  const defs = await repo.getDefinitions();
  const start = defs.metrics.map(firstDay).reduce((a, b) => (b !== null && (a === null || b < a) ? b : a), null);
  return { db, repo, defs, start, days: await repo.getLog() };
}

/**
 * The days with each value under its metric's name, a level by its name and taps summed: ids differ from one
 * database to the next, names don't.
 */
async function byName(options: Partial<DemoOptions> = {}) {
  const { defs, days } = await demo(options);
  const name = new Map(defs.metrics.map((m) => [m.metric.id, m.metric.name]));
  const level = new Map(defs.metrics.flatMap((m) => m.levels.map((l) => [l.id, l.name])));
  return days.map((d) => ({
    day: d.day,
    values: Object.fromEntries(
      Object.entries(d.values).map(([k, v]) => [name.get(k), v.level_id ? level.get(v.level_id) : v.value]),
    ),
    taps: Object.fromEntries(
      Object.entries(d.taps).map(([k, t]) => [name.get(k), t.reduce((sum, x) => sum + x.amount, 0)]),
    ),
  }));
}

test('the same seed gives the same days, and another seed other ones', async () => {
  const once = await byName();
  expect(await byName()).toEqual(once);
  expect(await byName({ seed: 8 })).not.toEqual(once);
});

test('its days end yesterday and go back as far as asked, now and then one left out', async () => {
  fakeToday(TODAY);
  const { start, days } = await demo();
  expect(start).toBe('2026-07-18'); // 150 days before
  expect(days.at(-1)?.day).toBe('2026-12-14');
  expect((days[0]?.day ?? '') >= '2026-07-18').toBe(true);
  expect(days.length).toBeGreaterThan(130);
  expect(days.length).toBeLessThan(150);
});

// Five years of rows, written and read back, take seconds, and more when every test file runs at once: a minute, not
// 20 s, as the other five-year tests (records/pinned.test.ts, stats/agree.test.ts).
test('five years when asked', { timeout: 60_000 }, async () => {
  fakeToday(TODAY);
  const five = await demo({ days: 1825 });
  expect(five.start).toBe('2021-12-16');
  expect(five.days.at(-1)?.day).toBe('2026-12-14');
  expect(five.days.length).toBeGreaterThan(1700);
});

test('its metrics, categories, tags and events, as the page reads them', async () => {
  const { defs, repo } = await demo();
  expect(defs.metrics.map((m) => m.metric.name)).toEqual(METRICS.map((d) => d.metric.name));
  // Each with its own colour, and "Other" last, with no name of its own: the page's word for it.
  expect(defs.categories.map((c) => [c.name, c.color, c.key])).toEqual([
    ['Mind & learning', 'blue', null],
    ['Body & health', 'orange', null],
    ['Home', 'green', null],
    ['Mood', 'violet', null],
    ['', null, 'other'],
  ]);
  expect(defs.settings.eventMarkersOn).toEqual([defs.categories[3]?.id]);
  expect(defs.settings).not.toHaveProperty('dayStartsAtHour'); // 4:00 for everyone, unless stored (ADR 0021)
  expect(defs.settings).not.toHaveProperty('startDate'); // the first day is each metric's own (ADR 0015)
  // Only the tags its events and its goals use have a row.
  const used = BUILT_IN_TAGS.filter(
    (key) => EVENTS.some(([, , , tags]) => tags.includes(key)) || GOALS.some((g) => g.tag === key),
  );
  expect(defs.tags.map((t) => t.key)).toEqual(used);
  const all = await repo.listEvents();
  const events = all.filter((e) => e.kind === 'note');
  expect(all.filter((e) => e.goal).map((e) => [e.title, e.tags])).toEqual([
    ['Finish the photography course with 7', ['art']],
    ['Cook 5 new dishes', ['food']],
    ['I ran my first half marathon', ['sport']],
  ]);
  expect(events.map((e) => [e.title, e.tags])).toEqual(
    EVENTS.map(([, title, , tags]) => [title, tags.slice().sort((a, b) => order(a) - order(b))]),
  );
});

test('most days were logged that same day, some filled in later, and Water’s maker chose the bar (ADR 0021)', async () => {
  const { defs, days, repo } = await demo();
  const same = await repo.getSameDayLogs();
  const logged = days.map((d) => d.day);
  expect(same.filter((day) => !logged.includes(day))).toEqual([]); // only a day with something logged can count
  expect(same.length).toBeLessThan(logged.length);
  expect(same.length).toBeGreaterThan(logged.length * 0.85);
  expect(same.at(-1)).toBe('2026-12-14'); // yesterday: the streak is going
  const looks = defs.metrics.flatMap((m) => m.versions.map((v) => [m.metric.name, v.log_control]));
  expect(looks.filter(([, control]) => control !== null)).toEqual([['Water', 'bar']]);
});

const order = (tag: string) => BUILT_IN_TAGS.indexOf(tag);

test('coffee is a +1 metric: each cup its own row, the day’s total their sum', async () => {
  const { db, defs, days } = await demo();
  const coffee = defs.metrics.find((m) => m.metric.name === 'Coffee')?.metric.id ?? '';
  const cups = days.reduce((sum, d) => sum + (d.taps[coffee] ?? []).reduce((n, t) => n + t.amount, 0), 0);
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
      'bool: blank',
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

test('halfway, Energy goes from 0–5 to 0–10 with its goal converted, and Water’s goal goes up', async () => {
  fakeToday(TODAY);
  const { defs, days } = await demo();
  const half = '2026-10-01'; // 75 of the 150 days before today
  const named = (name: string) => defs.metrics.find((m) => m.metric.name === name)!;
  const energy = named('Energy');
  expect(energy.versions.map((v) => [v.valid_from, v.min, v.max, v.step])).toEqual([
    ['2026-07-18', 0, 5, 1],
    ['2026-10-01', 0, 10, 1],
  ]);
  expect(energy.goals.map((g) => [g.valid_from, g.measure, g.direction, g.target])).toEqual([
    ['2026-07-18', 'average', 'at_least', 3],
    [half, 'average', 'at_least', 6],
  ]);
  expect(named('Water').goals.map((g) => [g.valid_from, g.target, g.ideal])).toEqual([
    ['2026-07-18', 2, 2.5],
    [half, 2.5, 3],
  ]);
  // Each value is logged under the version in force that day, on its own range and step.
  const [v1, v2] = energy.versions;
  const logged = days.flatMap((d) =>
    d.values[energy.metric.id] ? [{ day: d.day, ...d.values[energy.metric.id]! }] : [],
  );
  expect(logged.every((x) => x.version_id === (x.day < half ? v1!.id : v2!.id))).toBe(true);
  const before = logged.filter((x) => x.day < half).map((x) => x.value!);
  expect(Math.max(...before)).toBeLessThanOrEqual(5);
  expect(before.every((n) => Number.isInteger(n))).toBe(true);
  expect(Math.max(...logged.filter((x) => x.day >= half).map((x) => x.value!))).toBeGreaterThan(5);
});

test('its metrics were created and changed through the editor’s planner: each has its history', async () => {
  const { db, defs } = await demo();
  const changes = await db.query<{ metric_id: string; field: string; valid_from: string }>(
    'SELECT metric_id, field, valid_from FROM metric_changes ORDER BY created_at',
  );
  const of = (name: string) => {
    const id = defs.metrics.find((m) => m.metric.name === name)!.metric.id;
    return changes.filter((c) => c.metric_id === id).map((c) => [c.field, c.valid_from]);
  };
  expect(of('Energy')).toEqual([
    ['create', '2026-07-18'],
    ['edit', '2026-10-01'],
  ]);
  expect(of('Water')).toEqual([
    ['create', '2026-07-18'],
    ['edit', '2026-10-01'],
  ]);
  expect(of('Sleep')).toEqual([['create', '2026-07-18']]);
  expect(changes.filter((c) => c.field === 'create')).toHaveLength(METRICS.length);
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
