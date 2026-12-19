// checkModel finds what SQL no longer refuses under PowerSync's client rules: links to rows that don't exist,
// duplicates, ids not derived from their parts, values outside their set, malformed days and times, a value whose
// version or level is another metric's, a metric with no version, and chains that go round in a circle.
import { beforeEach, expect, test } from 'vitest';
import { testModel, type TestModel } from '../testing/model';
import { checkModel } from './check';
import { newId } from './ids';
import type { MetricRow, MetricVersionRow } from './types';

let m: TestModel;
let metric: MetricRow;
let version: MetricVersionRow;

beforeEach(async () => {
  m = await testModel();
  metric = m.rows.metric({ name: 'Sleep' });
  version = m.rows.version(metric.id, '2026-01-01');
  await m.write(['metrics', metric], ['metric_versions', version]);
});

const problems = async () => (await checkModel(m.db)).map((p) => `${p.table}: ${p.problem}`);

test('a clean model has no problems', async () => {
  const goal = m.rows.yearGoal(2026, 'checklist', 'Visit three countries');
  await m.write(
    ['metric_values', m.rows.value(metric.id, '2026-03-01', version.id, 7.5)],
    ['year_goals', goal],
    ['goal_items', m.rows.goalItem(goal.id, 'Spain', 0)],
    ['user_settings', m.rows.userSetting('language', 'en')],
  );
  expect(await problems()).toEqual([]);
});

test('a link to a row that does not exist', async () => {
  await m.write(['metric_values', m.rows.value(newId(), '2026-03-01', version.id, 1)]);
  expect(await problems()).toContain("metric_values: metric_id names a metrics row that doesn't exist");
});

test('two live rows where one is allowed, and an id not derived from its parts', async () => {
  const one = m.rows.value(metric.id, '2026-03-01', version.id, 7);
  await m.write(['metric_values', one], ['metric_values', { ...one, id: newId(), value: 8 }]);
  expect(await problems()).toEqual(
    expect.arrayContaining([
      'metric_values: its id is not derived from its parts',
      'metric_values: a second live row for the same metric_id and day',
    ]),
  );
});

test('a deleted duplicate is not a duplicate', async () => {
  await m.write(['metric_goals', m.rows.goal(metric.id, '2026-01-01', { target: 7, deleted_at: metric.created_at })]);
  await m.write(['metric_goals', m.rows.goal(metric.id, '2026-01-01', { target: 8 })]);
  expect(await problems()).toEqual([]);
});

test('a value outside its closed set', async () => {
  await m.write(['metrics', m.rows.metric({ name: 'X', state: 'gone' as never })]);
  expect(await problems()).toEqual(expect.arrayContaining(["metrics: state can't be gone"]));
});

test('a day or a time in the wrong form', async () => {
  await m.write(
    ['metric_values', m.rows.value(metric.id, '1/3/2026', version.id, 1)],
    ['events', m.rows.event('2026-03-01', { created_at: '2026-03-01 10:00' })],
  );
  expect(await problems()).toEqual(
    expect.arrayContaining([
      'metric_values: day is not a day: 1/3/2026',
      'events: created_at is not a UTC time: 2026-03-01 10:00',
    ]),
  );
});

test("a value whose version or level is another metric's", async () => {
  const other = m.rows.metric({ name: 'Mood' });
  const otherVersion = m.rows.version(other.id, '2026-01-01', { type: 'level' });
  const otherLevel = m.rows.level(other.id, 0, 'Low');
  await m.write(
    ['metrics', other],
    ['metric_versions', otherVersion],
    ['metric_levels', otherLevel],
    ['metric_values', m.rows.value(metric.id, '2026-03-01', otherVersion.id, 0, { level_id: otherLevel.id })],
  );
  expect(await problems()).toEqual(
    expect.arrayContaining([
      'metric_values: version_id belongs to another metric',
      'metric_values: level_id belongs to another metric',
    ]),
  );
});

test('a metric with no version', async () => {
  await m.write(['metrics', m.rows.metric({ name: 'Unmeasured' })]);
  expect(await problems()).toContain('metrics: it has no version, so nothing says how it is measured');
});

test('a chain that goes round in a circle', async () => {
  const a = m.rows.metric({ name: 'A' });
  const b = m.rows.metric({ name: 'B' });
  await m.write(
    ['metrics', a],
    ['metrics', b],
    ['metric_versions', m.rows.version(a.id, '2026-01-01')],
    ['metric_versions', m.rows.version(b.id, '2026-01-01')],
    ['metric_chains', m.rows.chain(a.id, b.id)],
    ['metric_chains', m.rows.chain(b.id, a.id)],
  );
  expect(await problems()).toContain('metric_chains: its chain goes round in a circle');
});

test('ids and user ids that are not UUIDs', async () => {
  await m.write(['tags', { ...m.rows.tag({ name: 'Health' }), id: 'tag-1', user_id: 'me' }]);
  expect(await problems()).toEqual(
    expect.arrayContaining(['tags: its id is not a UUID', 'tags: its user_id is not a UUID']),
  );
});
