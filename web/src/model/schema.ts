// Schema version 5 (ADR 0026, extending 0021, 0018, 0015 and 0013) as code: its SQL, and what SQL doesn't enforce under
// PowerSync's client rules (ADR 0012), declared so checkModel (check.ts) and the tests can: each table's scope, every
// link, every closed set of values, and every id derived from its row's parts.
import type { Statement } from '../db/driver';
import { derivedId } from './ids';

/** The key of the built-in "Other" category: one live row per profile, never deleted or archived. */
export const OTHER_KEY = 'other';
/** A profile's "Other" category: the same id on every device of that profile. */
export const otherCategoryId = (profileId: string) => derivedId('category', profileId, OTHER_KEY);
import schemaSql from './schema.sql?raw';
import type { Rows, TableName } from './types';

/**
 * Until 0.7.0 the schema changes freely with no migration: an older demo database is rebuilt, and an older one of
 * the user's is refused (repository/start.ts).
 */
export const SCHEMA_VERSION = 5;

/** schema.sql as statements, one per CREATE (a driver runs one statement at a time). */
export function schemaStatements(): Statement[] {
  return schemaSql
    .replace(/--[^\n]*/g, '')
    .split(';')
    .map((sql) => sql.trim())
    .filter(Boolean)
    .map((sql) => ({ sql }));
}

/** synced: Phase 10 syncs it, and its rows carry user_id. local: this device only. deletable: has deleted_at. */
export const TABLES: Record<TableName, { scope: 'synced' | 'local'; deletable: boolean }> = {
  categories: { scope: 'synced', deletable: true },
  lists: { scope: 'synced', deletable: true },
  list_metrics: { scope: 'synced', deletable: true },
  metrics: { scope: 'synced', deletable: true },
  metric_pauses: { scope: 'synced', deletable: true },
  metric_versions: { scope: 'synced', deletable: true },
  metric_levels: { scope: 'synced', deletable: true },
  metric_goals: { scope: 'synced', deletable: true },
  metric_changes: { scope: 'synced', deletable: false },
  metric_chains: { scope: 'synced', deletable: true },
  metric_values: { scope: 'synced', deletable: true },
  metric_increments: { scope: 'synced', deletable: true },
  day_marks: { scope: 'synced', deletable: true },
  logged_days: { scope: 'synced', deletable: true },
  quit_periods: { scope: 'synced', deletable: true },
  metric_costs: { scope: 'synced', deletable: true },
  events: { scope: 'synced', deletable: true },
  tags: { scope: 'synced', deletable: true },
  event_tags: { scope: 'synced', deletable: true },
  year_goals: { scope: 'synced', deletable: true },
  goal_entries: { scope: 'synced', deletable: true },
  goal_items: { scope: 'synced', deletable: true },
  goal_changes: { scope: 'synced', deletable: false },
  user_settings: { scope: 'synced', deletable: true },
  erase_requests: { scope: 'synced', deletable: false },
  device_settings: { scope: 'local', deletable: false },
  database_info: { scope: 'local', deletable: false },
};

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/**
 * Each table's columns, in schema.sql's order, read from its CREATE TABLE. An import writes these names, never the
 * ones a file brings (backup/import.ts); schema.test.ts checks them against SQLite's own list.
 */
export const COLUMNS = Object.fromEntries(
  schemaStatements()
    .map((s) => /^CREATE TABLE (\w+) \(([\s\S]*)\)$/.exec(s.sql))
    .filter((m) => m !== null)
    .map((m) => [m[1], m[2]!.split(',').map((column) => column.trim().split(/\s+/)[0]!)]),
) as Record<TableName, readonly string[]>;

/** A column that names a row of another table. Every `*_id` column except id and user_id is one. */
export interface Link {
  table: TableName;
  column: string;
  to: TableName;
  /** Null allowed: the link is optional. */
  optional: boolean;
}

const link = (table: TableName, column: string, to: TableName, optional = false): Link => ({
  table,
  column,
  to,
  optional,
});

export const LINKS: Link[] = [
  link('list_metrics', 'list_id', 'lists'),
  link('list_metrics', 'metric_id', 'metrics'),
  link('metrics', 'category_id', 'categories', true),
  link('metrics', 'archived_with', 'categories', true),
  link('metrics', 'deleted_with', 'categories', true),
  link('metric_pauses', 'metric_id', 'metrics'),
  link('metric_versions', 'metric_id', 'metrics'),
  link('metric_levels', 'metric_id', 'metrics'),
  link('metric_goals', 'metric_id', 'metrics'),
  link('metric_changes', 'metric_id', 'metrics'),
  link('metric_chains', 'metric_id', 'metrics'),
  link('metric_chains', 'after_metric_id', 'metrics'),
  link('metric_values', 'metric_id', 'metrics'),
  link('metric_values', 'level_id', 'metric_levels', true),
  link('metric_values', 'version_id', 'metric_versions'),
  link('metric_increments', 'metric_id', 'metrics'),
  link('metric_increments', 'version_id', 'metric_versions'),
  link('day_marks', 'metric_id', 'metrics', true),
  link('quit_periods', 'metric_id', 'metrics'),
  link('quit_periods', 'relapse_event_id', 'events', true),
  link('metric_costs', 'metric_id', 'metrics'),
  link('events', 'metric_id', 'metrics', true),
  link('events', 'goal_id', 'year_goals', true),
  link('event_tags', 'event_id', 'events'),
  link('event_tags', 'tag_id', 'tags'),
  link('year_goals', 'tag_id', 'tags', true),
  link('goal_entries', 'goal_id', 'year_goals'),
  link('goal_items', 'goal_id', 'year_goals'),
  link('goal_changes', 'goal_id', 'year_goals'),
];

/** `*_id` columns that are not links: they name a device or a profile, not a row. */
export const NOT_LINKS = [
  'metric_changes.device_id',
  'goal_changes.device_id',
  'erase_requests.target_id',
  'database_info.profile_id',
  'database_info.device_id',
];

/** The closed sets of values a text column may hold (SQL has no CHECKs under the client rules). */
export const ALLOWED: { table: TableName; column: string; values: readonly (string | null)[] }[] = [
  { table: 'metrics', column: 'priority', values: ['high', 'normal', 'low'] },
  { table: 'metrics', column: 'better', values: ['higher', 'lower', 'neither'] },
  { table: 'metrics', column: 'summary', values: ['total', 'average', null] },
  { table: 'metrics', column: 'state', values: ['active', 'archived'] },
  { table: 'metric_versions', column: 'type', values: ['bool', 'number', 'scale', 'level'] },
  { table: 'metric_versions', column: 'input', values: ['value', 'increment'] },
  { table: 'metric_versions', column: 'time_format', values: ['hm', null] },
  { table: 'metric_versions', column: 'log_control', values: ['bar', 'number', 'buttons', null] },
  { table: 'metric_versions', column: 'when_blank', values: ['default', 'blank', 'last'] },
  { table: 'metric_goals', column: 'measure', values: ['day', 'total', 'average'] },
  { table: 'metric_goals', column: 'direction', values: ['at_least', 'at_most', 'between', 'none'] },
  { table: 'metric_goals', column: 'period', values: ['day', 'week', 'month', 'year'] },
  { table: 'metric_goals', column: 'days_limit', values: ['at_least', 'at_most', null] },
  { table: 'metric_values', column: 'source', values: ['manual', 'import', 'health'] },
  { table: 'metric_increments', column: 'source', values: ['plus_one', 'manual', 'import', 'health'] },
  { table: 'day_marks', column: 'mark', values: ['done', 'skipped'] },
  { table: 'metric_costs', column: 'period', values: ['day', 'week', 'month'] },
  { table: 'events', column: 'kind', values: ['note', 'relapse', 'milestone', 'goal_reached', 'metric_change'] },
  { table: 'year_goals', column: 'kind', values: ['sum', 'value', 'average', 'checklist', 'once'] },
  { table: 'year_goals', column: 'direction', values: ['up', 'down', null] },
  { table: 'year_goals', column: 'counts', values: ['end', 'any', null] },
  { table: 'year_goals', column: 'time_format', values: ['ms', 'hm', null] },
  { table: 'year_goals', column: 'reminders', values: ['none', 'half', 'thirds', 'quarters'] },
  { table: 'erase_requests', column: 'target', values: ['metric', 'category', 'year_goal', 'event', 'everything'] },
  { table: 'database_info', column: 'origin', values: ['new', 'demo', 'user'] },
];

/**
 * The rows whose id comes from their parts, so two devices that write "the same thing" write one row. `id` answers
 * the id the row must have, or null when the row's id is free (a whole-day mark always has one; an event only when
 * it's a goal's 'goal_reached').
 */
export const DERIVED: { [K in TableName]?: (row: Rows[K]) => string | null } = {
  categories: (r) => (r.key === OTHER_KEY ? otherCategoryId(r.user_id) : null),
  list_metrics: (r) => derivedId('list_metric', r.list_id, r.metric_id),
  metric_chains: (r) => derivedId('chain', r.metric_id),
  metric_values: (r) => derivedId('value', r.metric_id, r.day),
  day_marks: (r) => (r.metric_id ? derivedId('mark', r.metric_id, r.day) : derivedId('day_mark', r.user_id, r.day)),
  logged_days: (r) => derivedId('logged_day', r.user_id, r.day),
  events: (r) => (r.kind === 'goal_reached' && r.goal_id ? derivedId('goal_reached', r.goal_id) : null),
  tags: (r) => (r.key ? derivedId('tag', r.user_id, r.key) : null),
  event_tags: (r) => derivedId('event_tag', r.event_id, r.tag_id),
  user_settings: (r) => derivedId('user_setting', r.user_id, r.key),
  device_settings: (r) => derivedId('device_setting', r.key),
};

/** An INSERT of one row, its columns named by the object's keys. */
export function insert<K extends TableName>(table: K, row: Rows[K]): Statement {
  const columns = Object.keys(row);
  return {
    sql: `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    params: Object.values(row) as Statement['params'],
  };
}

/** An UPDATE of some columns of one row, found by its id. */
export function update<K extends TableName>(table: K, id: string, changes: Partial<Rows[K]>): Statement {
  const columns = Object.keys(changes);
  return {
    sql: `UPDATE ${table} SET ${columns.map((c) => c + ' = ?').join(', ')} WHERE id = ?`,
    params: [...(Object.values(changes) as NonNullable<Statement['params']>), id],
  };
}
