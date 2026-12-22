// checkModel: what SQL constraints would catch, checked in code instead, because PowerSync's client rules (ADR 0012)
// leave the schema without foreign keys, CHECKs or unique indexes. It reads the whole database and lists every
// problem; an empty list means the data keeps the model's rules. The Repository's tests run it after every write, and
// the import runs checkRows on a file's rows before it writes any (backup/import.ts).
import type { Row, SqlDriver } from '../db/driver';
import { isUuid } from './ids';
import { ALLOWED, DERIVED, LINKS, TABLES, TABLE_NAMES } from './schema';
import type { MetricGoalRow, MetricLevelRow, MetricVersionRow, Rows, TableName } from './types';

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

  checkLevelsAndValues(rows, byId, add);
  checkGoals(rows, add);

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
 * Levels and values (ADR 0015): a metric's live levels have different scores, since a level goal and the "none"
 * level are read by score; a live value holds a level and no number when its version is a levels one, and a number
 * and no level otherwise.
 */
function checkLevelsAndValues(
  rows: ReadonlyMap<TableName, readonly Row[]>,
  byId: Map<TableName, Map<string, Row>>,
  add: Add,
) {
  const levels = rows.get('metric_levels')!.filter((r) => !r.deleted_at);
  for (const list of byMetric<MetricLevelRow>(levels).values()) {
    const seen = new Set<number>();
    for (const level of list) {
      if (seen.has(level.score))
        add('metric_levels', level as unknown as Row, 'another live level of its metric has the same score');
      seen.add(level.score);
    }
  }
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

/** "a total", "an average". */
const anA = (word: string) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;

const isWhole = (n: unknown) => typeof n === 'number' && Number.isInteger(n);

/** The most days a period has, for "X days a week or month" (a shorter month then needs all its days). */
const PERIOD_DAYS: Record<string, number> = { week: 7, month: 31 };

/** What is wrong with one goal row's own columns, as the seven kinds of ADR 0015 fill them; empty when nothing. */
export function goalShapeProblems(g: MetricGoalRow): string[] {
  const out: string[] = [];
  const set = (c: keyof MetricGoalRow) => g[c] !== null;
  if (![0, 1].includes(g.strict)) out.push('strict is not 0 or 1');
  if (g.weekdays !== null && (!isWhole(g.weekdays) || g.weekdays < 1 || g.weekdays > 127)) {
    out.push('weekdays is not a set of days: it must be 1 to 127 (Monday 1 … Sunday 64)');
  }
  if (g.every_days !== null && (!isWhole(g.every_days) || g.every_days < 2 || g.every_days > 365)) {
    out.push('every_days must be a whole number of days from 2 to 365');
  }
  if ([set('weekdays'), set('days_count'), set('every_days')].filter(Boolean).length > 1) {
    out.push('a goal has one rule for which days: weekdays, days_count or every_days');
  }
  if (set('days_count') !== set('days_limit')) out.push('days_count and days_limit go together');
  if (g.direction === 'none') {
    // None at all: every day, no target of any kind.
    for (const c of ['target', 'target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) out.push(`a "none at all" goal has no ${c}`);
    }
    if (g.measure !== 'day' || g.period !== 'day') out.push('a "none at all" goal is measured each day');
    return out;
  }
  if (g.strict) out.push('only a "none at all" goal can be strict');
  if (g.target === null) {
    // A row with no target ends the goal from its day: nothing else in it means anything.
    for (const c of ['target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) out.push(`a row that ends a goal has no ${c}`);
    }
    return out;
  }
  if (g.direction === 'between') {
    if (g.target_high === null || g.target_high <= g.target) out.push('"between" needs a target_high above its target');
    if (set('ideal')) out.push('a "between" goal has no ideal');
  } else if (set('target_high')) out.push('only a "between" goal has a target_high');
  if (g.measure === 'day') {
    if (set('days_count')) {
      if (!(g.period in PERIOD_DAYS)) out.push('a number of days is counted per week or month');
      else if (!isWhole(g.days_count) || g.days_count! < 1 || g.days_count! > PERIOD_DAYS[g.period]!) {
        out.push(`days_count must be 1 to ${PERIOD_DAYS[g.period]} days a ${g.period}`);
      }
      if (g.ideal !== null && (g.days_limit === 'at_least' ? g.ideal <= g.days_count! : g.ideal >= g.days_count!)) {
        out.push('the ideal number of days is beyond the goal');
      }
    } else if (g.period !== 'day') out.push('a daily goal without a number of days is measured each day');
  } else {
    if (g.period === 'day') out.push(`${anA(g.measure)} is measured over a week, a month or a year`);
    if (set('weekdays') || set('days_count') || set('every_days'))
      out.push(`${anA(g.measure)} has no rule for which days`);
  }
  if (
    g.ideal !== null &&
    !set('days_count') &&
    (g.direction === 'at_least' ? g.ideal <= g.target : g.ideal >= g.target)
  ) {
    out.push("the ideal is beyond the target, in the goal's direction");
  }
  return out;
}

/**
 * What is wrong with a goal on a version of its metric (ADR 0015's goals table: which kinds each answer allows, and
 * a target inside a rating's range or an amount's limits). A goal belongs to the measurement it was made for.
 */
export function goalFitProblems(g: MetricGoalRow, v: MetricVersionRow, levels: readonly MetricLevelRow[]): string[] {
  if (g.direction !== 'none' && g.target === null) return [];
  const out: string[] = [];
  const kind = g.direction === 'none' ? 'none' : g.measure;
  if (v.type === 'bool') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between' || g.direction === 'at_most') {
      out.push('a yes/no goal counts days with a yes, or is "none at all"');
    } else if (kind === 'day' && g.target !== 1) out.push('a yes/no goal has target 1 (a yes)');
  } else if (v.type === 'scale') {
    if (kind === 'total' || kind === 'none')
      out.push(`a rating can't have a "${kind === 'none' ? 'none at all' : 'total'}" goal`);
  } else if (v.type === 'level') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between') {
      out.push('a levels goal is "at most" a level, a number of days, or "none at all"');
    } else if (kind === 'day') {
      if (g.direction === 'at_least' && g.days_count === null) out.push('a levels goal "at least" a level counts days');
      const live = levels.filter((l) => !l.deleted_at);
      if (!live.some((l) => l.score === g.target))
        out.push("its target is not the score of one of the metric's levels");
    }
  }
  if ((v.type === 'scale' || v.type === 'number') && kind !== 'none' && kind !== 'total') {
    for (const n of [g.target, g.target_high]) {
      if (n === null) continue;
      if ((v.min !== null && n < v.min) || (v.max !== null && n > v.max)) {
        out.push(`its target ${n} is outside ${v.min ?? '…'} to ${v.max ?? '…'}`);
      }
    }
  }
  return out;
}

/**
 * Goals: each row's own columns fit its kind, and a live goal fits every version in force while it is: the one on
 * its first day, and any that starts before the next goal row.
 */
function checkGoals(rows: ReadonlyMap<TableName, readonly Row[]>, add: Add) {
  const versions = byMetric<MetricVersionRow>(rows.get('metric_versions')!.filter((r) => !r.deleted_at));
  const levels = byMetric<MetricLevelRow>(rows.get('metric_levels')!);
  const goals = byMetric<MetricGoalRow>(rows.get('metric_goals')!.filter((r) => !r.deleted_at));
  for (const [metricId, list] of goals) {
    const ordered = [...list].sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
    const own = [...(versions.get(metricId) ?? [])].sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
    ordered.forEach((goal, i) => {
      for (const problem of goalShapeProblems(goal)) add('metric_goals', goal as unknown as Row, problem);
      const until = ordered[i + 1]?.valid_from;
      const first = own.filter((v) => v.valid_from <= goal.valid_from).at(-1) ?? own[0];
      const later = own.filter((v) => v.valid_from > goal.valid_from && (!until || v.valid_from < until));
      for (const version of [first, ...later]) {
        if (!version) continue;
        for (const problem of goalFitProblems(goal, version, levels.get(metricId) ?? [])) {
          add('metric_goals', goal as unknown as Row, `${problem} (version from ${version.valid_from})`);
        }
      }
    });
  }
}
