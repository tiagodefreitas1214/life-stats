// checkModel: what SQL constraints would catch, checked in code instead, because PowerSync's client rules (ADR 0012)
// leave the schema without foreign keys, CHECKs or unique indexes. It reads the whole database and lists every
// problem; an empty list means the data keeps the model's rules. The Repository's tests run it after every write, and
// the import runs checkRows on a file's rows before it writes any (backup/import.ts).
import type { Row, SqlDriver } from '../db/driver';
import { isUuid } from './ids';
import { ALLOWED, DERIVED, LINKS, TABLES, TABLE_NAMES } from './schema';
import { limitIssue, validateMetric, type Issue } from '../metrics/validate';
import type {
  MetricGoalRow,
  MetricLevelRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
  Rows,
  TableName,
} from './types';

export interface Problem {
  table: TableName;
  id: string;
  problem: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
const isDayColumn = (c: string) => c === 'day' || /_(day|on|from)$/.test(c);
const isInstantColumn = (c: string) => /_at$/.test(c);

/** Rows that must be one per key among the live rows (deleted ones aside). */
const ONE_PER: { table: TableName; columns: string[] }[] = [
  { table: 'metric_versions', columns: ['metric_id', 'valid_from'] },
  { table: 'metric_goals', columns: ['metric_id', 'valid_from'] },
  { table: 'metric_costs', columns: ['metric_id', 'valid_from'] },
  { table: 'metric_values', columns: ['metric_id', 'day'] },
  { table: 'day_marks', columns: ['user_id', 'metric_id', 'day'] },
  { table: 'list_metrics', columns: ['list_id', 'metric_id'] },
  { table: 'metric_chains', columns: ['metric_id'] },
  { table: 'event_tags', columns: ['event_id', 'tag_id'] },
  { table: 'goal_tags', columns: ['goal_id', 'tag_id'] },
  { table: 'user_settings', columns: ['user_id', 'key'] },
  { table: 'device_settings', columns: ['key'] },
];

export async function checkModel(db: SqlDriver): Promise<Problem[]> {
  const rows = new Map<TableName, Row[]>();
  for (const table of TABLE_NAMES) rows.set(table, await db.query(`SELECT * FROM ${table}`));
  return checkRows(rows);
}

/** The same checks on rows already read: every table's rows, database_info's included. */
export function checkRows(rows: ReadonlyMap<TableName, readonly Row[]>): Problem[] {
  const byId = new Map<TableName, Map<string, Row>>(
    TABLE_NAMES.map((t) => [t, new Map(rows.get(t)!.map((r) => [String(r.id), r]))]),
  );
  const live = (t: TableName) => rows.get(t)!.filter((r) => !r.deleted_at);
  const problems: Problem[] = [];
  const add = (table: TableName, row: Row, problem: string) => problems.push({ table, id: String(row.id), problem });

  for (const table of TABLE_NAMES) {
    for (const row of rows.get(table)!) {
      if (table !== 'database_info' && !isUuid(row.id)) add(table, row, 'its id is not a UUID');
      if (TABLES[table].scope === 'synced' && !isUuid(row.user_id)) add(table, row, 'its user_id is not a UUID');
      for (const [column, value] of Object.entries(row)) {
        if (value === null) continue;
        if (isDayColumn(column) && !DAY.test(String(value))) add(table, row, `${column} is not a day: ${value}`);
        if (isInstantColumn(column) && !INSTANT.test(String(value)))
          add(table, row, `${column} is not a UTC time: ${value}`);
      }
      const derive = DERIVED[table] as ((r: Rows[TableName]) => string | null) | undefined;
      const expected = derive?.(row as unknown as Rows[TableName]);
      if (expected && row.id !== expected) add(table, row, 'its id is not derived from its parts');
    }
  }

  // A required link is never empty: its column is NOT NULL (schema.test.ts checks that). A link must name a row.
  for (const { table, column, to } of LINKS) {
    for (const row of rows.get(table)!) {
      const target = row[column];
      if (target !== null && !byId.get(to)!.has(String(target))) {
        add(table, row, `${column} names a ${to} row that doesn't exist`);
      }
    }
  }

  for (const { table, column, values } of ALLOWED) {
    for (const row of rows.get(table)!) {
      if (!values.includes(row[column] as string | null)) add(table, row, `${column} can't be ${String(row[column])}`);
    }
  }

  for (const { table, columns } of ONE_PER) {
    const seen = new Map<string, Row>();
    for (const row of live(table)) {
      const key = columns.map((c) => String(row[c])).join('\u001f');
      if (seen.has(key)) add(table, row, `a second live row for the same ${columns.join(' and ')}`);
      seen.set(key, row);
    }
  }

  // A value's version and level are its own metric's; so is a +1's version.
  const sameMetric = (table: 'metric_values' | 'metric_increments', column: string, to: TableName) => {
    for (const row of rows.get(table)!) {
      const other = row[column] === null ? undefined : byId.get(to)!.get(String(row[column]));
      if (other && other.metric_id !== row.metric_id) add(table, row, `${column} belongs to another metric`);
    }
  };
  sameMetric('metric_values', 'version_id', 'metric_versions');
  sameMetric('metric_values', 'level_id', 'metric_levels');
  sameMetric('metric_increments', 'version_id', 'metric_versions');

  checkValues(rows, byId, add);
  checkMetrics(rows, problems);

  const versioned = new Set(live('metric_versions').map((v) => v.metric_id));
  for (const metric of rows.get('metrics')!) {
    if (!versioned.has(metric.id)) add('metrics', metric, 'it has no version, so nothing says how it is measured');
  }

  // Chains: a metric never follows itself, and following the cues never comes back round.
  const cue = new Map(live('metric_chains').map((c) => [String(c.metric_id), String(c.after_metric_id)]));
  for (const chain of live('metric_chains')) {
    const seen = new Set<string>([String(chain.metric_id)]);
    for (let at = cue.get(String(chain.metric_id)); at; at = cue.get(at)) {
      if (seen.has(at)) {
        add('metric_chains', chain, 'its chain goes round in a circle');
        break;
      }
      seen.add(at);
    }
  }
  return problems;
}

type Add = (table: TableName, row: Row, problem: string) => void;

/** Rows of one table grouped by their metric. */
function byMetric<T>(rows: readonly Row[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(String(r.metric_id), [...(out.get(String(r.metric_id)) ?? []), r as T]);
  return out;
}

/**
 * Values (ADR 0015): a live value holds a level and no number when its version is a levels one, and a number and no
 * level otherwise.
 */
function checkValues(rows: ReadonlyMap<TableName, readonly Row[]>, byId: Map<TableName, Map<string, Row>>, add: Add) {
  for (const value of rows.get('metric_values')!) {
    if (value.deleted_at) continue;
    const version = byId.get('metric_versions')!.get(String(value.version_id));
    if (!version) continue;
    if (version.type === 'level') {
      if (value.level_id === null) add('metric_values', value, 'a levels value has no level');
      if (value.value !== null)
        add('metric_values', value, 'a levels value holds a number: its score is read through its level');
    } else {
      if (value.value === null)
        add('metric_values', value, 'a live value holds no number: clearing a value deletes its row');
      if (value.level_id !== null) add('metric_values', value, 'only a levels value has a level');
    }
  }
}

/**
 * Each live metric's definition, by the one validator the editor and the import use (metrics/validate.ts), and the
 * limit of active or paused metrics. Its rows are read as the repository reads them: every version, goal, level and
 * pause, deleted ones included.
 */
function checkMetrics(rows: ReadonlyMap<TableName, readonly Row[]>, problems: Problem[]) {
  const versions = byMetric<MetricVersionRow>(rows.get('metric_versions')!);
  const goals = byMetric<MetricGoalRow>(rows.get('metric_goals')!);
  const levels = byMetric<MetricLevelRow>(rows.get('metric_levels')!);
  const pauses = byMetric<MetricPauseRow>(rows.get('metric_pauses')!);
  const metrics = (rows.get('metrics')! as unknown as MetricRow[]).filter((m) => !m.deleted_at);
  const issues: Issue[] = [];
  for (const metric of metrics) {
    const id = metric.id;
    issues.push(
      ...validateMetric({
        metric,
        versions: versions.get(id) ?? [],
        goals: goals.get(id) ?? [],
        levels: [...(levels.get(id) ?? [])].sort((a, b) => a.position - b.position),
        pauses: pauses.get(id) ?? [],
      }),
    );
  }
  const limit = limitIssue(metrics);
  if (limit) issues.push(limit);
  for (const i of issues) problems.push({ table: i.table, id: i.id, problem: `${i.field}: ${i.reason}` });
}
