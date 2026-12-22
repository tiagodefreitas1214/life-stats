// The test config (testing/config.ts) as the data model's rows, and a LocalRepository for a test on SQLite WASM in
// memory with them written in: the contract tests run the fake (testing/fixtures.ts) on the same rows. A metric's
// id, its first version's and its levels' are derived from its key in the config (metricId, versionId, levelId), so a
// test names them the same way in both, and can write a logged day without reading the definitions first.
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { openDatabase } from '../model/database';
import { derivedId } from '../model/ids';
import { makeRows, type RowMaker } from '../model/rows';
import { insert } from '../model/schema';
import { LocalRepository } from '../repository/local';
import type { DefinitionRows } from '../repository/memory';
import { SETTING_OPTIONS } from '../settings/options';
import type { MetricGoalRow, TableName } from '../model/types';
import type { Config, Metric } from '../types';
import { TEST_CONFIG } from './config';
import { NOW } from './model';

/**
 * Today's goal shape as a schema version 2 goal row (ADR 0015), the inverse of the page's adapter
 * (bridge.ts): a yes/no's or a threshold's weekly floor counts days, a sum's is a total, anything
 * else is measured on the average.
 */
function goalRow(m: Metric): Partial<MetricGoalRow> | null {
  const goal = m.goal;
  if (!goal || (goal.floor == null && goal.target == null)) return null;
  const target = (goal.floor ?? goal.target)!;
  const ideal = goal.floor != null && goal.target != null ? goal.target : null;
  const direction = goal.lowerIsBetter ? 'at_most' : 'at_least';
  const countsDays = m.type === 'bool' || m.type === 'level' || m.stat === 'countAtLeast';
  if (countsDays && goal.per === 'week') {
    const condition = m.stat === 'countAtLeast' ? (m.threshold ?? 0) : 1;
    return {
      measure: 'day',
      direction: 'at_least',
      target: condition,
      days_count: target,
      days_limit: 'at_least',
      ideal,
      period: 'week',
    };
  }
  if (m.stat === 'sum')
    return { measure: 'total', direction, target, ideal, period: goal.per === 'week' ? 'week' : 'day' };
  return { measure: 'average', direction, target, ideal, period: 'week' };
}

/** The id a test config's metric gets in the data model: derived from its key, the same in every test. */
export const metricId = (key: string) => derivedId('test_metric', key);
/** The id of a test config metric's version (it has one, from the config's startDate). */
export const versionId = (key: string) => derivedId('test_version', key);
/** The id of a test config metric's level, by its name. */
export const levelId = (key: string, name: string) => derivedId('test_level', key, name);

/** The rows that describe `config`'s categories, tags, metrics and settings. Every metric is measured from startDate. */
export function configRows(config: Config, rows: RowMaker): DefinitionRows {
  const from = config.startDate ?? '2020-01-01';
  const out: DefinitionRows = {
    categories: [],
    tags: [],
    metrics: [],
    versions: [],
    goals: [],
    levels: [],
    pauses: [],
    settings: [],
  };
  const categoryIds = new Map<string, string>();
  (config.categories ?? []).forEach((c, position) => {
    const row = rows.category({ name: c.label, position });
    categoryIds.set(c.key, row.id);
    (out.categories as unknown[]).push(row);
  });
  (config.eventTags ?? []).forEach((t, position) => {
    (out.tags as unknown[]).push(rows.tag({ name: t.label, position }));
  });
  config.metrics.forEach((m, position) => {
    const metric = rows.metric({
      id: metricId(m.key),
      name: m.label,
      short_name: m.short ?? null,
      hint: m.hint ?? null,
      category_id: categoryIds.get(m.category ?? '') ?? null,
      position,
      // Today's two flags are one in version 2: lower is better.
      better: m.plainCount || m.countsAsDone === false ? 'lower' : 'neither',
      summary: m.type !== 'number' ? null : m.stat === 'sum' ? 'total' : 'average',
      in_records: m.records === false ? 0 : 1,
    });
    const empty = m.emptyValue;
    const version = rows.version(metric.id, from, {
      id: versionId(m.key),
      type: m.type,
      unit: m.unit ?? null,
      min: m.min ?? null,
      max: m.max ?? null,
      step: m.step ?? null,
      decimals: m.integer ? 0 : null,
      required: m.required ? 1 : 0,
      when_blank: empty === undefined || empty === null ? 'blank' : 'default',
      // A level's default is its lowest level, read through the level rows; a yes/no's No is 0.
      empty_value:
        empty === undefined || empty === null || m.type === 'level'
          ? null
          : typeof empty === 'boolean'
            ? Number(empty)
            : empty,
      yes_label: m.yesLabel ?? null,
      no_label: m.noLabel ?? null,
      time_format: m.timeFormat ?? null,
    });
    (out.metrics as unknown[]).push(metric);
    (out.versions as unknown[]).push(version);
    (m.levels ?? []).forEach((name, i) => {
      (out.levels as unknown[]).push(
        rows.level(metric.id, i, name, { id: levelId(m.key, name), hint: m.levelHints?.[i] ?? null }),
      );
    });
    const goal = goalRow(m);
    if (goal) (out.goals as unknown[]).push(rows.goal(metric.id, from, goal));
  });
  // The start date and "required from" settings are gone (ADR 0015): only these remain.
  const settings: [string, unknown][] = [
    ['dayStartsAtHour', config.dayStartsAtHour],
    ['eventMarkersOn', config.eventMarkersOn?.map((key) => categoryIds.get(key) ?? key)],
  ];
  for (const [key, value] of settings) {
    if (value !== undefined) (out.settings as unknown[]).push(rows.userSetting(key, value));
  }
  return out;
}

/** Those rows as the statements that write them. */
export function configStatements(config: Config, rows: RowMaker): Statement[] {
  const r = configRows(config, rows);
  const tables: [TableName, readonly object[]][] = [
    ['categories', r.categories],
    ['tags', r.tags],
    ['metrics', r.metrics],
    ['metric_versions', r.versions],
    ['metric_levels', r.levels],
    ['metric_goals', r.goals],
    ['metric_pauses', r.pauses],
    ['user_settings', r.settings],
  ];
  return tables.flatMap(([table, list]) => list.map((row) => insert(table, row as never)));
}

export interface LocalTest {
  repo: LocalRepository;
  db: SqlDriver;
}

/** A LocalRepository on a new database in memory that holds `config`, and nothing logged. */
export async function localRepository(config: Config = TEST_CONFIG, db?: SqlDriver): Promise<LocalTest> {
  const driver = db ?? (await memoryDriver());
  const info = await openDatabase(driver, 'user');
  await driver.batch(configStatements(config, makeRows(info.profile_id, NOW)));
  return { repo: await LocalRepository.open(driver, { settingOptions: SETTING_OPTIONS }), db: driver };
}
