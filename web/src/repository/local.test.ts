// What only LocalRepository does, beyond the contract every repository keeps (contract.test.ts): how it writes the
// data model's rows (ADR 0013, 0015) — each save in one transaction, +1 taps never lost, levels by id, settings by
// scope, nothing erased but what an erase the user asked for removes once due — and the definitions it reads back
// from them, deleted versions and goals included.
import { afterEach, expect, test, vi } from 'vitest';
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';

import { fillDemo } from '../demo';
import { checkModel } from '../model/check';
import { readInfo } from '../model/database';
import { derivedId, newId } from '../model/ids';
import { makeRows } from '../model/rows';
import { insert, TABLE_NAMES, TABLES, update } from '../model/schema';
import { SETTING_SCOPES } from '../model/settings';
import { SETTING_OPTIONS } from '../settings/options';
import { readDay } from '../metrics/reading';
import { fakeToday } from '../testing/clock';
import { TEST_DEFS, TEST_METRICS, TEST_START } from '../testing/definitions';
import { categoryId, localRepository, metricId, type LocalTest } from '../testing/local';
import { NOW } from '../testing/model';
import { OLD_KEYS, oldSettingRows } from '../testing/oldSettings';
import { yearGoal } from '../testing/yearGoals';
import { draftOf } from './edit';
import { LocalRepository } from './local';
import type { Answer } from './types';
import { yearGoalDraftOf } from './yearGoals';

let open: SqlDriver[] = [];

afterEach(async () => {
  const checked = open;
  open = [];
  for (const db of checked) expect(await checkModel(db)).toEqual([]);
});

/** The test config's repository, and a way to name answers by the test config's keys. */
async function setUp(db?: SqlDriver) {
  const local: LocalTest = await localRepository(TEST_DEFS, db);
  open.push(local.db);
  const id = metricId;
  /** Answers by the test config's keys: a number, or a level by its name. */
  const answers = async (given: Record<string, number | string | null>) => {
    const levels = await local.db.query<{ id: string; name: string }>('SELECT id, name FROM metric_levels');
    return Object.fromEntries(
      Object.entries(given).map(([key, v]): [string, Answer] => [
        id(key),
        v === null ? null : typeof v === 'number' ? { value: v } : { level: levels.find((l) => l.name === v)?.id ?? v },
      ]),
    );
  };
  return { ...local, id, answers };
}

/** setUp, with the database's info. */
async function withInfo() {
  const local = await setUp();
  const info = await readInfo(local.db);
  if (!info) throw new Error('no database_info');
  return { ...local, info };
}

/** Every row of every table, to compare a database before and after. */
async function everything(db: SqlDriver) {
  const out: Record<string, unknown[]> = {};
  for (const table of TABLE_NAMES) out[table] = await db.query(`SELECT * FROM ${table} ORDER BY id`);
  return out;
}

/** A driver that keeps each batch it is given and can make the next one fail at a chosen place, inside its transaction. */
function spy(inner: SqlDriver) {
  const batches: Statement[][] = [];
  let failAt: number | null = null;
  const driver: SqlDriver = {
    query: inner.query.bind(inner),
    close: () => inner.close(),
    batch: async (statements) => {
      batches.push(statements);
      if (failAt === null) return inner.batch(statements);
      const failing = [...statements];
      failing.splice(failAt, 0, { sql: 'INSERT INTO no_such_table VALUES (1)' });
      failAt = null;
      return inner.batch(failing);
    },
  };
  return { driver, batches, failNextAt: (at: number) => (failAt = at) };
}

/**
 * Every save, change of a metric and pause, in order on one database, each failed at every statement in turn and then
 * made, in `parts` tests: each fails only its share, and makes the ones before it as they are, to start from the same
 * state. All in one test took most of the 20 s a test has at a slowed-down processor.
 */
async function failEachStatement(part: number, parts: number) {
  const s = spy(await memoryDriver());
  const { repo, id, answers } = await setUp(s.driver);
  await repo.saveValues('2026-01-02', await answers({ sleep: 7, gym: 1, anger: 'Moderate' }));
  const later = await answers({ sleep: 8, gym: 0, anger: 'High', coffee: 4 });
  const cleared = await answers({ sleep: null, anger: null });
  const fresh = await answers({ sleep: 6, happy: 5 });
  const moved = await repo.createEvent({ day: '2026-01-03', title: 'Moved', text: '', tags: ['change'] });
  await repo.skip('2026-01-04', [id('sleep')]);
  const second = Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([k, v]) => [k, v[1] ?? v[0] ?? '']));
  const defs = await repo.getDefinitions();
  const draft = (key: string) => draftOf(defs.metrics.find((m) => m.metric.id === id(key))!);
  const gym = draft('gym');
  await repo.editMetric(id('gym'), { ...gym, metric: { ...gym.metric, name: 'Workout' } }, { from: '2026-12-10' });
  const [renamed] = await repo.getHistory(id('gym'));
  const happy = draft('happy');
  const anger = draft('anger');
  await repo.deleteMetric(id('energy'), 'Energy');
  const morning = await repo.createList({ name: 'Morning', metrics: [id('sleep')] });
  const chess = await repo.createTag({ name: 'Chess', color: null });
  const dishes = yearGoalDraftOf({ ...yearGoal('checklist', { last_day: null }, [['Paella', null]]), tag: 'food' });
  const goal = await repo.createYearGoal(dishes);
  const [made] = await repo.getYearGoalHistory(goal.goal.id);
  const sum = yearGoalDraftOf({
    ...yearGoal('sum', { target: 12, first_day: '2026-01-01', last_day: null }),
    tag: null,
  });
  const books = await repo.createYearGoal(sum);
  const { entry } = await repo.addGoalEntry(books.goal.id, { day: '2026-01-02', amount: 1 });
  // A total that comes down over three entries, and the undo of one that did.
  const total = await repo.createYearGoal(sum);
  for (const amount of [2, 3, 1]) await repo.addGoalEntry(total.goal.id, { day: '2026-01-02', amount });
  const again = await repo.createYearGoal(sum);
  for (const amount of [2, 3, 1]) await repo.addGoalEntry(again.goal.id, { day: '2026-01-02', amount });
  const { undo } = await repo.setGoalTotal(again.goal.id, { total: 1, day: '2026-01-05' });
  const lowered = async () => undo!;
  // An average whose last day is over: its event is written as a day begins.
  fakeToday('2026-11-30');
  const course = yearGoal('average', { target: 8, direction: 'up', first_day: '2026-01-01', last_day: '2026-11-30' });
  const { goal: ended } = await repo.createYearGoal(yearGoalDraftOf({ ...course, tag: 'study' }));
  await repo.addGoalEntry(ended.id, { day: '2026-11-01', amount: 9 });
  const late = await repo.createYearGoal(
    yearGoalDraftOf({
      ...yearGoal('sum', { target: 12, first_day: '2026-01-01', last_day: '2026-11-30' }),
      tag: 'reading',
    }),
  );
  vi.useRealTimers();
  const later8 = new Date(Date.now() + 8 * 86_400_000);
  const saves: [string, () => Promise<unknown>][] = [
    ['createMetric', () => repo.createMetric({ ...draft('read'), metric: { ...draft('read').metric, name: 'Walk' } })],
    [
      'editMetric, a new range and required from a day',
      () =>
        repo.editMetric(
          id('happy'),
          { ...happy, answer: { ...happy.answer, max: 5, required: 1 } },
          { from: '2026-12-01' },
        ),
    ],
    [
      'editMetric, the levels ranked again',
      () =>
        repo.editMetric(
          id('anger'),
          { ...anger, levels: [...anger.levels].reverse() },
          { from: '2026-12-10', levelOrder: 'ranking' },
        ),
    ],
    ['moveMetric', () => repo.moveMetric(id('coffee'), id('sleep'))],
    ['moveMetric, into another category', () => repo.moveMetric(id('gym'), id('happy'), categoryId('mood'))],
    ['undoChange', () => repo.undoChange(renamed!.id)],
    ['saveSettings', () => repo.saveSettings(second)],
    ['saveValues', () => repo.saveValues('2026-01-02', later)],
    ['saveValues, cleared', () => repo.saveValues('2026-01-02', cleared)],
    ['saveValues, a new day', () => repo.saveValues('2026-01-05', fresh)],
    ['deleteDay', () => repo.deleteDay('2026-01-02')],
    ['createEvent', () => repo.createEvent({ day: '2026-01-06', title: 'Trip', text: '', tags: ['travel', 'change'] })],
    ['updateEvent', () => repo.updateEvent(moved.id, { day: '2026-01-07', title: 'Moved', text: '', tags: ['work'] })],
    ['deleteEvent', () => repo.deleteEvent(moved.id)],
    ['restoreEvent', () => repo.restoreEvent(moved.id)],
    ['createTag', () => repo.createTag({ name: 'Climbing', color: 'gold' })],
    ['editTag', () => repo.editTag(chess.id, { name: 'Checkers', color: 'red' })],
    ['deleteTag', () => repo.deleteTag(chess.id)],
    ['restoreTag', () => repo.restoreTag(chess.id)],
    [
      'createYearGoal, with a tag not used before',
      () => repo.createYearGoal({ ...dishes, tag: 'home', items: [{ id: newId(), name: 'Ramen' }] }),
    ],
    [
      'editYearGoal, its name and its items',
      () =>
        repo.editYearGoal(goal.goal.id, {
          ...dishes,
          goal: { ...dishes.goal, name: 'Dishes' },
          items: [{ id: newId(), name: 'Curry' }, ...dishes.items],
        }),
    ],
    ['undoYearGoalChange, its making: deleted, its erase asked for', () => repo.undoYearGoalChange(made!.id)],
    ['addGoalEntry', () => repo.addGoalEntry(books.goal.id, { day: '2026-01-03', amount: 1 })],
    ['editGoalEntry', () => repo.editGoalEntry(entry, { day: '2026-01-04', amount: 2 })],
    ['deleteGoalEntry', () => repo.deleteGoalEntry(entry)],
    ['restoreGoalEntry', () => repo.restoreGoalEntry(entry)],
    [
      'setGoalTotal, several entries and one left smaller',
      () => repo.setGoalTotal(total.goal.id, { total: 1, day: '2026-01-05' }),
    ],
    ['undoGoalTotal, all of them back', async () => repo.undoGoalTotal(await lowered())],
    [
      'addGoalEntry, reached: with its event',
      () => repo.addGoalEntry(books.goal.id, { day: '2026-01-05', amount: 20 }),
    ],
    ['deleteEvent of a goal, its switch too', async () => repo.deleteEvent(derivedId('goal_reached', books.goal.id))],
    ['restoreEvent of a goal, its switch too', () => repo.restoreEvent(derivedId('goal_reached', books.goal.id))],
    ['settleYearGoals', () => repo.settleYearGoals()],
    ['setYearGoalAbandoned', () => repo.setYearGoalAbandoned(late.goal.id, true)],
    ['setYearGoalAbandoned, taken up', () => repo.setYearGoalAbandoned(late.goal.id, false)],
    ['repeatYearGoal', () => repo.repeatYearGoal(late.goal.id, { first_day: '2026-12-01', last_day: null })],
    ['giveMoreTime', () => repo.giveMoreTime(late.goal.id, '2999-12-31')],
    ['deleteYearGoal, its erase asked for', () => repo.deleteYearGoal(ended.id)],
    ['restoreYearGoal, its erase cancelled', () => repo.restoreYearGoal(ended.id)],
    ['skip', () => repo.skip('2026-01-08', [id('sleep'), id('gym')])],
    ['unskip', () => repo.unskip('2026-01-04', id('sleep'))],
    ['setArchived', () => repo.setArchived(id('read'), true)],
    ['deleteMetric, its erase asked for', () => repo.deleteMetric(id('screen'), 'Screen time')],
    ['restoreMetric, its erase cancelled', () => repo.restoreMetric(id('screen'))],
    ['setCategoryArchived, with its metrics', () => repo.setCategoryArchived(categoryId('mood'), true)],
    ['setCategoryArchived, back with them', () => repo.setCategoryArchived(categoryId('mood'), false)],
    ['deleteCategory, with its metrics and their erases', () => repo.deleteCategory(categoryId('mood'), 'Mood')],
    ['restoreCategory, with them', () => repo.restoreCategory(categoryId('mood'))],
    ['createList', () => repo.createList({ name: 'Evening', metrics: [id('sleep'), id('gym')] })],
    ['editList', () => repo.editList(morning.list.id, { name: 'Mornings', metrics: [id('gym'), id('sleep')] })],
    ['moveList', () => repo.moveList(morning.list.id, null)],
    ['setListDeleted', () => repo.setListDeleted(morning.list.id, true)],
    ['setListDeleted, back', () => repo.setListDeleted(morning.list.id, false)],
    ['pause, everything from a past day', () => repo.pause({ everything: true }, '2026-01-03', null)],
    ['resume a category', () => repo.resume({ category: categoryId('body') })],
    ['eraseDue', () => repo.eraseDue(later8)],
  ];
  const share = Math.ceil(saves.length / parts);
  for (const [i, [name, save]] of saves.entries()) {
    if (i >= share * (part + 1)) break;
    if (i < share * part) {
      await save(); // before this part's share: made as it is, to reach the state the share starts from
      continue;
    }
    const before = await everything(s.driver);
    // Fail at each place in turn, the very end included: every attempt is one batch, and leaves nothing behind.
    for (let at = 0; ; at++) {
      s.batches.length = 0;
      s.failNextAt(at);
      await expect(save(), name).rejects.toThrow('no such table');
      expect(s.batches, name).toHaveLength(1);
      expect(await everything(s.driver), `${name}, failing at statement ${at}`).toEqual(before);
      if (at >= (s.batches[0]?.length ?? 0)) break;
    }
    s.batches.length = 0;
    await save();
    expect(s.batches, name).toHaveLength(1);
    expect(await everything(s.driver), name).not.toEqual(before);
  }
}

for (const part of [0, 1])
  test(`every save, every change of a metric and every pause is one transaction: a failure at any statement leaves the database as it was (${part + 1} of 2)`, () =>
    failEachStatement(part, 2));

test('the definitions come back with every row a metric ever had, deleted versions and goals included', async () => {
  const { repo, db, info, id } = await withInfo();
  // Two changes on one day (ADR 0015): the replaced version and goal are soft-deleted, and still read.
  const now = new Date().toISOString();
  const rows = makeRows(info.profile_id, now);
  const [version] = await db.query<{ id: string }>('SELECT id FROM metric_versions WHERE metric_id = ?', [id('sleep')]);
  const [goal] = await db.query<{ id: string }>('SELECT id FROM metric_goals WHERE metric_id = ?', [id('sleep')]);
  const start = TEST_START;
  await db.batch([
    update('metric_versions', version?.id ?? '', { deleted_at: now, updated_at: now }),
    insert('metric_versions', rows.version(id('sleep'), start, { unit: 'h', min: 0, max: 12, required: 1 })),
    update('metric_goals', goal?.id ?? '', { deleted_at: now, updated_at: now }),
    insert(
      'metric_goals',
      rows.goal(id('sleep'), start, { measure: 'average', direction: 'at_least', target: 7, period: 'week' }),
    ),
  ]);
  const defs = await repo.getDefinitions();
  const sleep = defs.metrics.find((m) => m.metric.id === id('sleep'));
  expect(sleep?.versions.map((v) => [v.max, v.deleted_at]).sort()).toEqual([
    [12, null],
    [24, now],
  ]);
  expect(sleep?.goals.map((g) => [g.target, g.deleted_at]).sort()).toEqual([
    [7, null],
    [8, now],
  ]);
  expect(defs.metrics.map((m) => m.metric.name)).toEqual(TEST_METRICS.map((m) => m.metric.name));
});

test('a +1 metric adds up its taps: a hand correction is one more row, and no device’s tap is lost', async () => {
  const { repo, db, info, id, answers } = await withInfo();
  const coffee = id('coffee');
  await db.batch([
    { sql: "UPDATE metric_versions SET input = 'increment', increment = 1 WHERE metric_id = ?", params: [coffee] },
  ]);
  const [version] = await db.query<{ id: string }>('SELECT id FROM metric_versions WHERE metric_id = ?', [coffee]);
  const day = '2026-01-02';
  const tap = () =>
    insert('metric_increments', makeRows(info.profile_id, NOW).increment(coffee, day, version?.id ?? '', 1));
  const total = async () => {
    const def = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === coffee);
    const [logged] = await repo.getLog({ from: day, to: day });
    return def && readDay(def, day, logged && { value: logged.values[coffee], taps: logged.taps[coffee] }, day).value;
  };
  const rows = async () =>
    db.query('SELECT amount, source FROM metric_increments WHERE metric_id = ? ORDER BY created_at, amount', [coffee]);

  await db.batch([tap(), tap(), tap()]); // three taps, from two devices
  expect(await total()).toBe(3);
  await repo.saveValues(day, await answers({ coffee: 5 }));
  expect(await total()).toBe(5);
  await repo.saveValues(day, await answers({ coffee: 1 }));
  await repo.saveValues(day, await answers({ coffee: 1 })); // unchanged: nothing written
  expect(await total()).toBe(1);
  expect((await rows()).filter((r) => (r as { source: string }).source === 'manual')).toEqual([
    { amount: 2, source: 'manual' },
    { amount: -4, source: 'manual' },
  ]);
  await db.batch([tap()]); // a tap synced in late still counts
  expect(await total()).toBe(2);
});

test('a typed value replaces the day’s taps: they are deleted, and kept', async () => {
  const { repo, db, info, id, answers } = await withInfo();
  const coffee = id('coffee');
  const [version] = await db.query<{ id: string }>('SELECT id FROM metric_versions WHERE metric_id = ?', [coffee]);
  const day = '2026-01-02';
  const tap = () =>
    insert('metric_increments', makeRows(info.profile_id, NOW).increment(coffee, day, version?.id ?? '', 1));
  await db.batch([tap(), tap()]);
  await repo.saveValues(day, await answers({ coffee: 4 }));
  expect(await db.query('SELECT amount FROM metric_increments WHERE deleted_at IS NOT NULL')).toEqual([
    { amount: 1 },
    { amount: 1 },
  ]);
  expect((await repo.getLog())[0]?.taps).toEqual({});
  expect((await repo.getLog())[0]?.values[coffee]?.value).toBe(4);
});

test('a level is stored by its id alone, read back through it, so renaming it changes nothing logged', async () => {
  const { repo, db, id, answers } = await setUp();
  await repo.saveValues('2026-01-02', await answers({ anger: 'Moderate' }));
  const [row] = await db.query<{ value: number | null; name: string; level_id: string }>(
    `SELECT v.value, l.name, v.level_id FROM metric_values v JOIN metric_levels l ON l.id = v.level_id
     WHERE v.metric_id = ?`,
    [id('anger')],
  );
  // Its row holds no number (ADR 0015): the score is the level's, so a level is read before a missing number.
  expect(row).toMatchObject({ value: null, name: 'Moderate' });
  expect((await repo.getLog())[0]?.values[id('anger')]?.level_id).toBe(row?.level_id);
  await db.batch([update('metric_levels', row?.level_id ?? '', { name: 'Medium' })]);
  expect((await repo.getLog())[0]?.values[id('anger')]?.level_id).toBe(row?.level_id);
  const levels = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === id('anger'))?.levels;
  expect(levels?.map((l) => l.name)).toEqual(['None', 'Low', 'Medium', 'High']);
});

test('values of an archived metric stay with their day, untouched by saving it', async () => {
  const { repo, db, id, answers } = await setUp();
  await repo.saveValues('2026-01-02', await answers({ sleep: 7, coffee: 2 }));
  await db.batch([update('metrics', id('coffee'), { state: 'archived', archived_at: NOW })]);
  const saved = await repo.saveValues('2026-01-02', await answers({ sleep: 8 }));
  expect(saved?.values[id('coffee')]?.value).toBe(2);
  expect(saved?.values[id('sleep')]?.value).toBe(8);
});

test('an erase keeps the events that mention the metric, their text whole, without the link', async () => {
  const { repo, db, id, answers } = await setUp();
  await repo.saveValues('2026-01-02', await answers({ coffee: 3, sleep: 7 }));
  const event = await repo.createEvent({ day: '2026-01-02', title: 'Quit coffee', text: 'Day one', tags: [] });
  await db.batch([update('events', event.id, { kind: 'milestone', metric_id: id('coffee') })]);
  await repo.deleteMetric(id('coffee'), 'Coffee');
  expect(await repo.eraseDue(new Date(Date.now() + 8 * 86_400_000))).toEqual([id('coffee')]);
  const [row] = await db.query('SELECT * FROM events WHERE id = ?', [event.id]);
  expect(row).toMatchObject({ title: 'Quit coffee', text: 'Day one', kind: 'milestone', metric_id: null });
  expect(await repo.listEvents()).toMatchObject([{ id: event.id, title: 'Quit coffee', text: 'Day one' }]);
  const [request] = await db.query('SELECT * FROM erase_requests');
  expect(request).toMatchObject({ target: 'metric', target_id: id('coffee'), cancelled_at: null });
  expect(request?.done_at).not.toBeNull();
  expect((await repo.getLog())[0]?.values[id('sleep')]?.value).toBe(7);
});

test('deleting a day hides its rows and keeps them; saving it again brings the same rows back', async () => {
  const { repo, db, answers } = await setUp();
  await repo.saveValues('2026-01-02', await answers({ sleep: 7 }));
  const ids = await db.query('SELECT id FROM metric_values ORDER BY id');
  await repo.deleteDay('2026-01-02');
  expect(await repo.getLog()).toEqual([]);
  expect(await db.query('SELECT id FROM metric_values WHERE deleted_at IS NOT NULL ORDER BY id')).toEqual(ids);
  await repo.saveValues('2026-01-02', await answers({ sleep: 6 }));
  expect(await db.query('SELECT id FROM metric_values WHERE deleted_at IS NULL ORDER BY id')).toEqual(ids);
});

test('each setting is saved in the table of its scope', async () => {
  const { repo, db } = await setUp();
  const list = await repo.createList({ name: 'Morning', metrics: [] });
  const second = {
    ...Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([k, v]) => [k, v[1] ?? v[0] ?? ''])),
    logList: list.list.id,
  };
  expect(await repo.saveSettings(second)).toEqual(second);
  const user = await db.query<{ key: string }>('SELECT key FROM user_settings');
  const device = await db.query<{ key: string }>('SELECT key FROM device_settings');
  for (const key of Object.keys(second)) {
    const table = SETTING_SCOPES[key] === 'user' ? user : device;
    expect(
      table.map((r) => r.key),
      key,
    ).toContain(key);
  }
});

test('a database that holds every setting of the old looks, and weeks from Sunday, opens and keeps working', async () => {
  const { db, info } = await withInfo();
  const kept = oldSettingRows(makeRows(info.profile_id, NOW));
  await db.batch(kept.map(([table, row]) => insert(table, row as never)));
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  const settings = await repo.getSettings();
  expect(settings).toMatchObject({ palette: 'blue-violet', mode: 'system' });
  for (const key of OLD_KEYS) expect(Object.keys(settings)).not.toContain(key);
  await repo.getDefinitions();
  // A choice made now is saved beside them; the old rows stay as they were.
  expect(await repo.saveSettings({ palette: 'ink-mint' })).toMatchObject({ palette: 'ink-mint' });
  for (const [table, row] of kept) {
    expect(await db.query(`SELECT value FROM ${table} WHERE key = ?`, [row.key])).toEqual([{ value: row.value }]);
  }
  await expect(repo.saveSettings({ weekStart: 'sunday' })).rejects.toThrow('unknown setting: weekStart');
});

test('every row it writes carries the profile id', async () => {
  const { repo, db, info, id, answers } = await withInfo();
  await repo.saveValues('2026-01-02', await answers({ sleep: 7, anger: 'Low' }));
  const tag = await repo.createTag({ name: 'New tag', color: null });
  await repo.createEvent({ day: '2026-01-03', title: 'Moved', text: '', tags: ['change', tag.id] });
  await repo.skip('2026-01-04', [id('gym')]);
  await repo.saveSettings({ language: SETTING_OPTIONS.language?.[1] ?? 'es' });
  for (const table of TABLE_NAMES.filter((t) => TABLES[t].scope === 'synced')) {
    const owners = await db.query<{ user_id: string }>(`SELECT DISTINCT user_id FROM ${table}`);
    expect(
      owners.every((o) => o.user_id === info.profile_id),
      table,
    ).toBe(true);
  }
});

test('an event that has Milestone, a tag no longer offered, keeps it, loses it, and its name is taken meanwhile', async () => {
  const db = await memoryDriver();
  open.push(db);
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  const said = { day: '2026-01-03', title: 'Moved', text: '' };
  const event = await repo.createEvent({ ...said, tags: ['health'] });
  // As an event of before has it.
  const rows = makeRows((await readInfo(db))!.profile_id, NOW);
  const milestone = rows.tag({ key: 'milestone', name: 'Milestone', position: 28 });
  await db.batch([insert('tags', milestone), insert('event_tags', rows.eventTag(event.id, milestone.id))]);
  const [old] = await repo.listEvents();
  expect(old!.tags).toEqual(['health', 'milestone']);
  await expect(repo.createTag({ name: 'Hito', color: null })).rejects.toThrow('another tag is called "Hito"');
  const kept = await repo.updateEvent(event.id, { ...said, title: 'Moved house', tags: ['milestone', 'home'] });
  expect(kept.tags).toEqual(['home', 'milestone']);
  await expect(repo.createEvent({ ...said, tags: ['milestone'] })).rejects.toThrow('no such tag');
  expect((await repo.updateEvent(event.id, { ...said, tags: [] })).tags).toEqual([]);
  expect((await repo.createTag({ name: 'Hito', color: null })).name).toBe('Hito');
  expect(await checkModel(db)).toEqual([]);
});

test('in a log with no tags yet, a built-in one gets its row the first time an event uses it, and only once', async () => {
  const db = await memoryDriver();
  open.push(db);
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  expect((await repo.getDefinitions()).tags).toEqual([]);
  const at = (tags: string[]) => repo.createEvent({ day: '2026-01-03', title: 'Moved', text: '', tags });
  expect((await at(['change', 'work'])).tags).toEqual(['work', 'change']); // in the tags' order
  await at(['change']);
  const { tags } = await repo.getDefinitions();
  expect(tags.map((t) => [t.key, t.name])).toEqual([
    ['work', 'Work'],
    ['change', 'Life change'],
  ]);
  expect(tags[1]!.id).toBe(derivedId('tag', tags[1]!.user_id, 'change')); // another device makes the same one
});

test('an empty database is made as the user’s; the demo’s stays the demo’s', async () => {
  const empty = await memoryDriver();
  await LocalRepository.open(empty, { settingOptions: SETTING_OPTIONS });
  expect((await readInfo(empty))?.origin).toBe('user');
  const demo = await memoryDriver();
  await fillDemo(demo, { today: '2026-12-15', days: 10 });
  await LocalRepository.open(demo, { settingOptions: SETTING_OPTIONS });
  expect((await readInfo(demo))?.origin).toBe('demo');
});
