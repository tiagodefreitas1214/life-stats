// The export of the whole database and its import (step 4.6): an export imported into an empty database exports as
// the same file, for the demo and for every kind of row; the import fills an empty database, replaces the demo only
// after a yes, refuses a log of the user's own, writes in one transaction, and refuses a file it can't trust before
// writing anything.
import { beforeAll, describe, expect, test } from 'vitest';
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { seeded } from '../demo/random';
import { addedByMonth } from '../goals/progress';
import { readYearGoal } from '../goals/reading';
import { checkModel } from '../model/check';
import { openDatabase, readInfo } from '../model/database';
import { derivedId, newId } from '../model/ids';
import { makeRows } from '../model/rows';
import { COLUMNS, insert, TABLE_NAMES } from '../model/schema';
import { draftOfForm, formOfTemplate } from '../editor/form';
import { draftOf } from '../repository/edit';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import { onlyMetrics } from '../testing/definitions';
import { localRepository } from '../testing/local';
import { NOW, testModel, type TestModel } from '../testing/model';
import { OLD_KEYS, oldSettingRows } from '../testing/oldSettings';
import { randomYearGoal } from '../testing/yearGoals';
import { groupCategory } from '../templates/choose';
import { asShown, templateText } from '../templates/names';
import { templateOf } from '../templates/templates';
import { EXPORTED, backupJson, exportBackup, type Backup } from './export';
import { ImportRefused, importBackup, importTarget, readBackup } from './import';

const DELETED = '2026-12-01T09:00:00.000Z';

/** A database with a row of every kind the model has, the awkward ones included, as the user's. */
async function everyKindOfRow(): Promise<TestModel> {
  const m = await testModel();
  const r = m.rows;
  const body = r.category({ name: 'Body', color: 'teal' });
  const sleep = r.metric({ name: 'Sleep "deep", =good', category_id: body.id, better: 'higher' });
  const water = r.metric({ name: 'Water', position: 1 });
  const smoking = r.metric({ name: 'Smoking', better: 'lower', position: 2 });
  const old = r.metric({ name: 'Deleted, values kept', position: 3, deleted_at: DELETED });
  const sleep1 = r.version(sleep.id, '2026-01-01', { type: 'level' });
  const sleep2 = r.version(sleep.id, '2026-06-01', { type: 'level', required: 1, when_blank: 'default' });
  const water1 = r.version(water.id, '2026-01-01', { input: 'increment', increment: 0.25, unit: 'l' });
  const smoking1 = r.version(smoking.id, '2026-01-01', { type: 'bool' });
  const old1 = r.version(old.id, '2026-01-01');
  const light = r.level(sleep.id, 0, 'Light', { hint: 'Woke up\ntwice', color: 'amber' });
  const deep = r.level(sleep.id, 1, 'Deep', { retired_from: '2026-06-01' });
  const restless = r.level(sleep.id, 2, 'Restless');
  const list = r.list({ name: 'Morning' });
  const relapse = r.event('2026-05-02', { kind: 'relapse', title: 'Slipped', metric_id: smoking.id });
  const tag = r.tag({ name: 'Doctor, dentist' });
  const goalSum = r.yearGoal('sum', 'Read 30 books', '2026-01-01', {
    last_day: '2026-12-31',
    target: 30,
    unit: 'books',
    why: 'Fewer screens\nbefore bed',
    tag_id: tag.id,
    icon: 'book',
    color: 'teal',
    reminders: 'quarters',
    reminders_from: '2026-03-01',
  });
  const goalValue = r.yearGoal('value', '5 km under 24:30', '2026-02-28', {
    target: 1470,
    direction: 'down',
    counts: 'any',
    start_value: 1620,
    time_format: 'ms',
    on_timeline: 0,
  });
  const goalAverage = r.yearGoal('average', 'Finish with 1.3', '2025-09-01', {
    last_day: '2028-06-30',
    target: 1.3,
    direction: 'down',
    decimals: 1,
    abandoned_on: '2026-04-01',
  });
  const goalList = r.yearGoal('checklist', 'Visit', '2026-01-01', { target: 1 });
  const goalOnce = r.yearGoal('once', 'Run a marathon', '2026-01-01', {
    done_on: '2026-10-04',
    done_words: 'I ran a marathon',
  });
  const goalDeleted = r.yearGoal('sum', 'Deleted', '2026-01-01', { abandoned_on: '2026-02-01', deleted_at: DELETED });
  const travel = r.tag({ key: 'travel', position: 1 });
  const note = r.event('2026-03-01', { title: '=SUM(A1)', text: 'Line one\nline "two", three' });
  const deletedNote = r.event('2026-03-02', { title: 'Gone', deleted_at: DELETED });
  const reached = r.event('2026-10-04', { kind: 'goal_reached', goal_id: goalOnce.id, goal_day: '2026-10-04' });
  await m.write(
    ['categories', body],
    ['categories', r.category({ name: 'Old', position: 1, deleted_at: DELETED })],
    ['metrics', sleep],
    ['metrics', water],
    ['metrics', smoking],
    ['metrics', old],
    ['metric_versions', sleep1],
    ['metric_versions', sleep2],
    ['metric_versions', water1],
    ['metric_versions', smoking1],
    ['metric_versions', old1],
    ['metric_versions', r.version(water.id, '2026-02-01', { deleted_at: DELETED })],
    ['metric_levels', light],
    ['metric_levels', deep],
    ['metric_levels', restless],
    ['metric_goals', r.goal(sleep.id, '2026-01-01', { direction: 'at_most', target: light.score })],
    [
      'metric_goals',
      r.goal(sleep.id, '2026-06-01', {
        target: deep.score,
        days_count: 3,
        days_limit: 'at_least',
        ideal: 5,
        period: 'week',
      }),
    ],
    ['metric_goals', r.goal(water.id, '2026-01-01', { measure: 'total', target: 200, period: 'year' })],
    ['metric_goals', r.goal(smoking.id, '2026-01-01', { direction: 'none', strict: 1 })],
    ['metric_pauses', r.pause(water.id, '2026-04-01', { to_day: '2026-04-07' })],
    ['metric_changes', r.change(sleep.id, m.info.device_id, 'max', { before: '12', after: '12.5' })],
    ['metric_chains', r.chain(water.id, sleep.id)],
    ['lists', list],
    ['list_metrics', r.listMetric(list.id, sleep.id)],
    ['list_metrics', r.listMetric(list.id, water.id, { position: 1, deleted_at: DELETED })],
    ['metric_values', r.value(sleep.id, '2026-03-01', sleep1.id, null, { level_id: light.id })],
    ['metric_values', r.value(sleep.id, '2026-07-01', sleep2.id, null, { level_id: deep.id, source: 'import' })],
    ['metric_values', r.value(sleep.id, '2026-07-02', sleep2.id, null, { deleted_at: DELETED })],
    ['metric_values', r.value(old.id, '2026-03-01', old1.id, -3.75)],
    ['metric_values', r.value(smoking.id, '2026-05-02', smoking1.id, 1)],
    ['metric_increments', r.increment(water.id, '2026-03-01', water1.id, 0.25)],
    ['metric_increments', r.increment(water.id, '2026-03-01', water1.id, 0.25)],
    ['metric_increments', r.increment(water.id, '2026-03-01', water1.id, -0.1, { source: 'manual' })],
    ['metric_increments', r.increment(water.id, '2026-03-02', water1.id, 1, { deleted_at: DELETED })],
    ['day_marks', r.mark('2026-03-03', null, 'skipped')],
    ['day_marks', r.mark('2026-03-04', sleep.id, 'skipped')],
    ['logged_days', r.loggedDay('2026-03-01')],
    ['logged_days', { ...r.loggedDay('2026-03-02'), deleted_at: DELETED }],
    ['events', relapse],
    ['events', note],
    ['events', deletedNote],
    ['events', reached],
    ['quit_periods', r.quitPeriod(smoking.id, '2026-01-01', { ended_on: '2026-05-02', relapse_event_id: relapse.id })],
    ['quit_periods', r.quitPeriod(smoking.id, '2026-05-03')],
    ['metric_costs', r.cost(smoking.id, '2026-01-01', 5.5)],
    ['metric_costs', r.cost(smoking.id, '2026-07-01', 6, { currency: 'GBP', period: 'week' })],
    ['tags', tag],
    ['tags', travel],
    ['event_tags', r.eventTag(note.id, tag.id)],
    ['event_tags', r.eventTag(note.id, travel.id)],
    ...[goalSum, goalValue, goalAverage, goalList, goalOnce, goalDeleted].map(
      (g) => ['year_goals', g] as ['year_goals', typeof g],
    ),
    ['goal_entries', r.goalEntry(goalSum.id, '2026-02-01', 3)],
    ['goal_entries', r.goalEntry(goalSum.id, '2026-03-01', -2, { note: 'Ñandú, ünïcödé 📚' })],
    ['goal_entries', r.goalEntry(goalSum.id, '2026-02-14', 1, { deleted_at: DELETED })],
    ['goal_entries', r.goalEntry(goalValue.id, '2026-05-03', 1500)],
    ['goal_entries', r.goalEntry(goalAverage.id, '2026-02-10', 1.7)],
    ['goal_items', r.goalItem(goalList.id, 'Spain', 0, { done_on: '2026-04-10', note: 'Two weeks' })],
    ['goal_items', r.goalItem(goalList.id, 'Japan', 0.5)],
    [
      'goal_changes',
      r.goalChange(goalSum.id, m.info.device_id, 'edit', { before: '{"target":20}', after: '{"target":30}' }),
    ],
    ['user_settings', r.userSetting('language', 'es')],
    ['user_settings', r.userSetting('dayStartsAtHour', 4)],
    ['device_settings', r.deviceSetting('textSize', 'large')],
    ['erase_requests', r.eraseRequest('metric', old.id)],
  );
  return m;
}

/** A database the demo filled, as the page's first start does. */
async function demoDatabase(): Promise<SqlDriver> {
  const db = await memoryDriver();
  await fillDemo(db, { today: '2026-12-19', days: 60 });
  return db;
}

/** The file's text without its time, which is all that may differ between two exports of the same data. */
const timeless = (b: Backup) => backupJson({ ...b, exported_at: NOW });

/** Export `db`, import the file into a new empty database, and export that. */
async function roundTrip(db: SqlDriver) {
  const first = await exportBackup(db);
  const copy = await memoryDriver();
  await importBackup(copy, readBackup(backupJson(first)), { replaceDemo: false });
  return { first, second: await exportBackup(copy), copy };
}

describe('an export imported into an empty database exports as the same file', () => {
  test('the demo, which stays marked as the demo', async () => {
    const demo = await demoDatabase();
    const { first, second, copy } = await roundTrip(demo);
    expect(first.origin).toBe('demo');
    expect(first.tables.metric_values.length).toBeGreaterThan(500);
    expect(timeless(second)).toBe(timeless(first));
    expect((await readInfo(copy))?.origin).toBe('demo');
    expect(await checkModel(copy)).toEqual([]);
    // Every table row for row, column for column (step 5.14). Only database_info is not in the file: it is this
    // device's (its id, its first day); the look in device_settings goes with the file, and comes back with it.
    expect([...EXPORTED].sort()).toEqual(TABLE_NAMES.filter((t) => t !== 'database_info').sort());
    for (const table of EXPORTED) {
      expect(await copy.query(`SELECT * FROM ${table} ORDER BY id`), table).toEqual(
        await demo.query(`SELECT * FROM ${table} ORDER BY id`),
      );
    }
  });

  test('a template’s metric renamed keeps its own name, and the template’s words the rest, through the file', async () => {
    const { repo, db } = await localRepository(onlyMetrics('sleep'));
    const tpl = templateOf('meditation')!;
    const { draft } = draftOfForm(formOfTemplate(tpl, '2026-12-01', groupCategory(tpl.group, [])));
    const made = await repo.createMetric(draft!);
    const own = draftOf(made);
    await repo.editMetric(
      made.metric.id,
      { ...own, metric: { ...own.metric, name: 'Sitting' } },
      { from: '2026-12-05' },
    );
    await repo.saveValues('2026-12-05', { [made.metric.id]: { value: 1 } });

    const { copy } = await roundTrip(db);
    const back = (
      await (await LocalRepository.open(copy, { settingOptions: SETTING_OPTIONS })).getDefinitions()
    ).metrics.find((d) => d.metric.id === made.metric.id)!;
    expect(back.metric).toMatchObject({
      name: 'Sitting',
      template_key: 'meditation',
      name_from_template: 0,
      hint_from_template: 1,
    });
    expect(asShown(back, 'es').metric.name).toBe('Sitting');
    expect(asShown(back, 'es').metric.hint).toBe(templateText('es', 'meditation', 'hint'));
    expect(await checkModel(copy)).toEqual([]);
  });

  test('400 made-up goals: each is read and drawn as numbers, and comes back the same', async () => {
    const m = await testModel();
    const { next: random } = seeded(77);
    let at = Date.parse(NOW);
    const defs = Array.from({ length: 400 }, () =>
      randomYearGoal(random, () => makeRows(m.info.profile_id, new Date((at += 1000)).toISOString())),
    );
    await m.db.batch(
      defs.flatMap((d) => [
        insert('year_goals', d.goal),
        ...d.entries.map((e) => insert('goal_entries', e)),
        ...d.items.map((i) => insert('goal_items', i)),
      ]),
    );
    expect(await checkModel(m.db)).toEqual([]);
    const { first, second, copy } = await roundTrip(m.db);
    expect(timeless(second)).toBe(timeless(first));
    expect(await checkModel(copy)).toEqual([]);

    const goalsIn = async (db: SqlDriver) =>
      (await (await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS })).getYearGoals()).goals;
    const [before, after] = [await goalsIn(m.db), await goalsIn(copy)];
    expect(before).toHaveLength(defs.length);
    expect(after).toEqual(before);
    for (const goal of after)
      for (const today of ['2026-01-01', '2027-07-01', '2029-02-28', '2040-01-01']) {
        const read = readYearGoal(goal, today);
        const numbers = [read.now, read.asked, read.share, read.pace?.asked, read.pace?.judged, read.pace?.parts];
        expect(numbers.filter((n) => n != null && !Number.isFinite(n))).toEqual([]);
        expect(addedByMonth(goal, today).every((x) => Number.isFinite(x.added))).toBe(true);
      }
  });

  test('every kind of row: deleted ones, versions, levels, +1 corrections, every kind of year goal', async () => {
    const m = await everyKindOfRow();
    expect(await checkModel(m.db)).toEqual([]);
    const { first, second, copy } = await roundTrip(m.db);
    for (const table of EXPORTED) expect(first.tables[table].length, table).toBeGreaterThan(0);
    expect(timeless(second)).toBe(timeless(first));
    // Row for row, column for column, as the database holds them.
    for (const table of EXPORTED) {
      expect(await copy.query(`SELECT * FROM ${table} ORDER BY id`), table).toEqual(
        await m.db.query(`SELECT * FROM ${table} ORDER BY id`),
      );
    }
    const info = (await readInfo(copy))!;
    expect(info).toMatchObject({ origin: 'user', profile_id: m.info.profile_id, schema_version: 5 });
    expect(info.device_id, 'the device id stays with the device').not.toBe(m.info.device_id);
  });
});

test('an export from before the four palettes, with every old look setting and weeks from Sunday, comes in', async () => {
  const m = await everyKindOfRow();
  await m.write(...(oldSettingRows(m.rows) as never[]));
  const { first, second, copy } = await roundTrip(m.db);
  expect(timeless(second)).toBe(timeless(first)); // its old settings too: a copy loses nothing
  const settings = await (await LocalRepository.open(copy, { settingOptions: SETTING_OPTIONS })).getSettings();
  expect(settings).toMatchObject({ palette: 'blue-violet', language: 'es', textSize: 'large' });
  for (const key of OLD_KEYS) expect(Object.keys(settings)).not.toContain(key);
});

describe('the file', () => {
  test('has the schema version, the origin and the profile, then each table with one row a line', async () => {
    const m = await everyKindOfRow();
    const backup = await exportBackup(m.db, new Date(NOW));
    const text = backupJson(backup);
    expect(JSON.parse(text)).toEqual(backup);
    expect(backup).toMatchObject({ format: 'life-stats', schema_version: 5, origin: 'user', exported_at: NOW });
    expect(backup.profile_id).toBe(m.info.profile_id);
    expect(Object.keys(backup.tables)).toEqual(EXPORTED);
    expect(Object.keys(backup.tables)).not.toContain('database_info');
    const lines = text.split('\n');
    expect(lines.filter((l) => l.startsWith('      {')).length).toBe(
      EXPORTED.reduce((n, t) => n + backup.tables[t].length, 0),
    );
  });

  test('an empty database has nothing to export', async () => {
    await expect(exportBackup(await memoryDriver())).rejects.toThrow('nothing to export');
  });
});

describe('where an import may go', () => {
  let demoFile: Backup;
  let userFile: Backup;
  beforeAll(async () => {
    demoFile = await exportBackup(await demoDatabase());
    userFile = await exportBackup((await everyKindOfRow()).db);
  });

  test('an empty database is filled, as the file says: demo or user', async () => {
    for (const file of [demoFile, userFile]) {
      const db = await memoryDriver();
      expect(await importTarget(db)).toBe('empty');
      await importBackup(db, file, { replaceDemo: false });
      expect(await importTarget(db)).toBe(file.origin);
    }
  });

  test('a new database (the welcome screen’s "Import a copy") is filled as an empty one is, without a question', async () => {
    for (const file of [demoFile, userFile]) {
      const db = await memoryDriver();
      await openDatabase(db, 'new');
      const before = (await readInfo(db))!;
      expect(await importTarget(db)).toBe('new');
      await importBackup(db, file, { replaceDemo: false });
      expect(timeless(await exportBackup(db))).toBe(timeless(file));
      expect(await readInfo(db)).toMatchObject({ origin: file.origin, device_id: before.device_id });
      expect(await checkModel(db)).toEqual([]);
    }
  });

  test('the demo is replaced only after a yes, in one go, keeping the device', async () => {
    const db = await demoDatabase();
    const before = (await readInfo(db))!;
    const demo = timeless(await exportBackup(db));
    expect(await importTarget(db)).toBe('demo');
    await expect(importBackup(db, userFile, { replaceDemo: false })).rejects.toThrow(ImportRefused);
    expect(timeless(await exportBackup(db)), 'without the yes, the demo is as it was').toBe(demo);

    await importBackup(db, userFile, { replaceDemo: true });
    expect(timeless(await exportBackup(db))).toBe(timeless(userFile));
    const after = (await readInfo(db))!;
    expect(after).toMatchObject({ origin: 'user', profile_id: userFile.profile_id, device_id: before.device_id });
    expect(await checkModel(db)).toEqual([]);
  });

  test("a database with the user's own log is refused and left as it was", async () => {
    const m = await everyKindOfRow();
    const before = timeless(await exportBackup(m.db));
    expect(await importTarget(m.db)).toBe('user');
    for (const replaceDemo of [false, true]) {
      await expect(importBackup(m.db, demoFile, { replaceDemo })).rejects.toThrow('never overwrites');
    }
    expect(timeless(await exportBackup(m.db))).toBe(before);
  });

  test('it is one transaction: a write that fails leaves the demo whole', async () => {
    const db = await demoDatabase();
    const before = timeless(await exportBackup(db));
    // The write that fails comes after the file's last rows (device_settings is the last table), in the same batch.
    // An import that cleared the demo in a batch of its own would lose it here.
    const last = (st: Statement[]) => st.some((s) => s.sql.startsWith('INSERT INTO device_settings'));
    const failing: SqlDriver = {
      ...db,
      query: (sql, params) => db.query(sql, params),
      batch: (st: Statement[]) => db.batch(last(st) ? [...st, { sql: 'INSERT INTO nowhere VALUES (1)' }] : st),
    };
    await expect(importBackup(failing, userFile, { replaceDemo: true })).rejects.toThrow();
    expect(timeless(await exportBackup(db))).toBe(before);
  });
});

describe('a file the import refuses before writing anything', () => {
  let good: Backup;
  beforeAll(async () => {
    good = await exportBackup((await everyKindOfRow()).db);
  });
  /** The good file with one change; the change may break it in place. */
  const changed = (change: (doc: Record<string, unknown> & { tables: Record<string, unknown[]> }) => void) => {
    const doc = JSON.parse(backupJson(good)) as Record<string, unknown> & { tables: Record<string, unknown[]> };
    change(doc);
    return JSON.stringify(doc);
  };
  const firstRow = (doc: { tables: Record<string, unknown[]> }, table: string) =>
    doc.tables[table]![0] as Record<string, unknown>;

  test.each([
    ['not JSON', '{"format": "life-stats",', "isn't JSON"],
    ['another JSON file', '{"metrics": []}', "isn't a Life Stats export"],
    ['a list', '[]', "isn't a Life Stats export"],
  ])('%s', (_, text, message) => {
    expect(() => readBackup(text)).toThrow(message);
  });

  test.each([
    ['another schema version', (d) => (d.schema_version = 1), 'schema version 1, and this app reads version 5'],
    ['no origin', (d) => delete d.origin, 'demo or a log'],
    ['a profile id that is not a UUID', (d) => (d.profile_id = 'me'), 'profile id'],
    ['no tables', (d) => Reflect.deleteProperty(d, 'tables'), 'no tables'],
    ["a table it doesn't know", (d) => (d.tables.passwords = []), "doesn't know, passwords"],
    ['database_info as a table', (d) => (d.tables.database_info = []), "doesn't know, database_info"],
    ['a table missing', (d) => delete d.tables.events, 'the table events is missing'],
    ["a column it doesn't know", (d) => (firstRow(d, 'metrics')['name) VALUES (1); --'] = 1), "metrics doesn't have"],
    ['a column missing', (d) => delete firstRow(d, 'metrics').name, "metrics doesn't have"],
    ['a value that is not text or a number', (d) => (firstRow(d, 'metrics').name = { a: 1 }), 'other than text'],
    ['a yes/no as true', (d) => (firstRow(d, 'metrics').in_records = true), 'other than text'],
    ['a row of another profile', (d) => (firstRow(d, 'tags').user_id = newId()), 'tags belongs to another profile'],
    [
      'an entry whose year goal is not there',
      (d) => (firstRow(d, 'goal_entries').goal_id = newId()),
      "one row breaks the data model's rules, the first in goal_entries: goal_id names a year_goals row that doesn't exist",
    ],
    [
      'a year goal with no number to reach',
      (d) => (firstRow(d, 'year_goals').target = null),
      'the first in year_goals: target: it needs the number to reach',
    ],
    [
      'an entry outside the term of its goal',
      (d) => (firstRow(d, 'goal_entries').day = '2031-01-01'),
      "the first in goal_entries: day: 2031-01-01 is outside the goal's term",
    ],
    ['a kind of event the model has not', (d) => (firstRow(d, 'events').kind = 'party'), "kind can't be party"],
    [
      'a value under an id its parts do not give',
      (d) => (firstRow(d, 'metric_values').id = derivedId('value', 'x', 'y')),
      'not derived from its parts',
    ],
  ] as [string, (d: Record<string, unknown> & { tables: Record<string, unknown[]> }) => void, string][])(
    '%s',
    (_, change, message) => {
      expect(() => readBackup(changed(change))).toThrow(ImportRefused);
      expect(() => readBackup(changed(change))).toThrow(message);
    },
  );

  test('the file the export writes is accepted as it is', () => {
    expect(readBackup(backupJson(good))).toEqual(good);
  });

  test('the import writes only the columns the schema has, whatever the file names', async () => {
    const db = await memoryDriver();
    await openDatabase(db, 'demo');
    const sent: string[] = [];
    const spy: SqlDriver = {
      ...db,
      query: (s, p) => db.query(s, p),
      batch: (st) => (sent.push(...st.map((s) => s.sql)), db.batch(st)),
    };
    await importBackup(spy, good, { replaceDemo: true });
    const inserts = sent.filter((s) => s.startsWith('INSERT INTO') && !s.startsWith('INSERT INTO database_info'));
    for (const sql of new Set(inserts)) {
      const [, table, columns] = /^INSERT INTO (\w+) \(([^)]*)\)/.exec(sql)!;
      expect(columns!.split(', '), table).toEqual(COLUMNS[table as keyof typeof COLUMNS]);
    }
  });
});
