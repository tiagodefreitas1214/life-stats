// Schema version 5 (ADR 0015, 0021, 0026): it runs on the app's SQLite, matches its TypeScript types column for column, gives
// every table the columns its rows need, keeps PowerSync's client rules (ADR 0012), and every link it relies on is
// declared and points at a table that exists.
import { beforeAll, describe, expect, test } from 'vitest';
import { testModel, type TestModel } from '../testing/model';
import {
  ALLOWED,
  COLUMNS,
  DERIVED,
  LINKS,
  NOT_LINKS,
  SCHEMA_VERSION,
  TABLES,
  TABLE_NAMES,
  schemaStatements,
} from './schema';
import type { Rows, TableName } from './types';

let m: TestModel;
const columns = new Map<TableName, { name: string; type: string; notnull: number; pk: number }[]>();

beforeAll(async () => {
  m = await testModel();
  for (const table of TABLE_NAMES) columns.set(table, await m.db.query(`PRAGMA table_info(${table})`));
});

/** One complete row of every table, built as the app builds them. */
function samples(): { [K in TableName]: Rows[K] } {
  const r = m.rows;
  const metric = r.metric({ name: 'Sleep' });
  const version = r.version(metric.id, '2026-01-01');
  const goal = r.yearGoal('sum', 'Read 30 books', '2026-01-01', { target: 30 });
  const event = r.event('2026-03-01');
  const tag = r.tag({ name: 'Climbing' });
  const list = r.list({ name: 'Morning' });
  return {
    categories: r.category({ name: 'Body' }),
    lists: list,
    list_metrics: r.listMetric(list.id, metric.id),
    metrics: metric,
    metric_pauses: r.pause(metric.id, '2026-02-01'),
    metric_versions: version,
    metric_levels: r.level(metric.id, 0, 'Light'),
    metric_goals: r.goal(metric.id, '2026-01-01', { target: 8 }),
    metric_changes: r.change(metric.id, m.info.device_id, 'name'),
    metric_chains: r.chain(metric.id, r.metric().id),
    metric_values: r.value(metric.id, '2026-03-01', version.id, 7.5),
    metric_increments: r.increment(metric.id, '2026-03-01', version.id, 1),
    day_marks: r.mark('2026-03-01', metric.id, 'skipped'),
    logged_days: r.loggedDay('2026-03-01'),
    quit_periods: r.quitPeriod(metric.id, '2026-01-01'),
    metric_costs: r.cost(metric.id, '2026-01-01', 5),
    events: event,
    tags: tag,
    event_tags: r.eventTag(event.id, tag.id),
    year_goals: goal,
    goal_entries: r.goalEntry(goal.id, '2026-03-01', 2),
    goal_items: r.goalItem(goal.id, 'Spain', 0),
    goal_changes: r.goalChange(goal.id, m.info.device_id, 'create'),
    user_settings: r.userSetting('language', 'en'),
    erase_requests: r.eraseRequest('metric', metric.id),
    device_settings: r.deviceSetting('textSize', 'normal'),
    database_info: m.info,
  };
}

test('schema.sql makes exactly the declared tables, at version 5', async () => {
  const tables = await m.db.query<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  expect(tables.map((t) => t.name)).toEqual([...TABLE_NAMES].sort());
  expect(schemaStatements().filter((s) => s.sql.startsWith('CREATE TABLE'))).toHaveLength(TABLE_NAMES.length);
  expect(m.info.schema_version).toBe(SCHEMA_VERSION);
  expect(SCHEMA_VERSION).toBe(5);
});

test('each table has the columns of its TypeScript row type, no more and no fewer', () => {
  const rows = samples();
  for (const table of TABLE_NAMES) {
    const inSql = columns.get(table)!.map((c) => c.name);
    expect(Object.keys(rows[table]).sort(), table).toEqual([...inSql].sort());
  }
});

test('COLUMNS, read from schema.sql, names every column SQLite made, in its order', () => {
  // The import writes exactly these names (backup/import.ts), so they must be SQLite's own.
  expect(Object.keys(COLUMNS).sort()).toEqual([...TABLE_NAMES].sort());
  for (const table of TABLE_NAMES) expect(COLUMNS[table], table).toEqual(columns.get(table)!.map((c) => c.name));
});

describe('the columns every row needs', () => {
  test.each(TABLE_NAMES)('%s', (table) => {
    const names = columns.get(table)!.map((c) => c.name);
    const { scope, deletable } = TABLES[table];
    const id = columns.get(table)!.find((c) => c.name === 'id')!;
    expect(id.pk, 'id is the primary key').toBe(1);
    expect(columns.get(table)!.filter((c) => c.pk).length, 'one primary key column').toBe(1);
    expect(names).toEqual(expect.arrayContaining(['id', 'created_at', 'updated_at']));
    expect(names.includes('user_id'), 'user_id on synced tables only').toBe(scope === 'synced');
    expect(names.includes('deleted_at'), 'deleted_at where rows can be deleted').toBe(deletable);
    for (const c of ['id', 'created_at', 'updated_at', ...(scope === 'synced' ? ['user_id'] : [])]) {
      expect(columns.get(table)!.find((x) => x.name === c)!.notnull, `${c} is NOT NULL`).toBe(1);
    }
  });
});

describe("PowerSync's client rules (ADR 0012)", () => {
  test('ids are text, and every column is TEXT, INTEGER or REAL', () => {
    for (const table of TABLE_NAMES) {
      for (const c of columns.get(table)!) {
        expect(['TEXT', 'INTEGER', 'REAL'], `${table}.${c.name}`).toContain(c.type);
        if (c.name === 'id' || c.name.endsWith('_id')) expect(c.type, `${table}.${c.name}`).toBe('TEXT');
      }
    }
  });

  test('no foreign keys, unique indexes beyond the primary key, triggers, views or CHECKs', async () => {
    for (const table of TABLE_NAMES) {
      expect(await m.db.query(`PRAGMA foreign_key_list(${table})`), table).toEqual([]);
      const indexes = await m.db.query<{ name: string; unique: number; origin: string }>(`PRAGMA index_list(${table})`);
      expect(
        indexes.filter((i) => i.unique && i.origin !== 'pk'),
        table,
      ).toEqual([]);
    }
    const others = await m.db.query("SELECT type, name FROM sqlite_master WHERE type IN ('trigger', 'view')");
    expect(others).toEqual([]);
    expect(
      schemaStatements()
        .map((s) => s.sql)
        .join('\n'),
    ).not.toMatch(/\b(CHECK|REFERENCES|UNIQUE)\b|\)\s*STRICT\b/i); // a STRICT table; `strict` is a goal's column
  });
});

describe('links', () => {
  test('every *_id column is a declared link, or declared as naming no row', () => {
    for (const table of TABLE_NAMES) {
      for (const c of columns.get(table)!) {
        if (!c.name.endsWith('_id') || c.name === 'user_id') continue;
        const declared = LINKS.some((l) => l.table === table && l.column === c.name);
        expect(declared || NOT_LINKS.includes(`${table}.${c.name}`), `${table}.${c.name}`).toBe(true);
      }
    }
  });

  test('every declared link joins two columns that exist, and its optional flag matches NOT NULL', () => {
    for (const l of LINKS) {
      const column = columns.get(l.table)?.find((c) => c.name === l.column);
      expect(column, `${l.table}.${l.column}`).toBeDefined();
      expect(columns.get(l.to), l.to).toBeDefined();
      expect(column!.notnull === 0, `${l.table}.${l.column} optional`).toBe(l.optional);
    }
    for (const n of NOT_LINKS) {
      const [table, column] = n.split('.');
      expect(
        columns.get(table as TableName)?.some((c) => c.name === column),
        n,
      ).toBe(true);
    }
  });

  test('every declared closed set and derived id names a column or table that exists', () => {
    for (const a of ALLOWED)
      expect(
        columns.get(a.table)?.some((c) => c.name === a.column),
        a.column,
      ).toBe(true);
    for (const table of Object.keys(DERIVED)) expect(TABLE_NAMES).toContain(table);
  });
});

test('one complete row of every table goes in and comes back as it went', async () => {
  const rows = samples();
  // The metric the chain sample follows, so every link has its row.
  const cue = rows.metric_chains.after_metric_id;
  await m.write(['metrics', m.rows.metric({ id: cue, name: 'Coffee' })]);
  await m.write(
    ...TABLE_NAMES.filter((t) => t !== 'database_info').map(
      (t) => [t, rows[t]] as { [K in TableName]: [K, Rows[K]] }[TableName],
    ),
  );
  for (const table of TABLE_NAMES) {
    const back = await m.db.query(`SELECT * FROM ${table} WHERE id = ?`, [rows[table].id]);
    expect(back, table).toEqual([rows[table]]);
  }
});
