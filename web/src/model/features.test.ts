// One test per feature in ADR 0013's map: each writes its sample the way the app will, reads it back, and checkModel
// finds nothing wrong. The test names are the map's rows.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { testModel, type TestModel } from '../testing/model';
import { checkModel } from './check';
import { createStatements, newInfo, readInfo } from './database';
import { derivedId } from './ids';
import { schemaStatements } from './schema';
import { costOn, dayTotal, goalOn, pausedOn, versionOn } from './read';
import { makeRows } from './rows';
import type { MetricRow, MetricVersionRow } from './types';

let m: TestModel;
let metric: MetricRow;
let v1: MetricVersionRow;

beforeEach(async () => {
  m = await testModel();
  metric = m.rows.metric({ name: 'Reading' });
  v1 = m.rows.version(metric.id, '2026-01-01', { type: 'number', unit: 'pages' });
  await m.write(['metrics', metric], ['metric_versions', v1]);
});

afterEach(async () => {
  expect(await checkModel(m.db)).toEqual([]);
});

describe('Phase 5: the metric lifecycle', () => {
  test('measurement versions: a change of how a metric is measured starts a version; old values keep theirs', async () => {
    const v2 = m.rows.version(metric.id, '2026-06-01', { type: 'number', unit: 'minutes' });
    await m.write(
      ['metric_versions', v2],
      ['metric_values', m.rows.value(metric.id, '2026-05-31', v1.id, 30)],
      ['metric_values', m.rows.value(metric.id, '2026-06-01', v2.id, 45)],
    );
    expect((await versionOn(m.db, metric.id, '2026-05-31'))!.unit).toBe('pages');
    expect((await versionOn(m.db, metric.id, '2026-06-01'))!.unit).toBe('minutes');
    const values = await m.db.query('SELECT day, value, version_id FROM metric_values ORDER BY day');
    expect(values).toEqual([
      { day: '2026-05-31', value: 30, version_id: v1.id },
      { day: '2026-06-01', value: 45, version_id: v2.id },
    ]);
  });

  test('levels with ids: renaming or reordering a level keeps what was logged; a retired level stays', async () => {
    const mood = m.rows.metric({ name: 'Mood' });
    const version = m.rows.version(mood.id, '2026-01-01', { type: 'level' });
    const low = m.rows.level(mood.id, 0, 'Low');
    const high = m.rows.level(mood.id, 1, 'High');
    await m.write(
      ['metrics', mood],
      ['metric_versions', version],
      ['metric_levels', low],
      ['metric_levels', high],
      ['metric_levels', m.rows.level(mood.id, 2, 'Okay')], // two stay in use once Low retires
      ['metric_values', m.rows.value(mood.id, '2026-03-01', version.id, null, { level_id: high.id })],
    );
    await m.run(
      { sql: 'UPDATE metric_levels SET name = ?, position = 0 WHERE id = ?', params: ['Great', high.id] },
      { sql: 'UPDATE metric_levels SET position = 1, retired_from = ? WHERE id = ?', params: ['2026-04-01', low.id] },
    );
    const [logged] = await m.db.query(
      `SELECT l.name, l.score, v.value FROM metric_values v JOIN metric_levels l ON l.id = v.level_id`,
    );
    expect(logged).toEqual({ name: 'Great', score: 1, value: null });
    expect(await m.db.query('SELECT name, retired_from FROM metric_levels WHERE id = ?', [low.id])).toEqual([
      { name: 'Low', retired_from: '2026-04-01' },
    ]);
  });

  test('goal history: a goal change applies from its day; earlier days keep the goal they had', async () => {
    await m.write(
      ['metric_goals', m.rows.goal(metric.id, '2026-01-01', { target: 20 })],
      ['metric_goals', m.rows.goal(metric.id, '2026-07-01', { target: 30, period: 'week', measure: 'total' })],
      ['metric_goals', m.rows.goal(metric.id, '2026-10-01')],
      ['metric_goals', m.rows.goal(metric.id, '2027-01-01', { measure: 'total', target: 5000, period: 'year' })],
    );
    expect((await goalOn(m.db, metric.id, '2026-06-30'))!.target).toBe(20);
    expect(await goalOn(m.db, metric.id, '2026-07-01')).toMatchObject({ target: 30, period: 'week', measure: 'total' });
    expect(await goalOn(m.db, metric.id, '2026-10-01')).toBeNull();
    expect(await goalOn(m.db, metric.id, '2025-12-31')).toBeNull();
    // A goal can be measured over a year too (5000 pages in 2027).
    expect(await goalOn(m.db, metric.id, '2027-03-01')).toMatchObject({ target: 5000, period: 'year' });
  });

  test('lifecycle: paused (with its days), archived, deleted with its values kept; nothing erases by itself', async () => {
    await m.write(
      ['metric_values', m.rows.value(metric.id, '2026-03-01', v1.id, 10)],
      ['metric_pauses', m.rows.pause(metric.id, '2026-04-01', { to_day: '2026-04-10' })],
    );
    expect(await pausedOn(m.db, metric.id, '2026-04-05')).toBe(true);
    expect(await pausedOn(m.db, metric.id, '2026-04-11')).toBe(false);
    await m.run({
      sql: "UPDATE metrics SET state = 'archived', archived_at = ?, deleted_at = ? WHERE id = ?",
      params: ['2026-05-01T10:00:00.000Z', '2026-06-01T10:00:00.000Z', metric.id],
    });
    expect(await m.db.query('SELECT value FROM metric_values WHERE deleted_at IS NULL')).toEqual([{ value: 10 }]);
    // No column anywhere schedules an erase: erasing is only an explicit request (next test).
    expect(
      schemaStatements()
        .map((s) => s.sql)
        .join('\n'),
    ).not.toMatch(/erase_after|expires|ttl/i);
  });

  test('erasing: only an explicit request, cancellable within its undo window', async () => {
    const request = m.rows.eraseRequest('metric', metric.id);
    await m.write(['erase_requests', request]);
    await m.run({
      sql: 'UPDATE erase_requests SET cancelled_at = ? WHERE id = ?',
      params: [request.requested_at, request.id],
    });
    expect(await m.db.query('SELECT COUNT(*) AS n FROM metrics')).toEqual([{ n: 1 }]);
  });

  test('change log: each change to a metric, with the device that made it and the day it applies from', async () => {
    await m.write([
      'metric_changes',
      m.rows.change(metric.id, m.info.device_id, 'goal', {
        before: JSON.stringify({ target: 20 }),
        after: JSON.stringify({ target: 30 }),
        valid_from: '2026-07-01',
      }),
    ]);
    const [change] = await m.db.query('SELECT field, before, after, device_id FROM metric_changes');
    expect(change).toEqual({
      field: 'goal',
      before: '{"target":20}',
      after: '{"target":30}',
      device_id: m.info.device_id,
    });
  });

  test("each value's version and source", async () => {
    await m.write(
      ['metric_values', m.rows.value(metric.id, '2026-03-01', v1.id, 10)],
      ['metric_values', m.rows.value(metric.id, '2026-03-02', v1.id, 12, { source: 'import' })],
    );
    expect(await m.db.query('SELECT version_id, source FROM metric_values ORDER BY day')).toEqual([
      { version_id: v1.id, source: 'manual' },
      { version_id: v1.id, source: 'import' },
    ]);
  });

  test('two devices logging the same metric on the same day write the same row', () => {
    const otherDevice = makeRows(m.info.profile_id, '2026-12-19T21:00:00.000Z');
    expect(otherDevice.value(metric.id, '2026-03-01', v1.id, 9).id).toBe(
      m.rows.value(metric.id, '2026-03-01', v1.id, 7).id,
    );
  });

  test('done and skipped days: per metric, and the whole day', async () => {
    await m.write(
      ['day_marks', m.rows.mark('2026-03-01', metric.id, 'skipped')],
      ['day_marks', m.rows.mark('2026-03-02', null, 'done')],
    );
    expect(await m.db.query('SELECT day, metric_id, mark FROM day_marks ORDER BY day')).toEqual([
      { day: '2026-03-01', metric_id: metric.id, mark: 'skipped' },
      { day: '2026-03-02', metric_id: null, mark: 'done' },
    ]);
  });

  test("+1 increments: two devices' taps on the same day both count, and a hand correction lands on the total", async () => {
    const water = m.rows.metric({ name: 'Water' });
    const version = m.rows.version(water.id, '2026-01-01', {
      input: 'increment',
      increment: 1,
      unit: 'glasses',
    });
    const phone = makeRows(m.info.profile_id, '2026-03-01T09:00:00.000Z');
    const laptop = makeRows(m.info.profile_id, '2026-03-01T09:00:00.000Z');
    await m.write(['metrics', water], ['metric_versions', version]);
    // Offline on both: each tap is its own row with its own id, so syncing them later loses none.
    const taps = [phone, phone, laptop].map((r) => r.increment(water.id, '2026-03-01', version.id, 1));
    expect(new Set(taps.map((t) => t.id)).size).toBe(3);
    await m.write(...taps.map((t) => ['metric_increments', t] as ['metric_increments', typeof t]));
    expect(await dayTotal(m.db, water.id, '2026-03-01')).toBe(3);
    // The user says it was 5: one more row for the difference.
    await m.write(['metric_increments', m.rows.increment(water.id, '2026-03-01', version.id, 2, { source: 'manual' })]);
    expect(await dayTotal(m.db, water.id, '2026-03-01')).toBe(5);
    // Undoing a tap deletes its row.
    await m.run({
      sql: 'UPDATE metric_increments SET deleted_at = ? WHERE id = ?',
      params: ['2026-03-01T10:00:00.000Z', taps[0]!.id],
    });
    expect(await dayTotal(m.db, water.id, '2026-03-01')).toBe(4);
    expect(await dayTotal(m.db, water.id, '2026-03-02')).toBeNull();
  });

  test('groups and order: categories, and lists where a metric can be in several, each in its own order', async () => {
    const body = m.rows.category({ name: 'Body', position: 0 });
    const morning = m.rows.list({ name: 'Morning', position: 0 });
    const evening = m.rows.list({ name: 'Evening', position: 1 });
    await m.write(
      ['categories', body],
      ['lists', morning],
      ['lists', evening],
      ['list_metrics', m.rows.listMetric(morning.id, metric.id, { position: 2 })],
      ['list_metrics', m.rows.listMetric(evening.id, metric.id, { position: 0 })],
    );
    await m.run({ sql: 'UPDATE metrics SET category_id = ?, position = 3 WHERE id = ?', params: [body.id, metric.id] });
    const placed = await m.db.query(
      `SELECT l.name, lm.position FROM list_metrics lm JOIN lists l ON l.id = lm.list_id WHERE lm.metric_id = ? ORDER BY l.position`,
      [metric.id],
    );
    expect(placed).toEqual([
      { name: 'Morning', position: 2 },
      { name: 'Evening', position: 0 },
    ]);
  });

  test('priority, chaining and templates', async () => {
    const coffee = m.rows.metric({ name: 'Coffee', priority: 'low', template_key: 'coffee' });
    await m.write(
      ['metrics', coffee],
      ['metric_versions', m.rows.version(coffee.id, '2026-01-01', { type: 'bool' })],
      ['metric_chains', m.rows.chain(metric.id, coffee.id)],
    );
    await m.run({ sql: "UPDATE metrics SET priority = 'high' WHERE id = ?", params: [metric.id] });
    const [chain] = await m.db.query(
      `SELECT a.name AS cue, b.name AS next, b.priority, a.template_key FROM metric_chains c
       JOIN metrics a ON a.id = c.after_metric_id JOIN metrics b ON b.id = c.metric_id`,
    );
    expect(chain).toEqual({ cue: 'Coffee', next: 'Reading', priority: 'high', template_key: 'coffee' });
    // A metric follows at most one cue: its chain row's id comes from the metric alone.
    expect(m.rows.chain(metric.id, metric.id).id).toBe(derivedId('chain', metric.id));
  });
});

describe('Year goals', () => {
  test('each kind, written in on the day it was done: a sum, a value, an average, a checklist, done once', async () => {
    const r = m.rows;
    const [first, last_day] = ['2026-01-01', '2026-12-31'];
    const books = r.yearGoal('sum', 'Read 30 books', first, { last_day, target: 30, unit: 'books' });
    const weight = r.yearGoal('value', 'Weigh 75 kg', first, {
      last_day,
      target: 75,
      unit: 'kg',
      direction: 'down',
      counts: 'end',
      start_value: 82,
    });
    const run = r.yearGoal('value', 'Run 10 km under 50:00', first, {
      target: 3000,
      time_format: 'ms',
      direction: 'down',
      counts: 'any',
    });
    const course = r.yearGoal('average', 'Finish the course with 8', first, { last_day, target: 8, direction: 'up' });
    const trips = r.yearGoal('checklist', 'Three countries', first);
    const book = r.yearGoal('once', 'Publish the book', first);
    await m.write(
      ...[books, weight, run, course, trips, book].map((g) => ['year_goals', g] as ['year_goals', typeof g]),
      ['goal_entries', r.goalEntry(books.id, '2026-02-01', 2)],
      ['goal_entries', r.goalEntry(books.id, '2026-03-01', 3)],
      ['goal_entries', r.goalEntry(weight.id, '2026-02-01', 80)],
      ['goal_entries', r.goalEntry(weight.id, '2026-03-01', 79)],
      ['goal_entries', r.goalEntry(run.id, '2026-04-01', 3120)],
      ['goal_entries', r.goalEntry(run.id, '2026-05-01', 2940)],
      ['goal_entries', r.goalEntry(course.id, '2026-02-10', 7)],
      ['goal_items', r.goalItem(trips.id, 'Spain', 0, { done_on: '2026-04-10' })],
      ['goal_items', r.goalItem(trips.id, 'Japan', 1)],
    );
    await m.run({
      sql: "UPDATE year_goals SET done_on = '2026-09-01', done_words = 'My book is out' WHERE id = ?",
      params: [book.id],
    });
    const progress = await m.db.query(
      `SELECT g.name, SUM(e.amount) AS total, MIN(e.amount) AS best FROM year_goals g
       JOIN goal_entries e ON e.goal_id = g.id AND e.deleted_at IS NULL GROUP BY g.id ORDER BY g.name`,
    );
    expect(progress).toEqual([
      { name: 'Finish the course with 8', total: 7, best: 7 },
      { name: 'Read 30 books', total: 5, best: 2 },
      { name: 'Run 10 km under 50:00', total: 6060, best: 2940 },
      { name: 'Weigh 75 kg', total: 159, best: 79 },
    ]);
    expect(await m.db.query('SELECT name, done_on FROM goal_items ORDER BY position')).toEqual([
      { name: 'Spain', done_on: '2026-04-10' },
      { name: 'Japan', done_on: null },
    ]);
  });

  test('tags are shared by the timeline and year goals: an event has several, a goal one or none', async () => {
    const travel = m.rows.tag({ name: 'Trips by train' });
    const goal = m.rows.yearGoal('once', 'See the sea', '2026-01-01', { tag_id: travel.id });
    const event = m.rows.event('2026-04-10', { title: 'Madrid' });
    await m.write(
      ['tags', travel],
      ['year_goals', goal],
      ['events', event],
      ['event_tags', m.rows.eventTag(event.id, travel.id)],
    );
    const tagged = await m.db.query(
      `SELECT 'event' AS what FROM event_tags WHERE tag_id = ? UNION ALL SELECT 'goal' FROM year_goals WHERE tag_id = ?`,
      [travel.id, travel.id],
    );
    expect(tagged).toEqual([{ what: 'event' }, { what: 'goal' }]);
  });

  test("reaching a goal makes one timeline event with the goal's tag, even from two devices", async () => {
    const health = m.rows.tag({ key: 'health', position: 0 });
    const goal = m.rows.yearGoal('once', 'Run a marathon', '2026-01-01', { tag_id: health.id });
    // Both devices mark it reached offline: the event and its tags have ids derived from the goal, so they meet.
    const reached = (rows: typeof m.rows) => {
      const day = '2026-10-12';
      const event = rows.event(day, { kind: 'goal_reached', goal_id: goal.id, title: goal.name, goal_day: day });
      return { event, tag: rows.eventTag(event.id, health.id) };
    };
    const here = reached(m.rows);
    const there = reached(makeRows(m.info.profile_id, '2026-10-12T19:00:00.000Z'));
    expect(there.event.id).toBe(here.event.id);
    expect(there.tag.id).toBe(here.tag.id);
    await m.write(['tags', health], ['year_goals', goal], ['events', here.event], ['event_tags', here.tag]);
    const events = await m.db.query(
      `SELECT e.kind, e.goal_id, t.key FROM events e JOIN event_tags et ON et.event_id = e.id JOIN tags t ON t.id = et.tag_id`,
    );
    expect(events).toEqual([{ kind: 'goal_reached', goal_id: goal.id, key: 'health' }]);
  });

  test('year goals and timeline events are classified by tags only, never by category', async () => {
    for (const table of ['year_goals', 'events']) {
      const columns = await m.db.query<{ name: string }>(`PRAGMA table_info(${table})`);
      expect(
        columns.map((c) => c.name),
        table,
      ).not.toContain('category_id');
    }
  });

  test('a goal has a term of its own, is not linked to metrics, and stores no state: it is worked out', async () => {
    const goals = await m.db.query<{ name: string }>('PRAGMA table_info(year_goals)');
    const names = goals.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['first_day', 'last_day', 'done_on', 'abandoned_on']));
    for (const gone of ['metric_id', 'year', 'state', 'archived_at', 'progress']) expect(names).not.toContain(gone);
  });

  test('a goal has a History of its own, with the device that made each change', async () => {
    const goal = m.rows.yearGoal('once', 'Run a marathon', '2026-01-01');
    const change = m.rows.goalChange(goal.id, m.info.device_id, 'edit', { before: '{}', after: '{}' });
    await m.write(['year_goals', goal], ['goal_changes', change]);
    expect(await m.db.query('SELECT goal_id, device_id, field FROM goal_changes')).toEqual([
      { goal_id: goal.id, device_id: m.info.device_id, field: 'edit' },
    ]);
  });
});

describe('Phase 6: quitting', () => {
  test('a quit period ended by a relapse, and a cost with its history', async () => {
    const smoking = m.rows.metric({ name: 'Smoking', better: 'lower' });
    const relapse = m.rows.event('2026-05-20', { kind: 'relapse', metric_id: smoking.id });
    await m.write(
      ['metrics', smoking],
      ['metric_versions', m.rows.version(smoking.id, '2026-01-01', { type: 'bool' })],
      ['events', relapse],
      [
        'quit_periods',
        m.rows.quitPeriod(smoking.id, '2026-01-10', {
          started_at: '2026-01-10T08:00:00.000Z',
          ended_on: '2026-05-20',
          relapse_event_id: relapse.id,
        }),
      ],
      ['quit_periods', m.rows.quitPeriod(smoking.id, '2026-05-21')],
      ['metric_costs', m.rows.cost(smoking.id, '2026-01-10', 6, { period: 'day' })],
      ['metric_costs', m.rows.cost(smoking.id, '2026-04-01', 6.5, { period: 'day' })],
    );
    expect((await costOn(m.db, smoking.id, '2026-03-31'))!.amount).toBe(6);
    expect((await costOn(m.db, smoking.id, '2026-04-01'))!.amount).toBe(6.5);
    expect(await m.db.query('SELECT started_on, ended_on FROM quit_periods ORDER BY started_on')).toEqual([
      { started_on: '2026-01-10', ended_on: '2026-05-20' },
      { started_on: '2026-05-21', ended_on: null },
    ]);
  });
});

describe('Sync, later', () => {
  test('every synced row carries the profile id, from the first write', async () => {
    const goal = m.rows.yearGoal('once', 'X', '2026-01-01');
    await m.write(['year_goals', goal], ['user_settings', m.rows.userSetting('language', 'es')]);
    for (const table of ['metrics', 'metric_versions', 'year_goals', 'user_settings']) {
      const users = await m.db.query<{ user_id: string }>(`SELECT DISTINCT user_id FROM ${table}`);
      expect(users, table).toEqual([{ user_id: m.info.profile_id }]);
    }
  });

  test('ids never change: an update keeps the id and moves updated_at, never created_at', async () => {
    await m.run({
      sql: 'UPDATE metrics SET name = ?, updated_at = ? WHERE id = ?',
      params: ['Reading (books)', '2026-12-20T08:00:00.000Z', metric.id],
    });
    expect(await m.db.query('SELECT id, created_at, updated_at FROM metrics')).toEqual([
      { id: metric.id, created_at: metric.created_at, updated_at: '2026-12-20T08:00:00.000Z' },
    ]);
  });

  test('the database says whether it holds the demo or real data', async () => {
    expect(m.info.origin).toBe('user');
    const demo = await memoryDriver();
    await demo.batch(createStatements(newInfo('demo')));
    expect((await readInfo(demo))!.origin).toBe('demo');
  });
});
