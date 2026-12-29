// checkModel finds what SQL no longer refuses under PowerSync's client rules: links to rows that don't exist,
// duplicates, ids not derived from their parts, values outside their set, malformed days and times, a value whose
// version or level is another metric's, a metric with no version, and chains that go round in a circle.
import { beforeEach, expect, test } from 'vitest';
import { testModel, type TestModel } from '../testing/model';
import { MAX_METRICS } from '../metrics/validate';
import { checkModel } from './check';
import { newId } from './ids';
import { makeRows } from './rows';
import { otherCategoryId } from './schema';
import { NOW } from '../testing/model';
import type { MetricGoalRow, MetricRow, MetricVersionRow } from './types';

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
  const goal = m.rows.yearGoal('checklist', 'Visit three countries', '2026-01-01');
  await m.write(
    ['metric_values', m.rows.value(metric.id, '2026-03-01', version.id, 7.5)],
    ['year_goals', goal],
    ['goal_items', m.rows.goalItem(goal.id, 'Spain', 0)],
    ['user_settings', m.rows.userSetting('language', 'en')],
  );
  expect(await problems()).toEqual([]);
});

test('a year goal is held to its validator, with its entries and items; a deleted one is not', async () => {
  const goal = m.rows.yearGoal('sum', 'Read 12 books', '2026-01-01', { last_day: '2026-12-31' });
  await m.write(['year_goals', goal], ['goal_entries', m.rows.goalEntry(goal.id, '2027-01-01', 1)]);
  expect(await problems()).toEqual([
    'year_goals: target: it needs the number to reach',
    "goal_entries: day: 2027-01-01 is outside the goal's term",
  ]);
  await m.run({ sql: 'UPDATE year_goals SET deleted_at = ?', params: [NOW] });
  expect(await problems()).toEqual([]);
});

test('only the event of a goal reached remembers the day the app gave it, and a switch is on or off', async () => {
  const goal = m.rows.yearGoal('once', 'Run a marathon', '2026-01-01', { on_timeline: 2 as never });
  await m.write(
    ['year_goals', goal],
    ['events', m.rows.event('2026-03-01', { title: 'A note', goal_day: '2026-03-01' })],
    ['events', m.rows.event('2026-03-01', { kind: 'goal_reached', goal_id: goal.id, goal_day: '2026-03-01' })],
  );
  expect(await problems()).toEqual([
    'year_goals: on_timeline is 1 or 0',
    "events: goal_day is set on an event that isn't a goal's",
  ]);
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
  await m.write(['tags', { ...m.rows.tag({ name: 'Climbing' }), id: 'tag-1', user_id: 'me' }]);
  expect(await problems()).toEqual(
    expect.arrayContaining(['tags: its id is not a UUID', 'tags: its user_id is not a UUID']),
  );
});

test('tags: a built-in one is known and there, one of the user’s own has a name and no twin', async () => {
  const { tag } = m.rows;
  await m.write(
    ['tags', tag({ key: 'health', name: 'Health' })],
    ['tags', tag({ name: 'Climbing', color: 'gold' })],
    ['tags', tag({ name: 'climbing', deleted_at: NOW })],
  );
  expect(await problems()).toEqual([]);
  await m.write(
    ['tags', tag({ key: 'no-such-key', name: 'x' })],
    ['tags', tag({ key: 'sport', name: 'Sport', deleted_at: NOW })],
    ['tags', { ...tag({ key: 'food', name: 'Food' }), id: tag().id }],
    ['tags', tag({ name: ' ' })],
    ['tags', tag({ name: 'x'.repeat(41), color: '#fff' })],
    ['tags', tag({ name: 'CLIMBING' })],
    ['tags', tag({ name: 'Salud' })],
  );
  expect((await problems()).sort()).toEqual(
    [
      'tags: no built-in tag has the key "no-such-key"',
      'tags: a built-in tag is never deleted',
      'tags: its id is not derived from its parts',
      'tags: a tag of your own has no name',
      'tags: its name is longer than 40 characters',
      "tags: its colour can't be #fff",
      'tags: another tag is called "CLIMBING"',
      'tags: another tag is called "Climbing"',
      'tags: another tag is called "Salud"',
    ].sort(),
  );
});

// ── Schema version 2's rules (ADR 0015) ──────────────────────────────────────────────────────────────────────────

test('a levels value holds its level and no number, and any other value a number and no level', async () => {
  const mood = m.rows.metric({ name: 'Mood' });
  const levels = m.rows.version(mood.id, '2026-01-01', { type: 'level' });
  const low = m.rows.level(mood.id, 0, 'Low');
  await m.write(
    ['metrics', mood],
    ['metric_versions', levels],
    ['metric_levels', low],
    ['metric_levels', m.rows.level(mood.id, 1, 'High')],
    ['metric_values', m.rows.value(mood.id, '2026-03-01', levels.id, 0, { level_id: low.id })],
    ['metric_values', m.rows.value(mood.id, '2026-03-02', levels.id, null)],
    ['metric_values', m.rows.value(metric.id, '2026-03-01', version.id, null)],
    ['metric_values', m.rows.value(metric.id, '2026-03-02', version.id, null, { deleted_at: NOW })],
  );
  expect(await problems()).toEqual([
    'metric_values: a levels value holds a number: its score is read through its level',
    'metric_values: a levels value has no level',
    'metric_values: a live value holds no number: clearing a value deletes its row',
  ]);
});

test('the live levels of a metric have different scores; a deleted one is not counted', async () => {
  const mood = m.rows.metric({ name: 'Mood' });
  await m.write(
    ['metrics', mood],
    ['metric_versions', m.rows.version(mood.id, '2026-01-01', { type: 'level' })],
    ['metric_levels', m.rows.level(mood.id, 0, 'Low')],
    ['metric_levels', m.rows.level(mood.id, 1, 'High', { score: 0 })],
    ['metric_levels', m.rows.level(mood.id, 2, 'Gone', { score: 1, deleted_at: NOW })],
    ['metric_levels', m.rows.level(mood.id, 3, 'Top', { score: 1 })],
  );
  expect(await problems()).toEqual(['metric_levels: score: another live level of its metric has the same score']);
});

test(`more than ${MAX_METRICS} metrics active or paused: the first one past the limit is the problem`, async () => {
  const more = Array.from({ length: MAX_METRICS }, (_, i) => m.rows.metric({ name: `M${i}`, position: i + 1 }));
  await m.write(...more.map((x) => ['metrics', x] as ['metrics', MetricRow]));
  await m.write(
    ...more.map(
      (x) => ['metric_versions', m.rows.version(x.id, '2026-01-01')] as ['metric_versions', MetricVersionRow],
    ),
  );
  expect(await problems()).toEqual([
    `metrics: state: at most ${MAX_METRICS} metrics can be active or paused at once; archive one to add another`,
  ]);
  await m.run({ sql: `UPDATE metrics SET state = 'archived' WHERE id = ?`, params: [more[0]!.id] });
  expect(await problems()).toEqual([]);
});

test('a version replaced on the day it starts stays readable: its values keep pointing to it', async () => {
  const replaced = m.rows.version(metric.id, '2026-06-01', { deleted_at: NOW });
  await m.write(
    ['metric_versions', replaced],
    ['metric_versions', m.rows.version(metric.id, '2026-06-01', { type: 'bool' })],
    ['metric_values', m.rows.value(metric.id, '2026-06-01', replaced.id, 7)],
  );
  expect(await problems()).toEqual([]);
  await m.write(['metric_versions', m.rows.version(metric.id, '2026-06-01', { type: 'scale', min: 0, max: 10 })]);
  expect(await problems()).toEqual(['metric_versions: a second live row for the same metric_id and valid_from']);
});

test.each<[string, Partial<MetricGoalRow>, string]>([
  ['weekdays beyond Sunday', { target: 1, weekdays: 128 }, 'weekdays: needs at least one weekday'],
  ['no weekday at all', { target: 1, weekdays: 0 }, 'weekdays: needs at least one weekday'],
  ['every day', { target: 1, every_days: 1 }, 'every_days: must be a whole number of days from 2 to 365'],
  ['two rules for which days', { target: 1, weekdays: 1, every_days: 3 }, 'one rule for which days'],
  [
    'a number of days with no limit',
    { target: 1, days_count: 3, period: 'week' },
    'days_count: a number of days and its limit go together',
  ],
  [
    'more days than a week has',
    { target: 1, days_count: 8, days_limit: 'at_least', period: 'week' },
    'days_count: must be 1 to 7 days a week',
  ],
  ['a number of days a day', { target: 1, days_count: 1, days_limit: 'at_least' }, 'per week or month'],
  ['"none at all" with a target', { direction: 'none', target: 1 }, 'a "none at all" goal has no target'],
  ['"none at all" on weekdays', { direction: 'none', weekdays: 1 }, 'a "none at all" goal has no weekdays'],
  ['"none at all" with an ideal', { direction: 'none', ideal: 0 }, 'a "none at all" goal has no ideal'],
  ['strict, but not "none at all"', { target: 7, strict: 1 }, 'only a "none at all" goal can be strict'],
  [
    '"between" upside down',
    { direction: 'between', target: 9, target_high: 7 },
    'target_high: "between" goes from low to high',
  ],
  ['a top without "between"', { target: 7, target_high: 9 }, 'target_high: only a "between" goal has an upper target'],
  ['an ideal short of the goal', { target: 7, ideal: 6 }, 'the ideal is beyond the target'],
  ['an ideal over a limit', { direction: 'at_most', target: 4, ideal: 5 }, 'the ideal is beyond the target'],
  ['a total each day', { measure: 'total', target: 20 }, 'a total is measured over a week, a month or a year'],
  [
    'an average on weekdays',
    { measure: 'average', target: 7, period: 'week', weekdays: 1 },
    'an average has no rule for which days',
  ],
  ['an ending with a target_high', { target_high: 9 }, 'a row that ends a goal has no target_high'],
])('a goal row that breaks its kind’s shape: %s', async (_, goal, problem) => {
  await m.write(['metric_goals', m.rows.goal(metric.id, '2026-01-01', goal)]);
  expect((await problems()).join('\n')).toContain(problem);
});

test('every kind of goal has a shape that passes', async () => {
  const goals: Partial<MetricGoalRow>[] = [
    { target: 2, ideal: 2.5 },
    { direction: 'at_most', target: 2, weekdays: 1 + 4 + 16 },
    { direction: 'between', target: 7, target_high: 9, every_days: 2 },
    { measure: 'total', target: 20, ideal: 30, period: 'week' },
    { measure: 'average', direction: 'at_most', target: 3, period: 'month' },
    { target: 7.5, days_count: 5, days_limit: 'at_least', ideal: 7, period: 'week' },
    { direction: 'at_most', target: 7, days_count: 2, days_limit: 'at_most', ideal: 1, period: 'month' },
    {},
  ];
  for (const [i, g] of goals.entries()) {
    await m.write(['metric_goals', m.rows.goal(metric.id, `2026-0${i + 1}-01`, g)]);
  }
  expect(await problems()).toEqual([]);
  await m.write(['metric_goals', m.rows.goal(metric.id, '2026-12-01', { direction: 'none', strict: 1 })]);
  expect(await problems()).toEqual([]);
});

test('a goal fits each version in force while it is: what its answer allows, inside its range', async () => {
  const fit = async (version: Partial<MetricVersionRow>, goal: Partial<MetricGoalRow>, levels: number[] = []) => {
    const t = await testModel();
    const one = t.rows.metric({ name: 'One' });
    const v = t.rows.version(one.id, '2026-01-01', version);
    await t.write(['metrics', one], ['metric_versions', v], ['metric_goals', t.rows.goal(one.id, '2026-01-01', goal)]);
    for (const [i, score] of levels.entries())
      await t.write(['metric_levels', t.rows.level(one.id, i, `L${i}`, { score })]);
    return (await checkModel(t.db)).map((p) => p.problem.replace(/ \(version from [^)]*\)$/, ''));
  };
  const days = { days_count: 3, days_limit: 'at_least', period: 'week' } as const;
  expect(await fit({ type: 'bool' }, { target: 1, ...days })).toEqual([]);
  expect(await fit({ type: 'bool' }, { direction: 'none' })).toEqual([]);
  expect(await fit({ type: 'bool' }, { target: 0, ...days })).toEqual(['target: a yes/no goal has target 1 (a yes)']);
  expect(await fit({ type: 'bool' }, { measure: 'average', target: 1, period: 'week' })).toEqual([
    'measure: a yes/no goal counts days with a yes, or is "none at all"',
  ]);
  expect(await fit({ type: 'scale', min: 0, max: 10 }, { target: 11 })).toEqual(['target: 11 is outside 0 to 10']);
  expect(await fit({ type: 'scale', min: 0, max: 10 }, { direction: 'none' })).toEqual([
    'measure: a rating can\'t have a "none at all" goal',
  ]);
  expect(await fit({ type: 'number', min: 0, max: 5 }, { direction: 'between', target: 1, target_high: 6 })).toEqual([
    'target_high: 6 is outside 0 to 5',
  ]);
  // A total adds days up: it can go past one day's limit.
  expect(await fit({ type: 'number', min: 0, max: 5 }, { measure: 'total', target: 20, period: 'week' })).toEqual([]);
  expect(await fit({ type: 'level' }, { direction: 'at_most', target: 1 }, [0, 1, 2])).toEqual([]);
  expect(await fit({ type: 'level' }, { direction: 'at_most', target: 5 }, [0, 1, 2])).toEqual([
    "target: is not the score of one of the metric's levels",
  ]);
  expect(await fit({ type: 'level' }, { target: 1 }, [0, 1])).toEqual([
    'days_count: a levels goal "at least" a level counts days',
  ]);
  expect(await fit({ type: 'level' }, { measure: 'average', target: 1, period: 'week' }, [0, 1])).toEqual([
    'measure: a levels goal is "at most" a level, a number of days, or "none at all"',
  ]);
});

test('a goal belongs to its measurement: a later version it doesn’t fit is a problem until the goal ends', async () => {
  await m.write(
    ['metric_goals', m.rows.goal(metric.id, '2026-01-01', { target: 7 })],
    ['metric_versions', m.rows.version(metric.id, '2026-06-01', { type: 'bool' })],
  );
  expect(await problems()).toEqual([
    'metric_goals: target: a yes/no goal has target 1 (a yes) (version from 2026-06-01)',
  ]);
  // The change of type ends the old goal on its day.
  await m.write(['metric_goals', m.rows.goal(metric.id, '2026-06-01')]);
  expect(await problems()).toEqual([]);
});

// ── Schema version 3's rules (ADR 0018) ──────────────────────────────────────────────────────────────────────────

test('every profile has one live "Other", never archived; the database’s own profile has it', async () => {
  const other = (await m.db.query<{ id: string }>("SELECT id FROM categories WHERE key = 'other'"))[0]!;
  expect(other.id).toBe(otherCategoryId(m.info.profile_id));
  await m.write(['categories', { ...m.rows.otherCategory(), id: newId() }]);
  expect(await problems()).toEqual(
    expect.arrayContaining(['categories: its id is not derived from its parts', 'categories: a second live "Other"']),
  );
  await m.db.batch([
    { sql: "DELETE FROM categories WHERE key = 'other' AND id <> ?", params: [other.id] },
    { sql: 'UPDATE categories SET archived_at = ? WHERE id = ?', params: [NOW, other.id] },
  ]);
  expect(await problems()).toEqual(['categories: "Other" is never archived']);
  await m.db.batch([
    { sql: 'UPDATE categories SET archived_at = NULL, deleted_at = ? WHERE id = ?', params: [NOW, other.id] },
  ]);
  expect(await problems()).toEqual(['database_info: its profile has no live "Other" category']);
  // Another profile's "Other" is that profile's: one each.
  await m.db.batch([{ sql: 'UPDATE categories SET deleted_at = NULL WHERE id = ?', params: [other.id] }]);
  const theirs = makeRows(newId(), NOW).otherCategory();
  await m.write(['categories', theirs]);
  expect(await problems()).toEqual([]);
});

test('a category of the user’s own has a name, and its colour is a name', async () => {
  await m.write(
    ['categories', m.rows.category({ name: '  ', position: 1 })],
    ['categories', m.rows.category({ name: 'Work', color: '#336699', position: 2 })],
  );
  expect(await problems()).toEqual([
    'categories: a category of your own has no name',
    "categories: its colour can't be #336699",
  ]);
});

test('a list has a name, and its colour is a name', async () => {
  await m.write(
    ['lists', m.rows.list({ name: ' ', position: 1 })],
    ['lists', m.rows.list({ name: 'Morning', color: 'red!', position: 2 })],
  );
  expect(await problems()).toEqual(['lists: a list has no name', "lists: its colour can't be red!"]);
});

test('archived_with only while archived and in that category; deleted_with only while deleted; a template’s words only from a template', async () => {
  const work = m.rows.category({ name: 'Work', position: 1 });
  const home = m.rows.category({ name: 'Home', position: 2 });
  const sleeping = (p: Partial<MetricRow>): [['metrics', MetricRow], ['metric_versions', MetricVersionRow]] => {
    const row = m.rows.metric({ name: 'M', category_id: work.id, ...p });
    return [
      ['metrics', row],
      ['metric_versions', m.rows.version(row.id, '2026-01-01')],
    ];
  };
  await m.write(
    ['categories', work],
    ['categories', home],
    ...sleeping({ state: 'archived', archived_at: NOW, archived_with: work.id }),
    ...sleeping({ deleted_at: NOW, deleted_with: work.id }),
    ...sleeping({ template_key: 'sleep', name_from_template: 1, hint_from_template: 1 }),
  );
  expect(await problems()).toEqual([]);
  await m.write(
    ...sleeping({ archived_with: work.id }),
    ...sleeping({ state: 'archived', archived_at: NOW, archived_with: home.id }),
    ...sleeping({ deleted_with: work.id }),
    ...sleeping({ name_from_template: 1 }),
  );
  expect(await problems()).toEqual([
    // The definition's own rule (metrics/validate.ts), which checkModel runs on every metric.
    'metrics: name: it follows a template’s words but came from no template',
    'metrics: archived_with is set on a metric that is not archived',
    'metrics: archived_with is not its own category',
    'metrics: deleted_with is set on a metric that is not deleted',
  ]);
});

test('a live metric is never in a deleted category, nor one in use in an archived one; deleted_with is its own', async () => {
  const gone = m.rows.category({ name: 'Gone', position: 1, deleted_at: NOW });
  const shelf = m.rows.category({ name: 'Shelf', position: 2, archived_at: NOW });
  const inIt = (p: Partial<MetricRow>): [['metrics', MetricRow], ['metric_versions', MetricVersionRow]] => {
    const row = m.rows.metric({ name: 'M', ...p });
    return [
      ['metrics', row],
      ['metric_versions', m.rows.version(row.id, '2026-01-01')],
    ];
  };
  await m.write(
    ['categories', gone],
    ['categories', shelf],
    ...inIt({ category_id: gone.id, deleted_at: NOW, deleted_with: gone.id }),
    ...inIt({ category_id: shelf.id, state: 'archived', archived_at: NOW, archived_with: shelf.id }),
  );
  expect(await problems()).toEqual([]);
  await m.write(
    ...inIt({ category_id: gone.id }),
    ...inIt({ category_id: shelf.id }),
    ...inIt({ category_id: shelf.id, deleted_at: NOW, deleted_with: gone.id }),
  );
  expect(await problems()).toEqual([
    'metrics: it is live in a deleted category',
    'metrics: it is in use in an archived category',
    'metrics: deleted_with is not its own category',
  ]);
});

test('a metric’s live pauses never overlap; a deleted one is no overlap', async () => {
  await m.write(
    ['metric_pauses', m.rows.pause(metric.id, '2026-02-01', { to_day: '2026-02-10' })],
    ['metric_pauses', m.rows.pause(metric.id, '2026-02-11', { to_day: '2026-02-20' })],
    ['metric_pauses', m.rows.pause(metric.id, '2026-02-15', { deleted_at: NOW })],
  );
  expect(await problems()).toEqual([]);
  await m.write(['metric_pauses', m.rows.pause(metric.id, '2026-02-20')]);
  expect(await problems()).toEqual(['metric_pauses: it overlaps another pause of the same metric']);
});

test('an open pause before another overlaps it', async () => {
  await m.write(
    ['metric_pauses', m.rows.pause(metric.id, '2026-02-01')],
    ['metric_pauses', m.rows.pause(metric.id, '2026-03-01', { to_day: '2026-03-05' })],
  );
  expect(await problems()).toEqual(['metric_pauses: it overlaps another pause of the same metric']);
});

test('a pause ends on or after the day it starts', async () => {
  await m.write(['metric_pauses', m.rows.pause(metric.id, '2026-02-10', { to_day: '2026-02-10' })]);
  expect(await problems()).toEqual([]);
  await m.write(['metric_pauses', m.rows.pause(metric.id, '2026-03-10', { to_day: '2026-03-09' })]);
  expect(await problems()).toEqual(['metric_pauses: it ends before it starts']);
});
