// checkModel: what SQL constraints would catch, checked in code instead, because PowerSync's client rules (ADR 0012)
// leave the schema without foreign keys, CHECKs or unique indexes. It reads the whole database and lists every
// problem; an empty list means the data keeps the model's rules. The Repository's tests run it after every write, and
// the import runs checkRows on a file's rows before it writes any (backup/import.ts).
import type { Row, SqlDriver } from '../db/driver';
import { isUuid } from './ids';
import { ALLOWED, DERIVED, LINKS, OTHER_KEY, TABLES, TABLE_NAMES } from './schema';
import { limitIssue, MAX_NAME, tokenName, validateMetric, type Issue } from '../metrics/validate';
import { validateYearGoal } from '../goals/validate';
import { MAX_TAG_NAME } from './limits';
import { BUILT_IN_TAGS, takenNames, whoHas } from './tags';
import type {
  EventTagRow,
  GoalEntryRow,
  GoalItemRow,
  MetricGoalRow,
  MetricLevelRow,
  MetricChainRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
  Rows,
  TableName,
  TagRow,
  YearGoalRow,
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
  { table: 'logged_days', columns: ['user_id', 'day'] },
  { table: 'list_metrics', columns: ['list_id', 'metric_id'] },
  { table: 'metric_chains', columns: ['metric_id'] },
  { table: 'event_tags', columns: ['event_id', 'tag_id'] },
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
  checkYearGoals(rows, problems, add);
  checkCategories(rows, add);
  checkLists(rows, add);
  checkTags(rows, add);
  checkMetricRows(rows, add);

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

/**
 * Categories (ADR 0018): each profile has one live "Other", never archived, and the database's own profile has it; a
 * category of the user's own has a name; a colour is a name in the token format.
 */
function checkCategories(rows: ReadonlyMap<TableName, readonly Row[]>, add: Add) {
  const others = new Map<string, Row[]>();
  for (const c of rows.get('categories')!) {
    const name = String(c.name ?? '').trim();
    if (c.key === OTHER_KEY) {
      if (!c.deleted_at) others.set(String(c.user_id), [...(others.get(String(c.user_id)) ?? []), c]);
      if (c.archived_at) add('categories', c, '"Other" is never archived');
    } else if (c.key === null && !name) add('categories', c, 'a category of your own has no name');
    if (name.length > MAX_NAME) add('categories', c, `its name is longer than ${MAX_NAME} characters`);
    if (c.color !== null && !tokenName(String(c.color))) add('categories', c, `its colour can't be ${String(c.color)}`);
  }
  for (const list of others.values())
    for (const extra of list.slice(1)) add('categories', extra, 'a second live "Other"');
  const [info] = rows.get('database_info') ?? [];
  if (info && !others.has(String(info.profile_id))) {
    add('database_info', info, 'its profile has no live "Other" category');
  }
}

/** A list (step 5.9c) has a name of the user's, of a name's length, and a colour only by name. */
function checkLists(rows: ReadonlyMap<TableName, readonly Row[]>, add: Add) {
  for (const l of rows.get('lists')!) {
    const name = String(l.name ?? '').trim();
    if (!name) add('lists', l, 'a list has no name');
    if (name.length > MAX_NAME) add('lists', l, `its name is longer than ${MAX_NAME} characters`);
    if (l.color !== null && !tokenName(String(l.color))) add('lists', l, `its colour can't be ${String(l.color)}`);
  }
}

/**
 * A tag with a key is one of the built-in ones, never deleted. One of the user's own has a name no other has, in either
 * language of a built-in one, and a colour only by name (repository/tags.ts).
 */
function checkTags(rows: ReadonlyMap<TableName, readonly Row[]>, add: Add) {
  const tags = rows.get('tags')! as unknown as TagRow[];
  const taken = takenNames(tags, rows.get('event_tags')! as unknown as EventTagRow[]);
  for (const tag of tags) {
    const row = tag as unknown as Row;
    const name = tag.name.trim();
    if (tag.key !== null) {
      if (!BUILT_IN_TAGS.includes(tag.key)) add('tags', row, `no built-in tag has the key "${tag.key}"`);
      if (tag.deleted_at) add('tags', row, 'a built-in tag is never deleted');
      continue;
    }
    if (!name) add('tags', row, 'a tag of your own has no name');
    if (name.length > MAX_TAG_NAME) add('tags', row, `its name is longer than ${MAX_TAG_NAME} characters`);
    if (tag.color !== null && !tokenName(tag.color)) add('tags', row, `its colour can't be ${tag.color}`);
    const twin = tag.deleted_at || !name ? undefined : whoHas(name, taken, tag.id);
    if (twin) add('tags', row, `another tag is called "${twin.name}"`);
  }
}

/**
 * What a metric row says beyond its definition (ADR 0018): it names the category it was archived with only while
 * archived, and that is its own category; the one it was deleted with only while deleted (that it follows a template's
 * words only when it came from one is its definition's rule, metrics/validate.ts); and its live pauses never overlap, each ending on or after its first day.
 */
function checkMetricRows(rows: ReadonlyMap<TableName, readonly Row[]>, add: Add) {
  const categories = new Map(rows.get('categories')!.map((c) => [String(c.id), c]));
  for (const m of rows.get('metrics')!) {
    if (m.archived_with !== null) {
      if (m.state !== 'archived') add('metrics', m, 'archived_with is set on a metric that is not archived');
      else if (m.archived_with !== m.category_id) add('metrics', m, 'archived_with is not its own category');
    }
    if (m.deleted_with !== null) {
      if (!m.deleted_at) add('metrics', m, 'deleted_with is set on a metric that is not deleted');
      else if (m.deleted_with !== m.category_id) add('metrics', m, 'deleted_with is not its own category');
    }
    // A category takes its metrics when it is archived or deleted (step 5.9b), and brings them back with it.
    const category = m.category_id === null ? undefined : categories.get(String(m.category_id));
    if (!m.deleted_at && category?.deleted_at) add('metrics', m, 'it is live in a deleted category');
    if (!m.deleted_at && m.state !== 'archived' && category?.archived_at)
      add('metrics', m, 'it is in use in an archived category');
  }
  for (const p of rows.get('metric_pauses')!)
    if (p.to_day !== null && String(p.to_day) < String(p.from_day)) add('metric_pauses', p, 'it ends before it starts');
  for (const [, pauses] of byMetric<MetricPauseRow>(rows.get('metric_pauses')!.filter((p) => !p.deleted_at))) {
    const sorted = [...pauses].sort((a, b) => (a.from_day < b.from_day ? -1 : a.from_day > b.from_day ? 1 : 0));
    sorted.slice(1).forEach((p, i) => {
      const before = sorted[i]!;
      if (before.to_day === null || before.to_day >= p.from_day)
        add('metric_pauses', p as unknown as Row, 'it overlaps another pause of the same metric');
    });
  }
}

/** Rows of one table grouped by what one of their columns names. */
function grouped<T>(rows: readonly Row[], column: string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const list = out.get(String(r[column]));
    if (list) list.push(r as T);
    else out.set(String(r[column]), [r as T]);
  }
  return out;
}
/** Rows of one table grouped by their metric. */
const byMetric = <T>(rows: readonly Row[]) => grouped<T>(rows, 'metric_id');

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
  const chains = byMetric<MetricChainRow>(rows.get('metric_chains')!);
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
        chains: chains.get(id) ?? [],
      }),
    );
  }
  const limit = limitIssue(metrics);
  if (limit) issues.push(limit);
  for (const i of issues) problems.push({ table: i.table, id: i.id, problem: `${i.field}: ${i.reason}` });
}

/**
 * Each live year goal with its entries and items, by its one validator (goals/validate.ts). Only the event of a goal
 * reached remembers the day the app gave it.
 */
function checkYearGoals(rows: ReadonlyMap<TableName, readonly Row[]>, problems: Problem[], add: Add) {
  const entries = grouped<GoalEntryRow>(rows.get('goal_entries')!, 'goal_id');
  const items = grouped<GoalItemRow>(rows.get('goal_items')!, 'goal_id');
  for (const goal of rows.get('year_goals')! as unknown as YearGoalRow[]) {
    if (goal.deleted_at) continue;
    const def = { goal, entries: entries.get(goal.id) ?? [], items: items.get(goal.id) ?? [] };
    for (const i of validateYearGoal(def))
      problems.push({ table: i.table, id: i.id, problem: `${i.field}: ${i.reason}` });
    if (goal.on_timeline !== 0 && goal.on_timeline !== 1)
      problems.push({ table: 'year_goals', id: goal.id, problem: 'on_timeline is 1 or 0' });
  }
  for (const e of rows.get('events')!)
    if (e.goal_day !== null && e.kind !== 'goal_reached')
      add('events', e, "goal_day is set on an event that isn't a goal's");
}
