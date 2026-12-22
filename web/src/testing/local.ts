// A LocalRepository for a test, on SQLite WASM in memory, with a config written into it as the data model's rows: the
// test config by default, so the contract tests run on the same metrics as the fake. Its metrics get new ids, so a
// test finds a metric by its label (keysOf).
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { openDatabase } from '../model/database';
import { makeRows, type RowMaker } from '../model/rows';
import { insert } from '../model/schema';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import type { MetricGoalRow } from '../model/types';
import type { Config, Metric } from '../types';
import { TEST_CONFIG } from './config';
import { NOW } from './model';

/**
 * Today's goal shape as a schema version 2 goal row (ADR 0015), the inverse of the page's adapter
 * (repository/local-config.ts): a yes/no's or a threshold's weekly floor counts days, a sum's is a total, anything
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

/** The rows that describe `config`'s categories, tags, metrics and settings. Every metric is measured from startDate. */
export function configStatements(config: Config, rows: RowMaker): Statement[] {
  const from = config.startDate ?? '2020-01-01';
  const out: Statement[] = [];
  const categoryIds = new Map<string, string>();
  (config.categories ?? []).forEach((c, position) => {
    const row = rows.category({ name: c.label, position });
    categoryIds.set(c.key, row.id);
    out.push(insert('categories', row));
  });
  (config.eventTags ?? []).forEach((t, position) => {
    out.push(insert('tags', rows.tag({ name: t.label, position })));
  });
  config.metrics.forEach((m, position) => {
    const metric = rows.metric({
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
    out.push(insert('metrics', metric), insert('metric_versions', version));
    (m.levels ?? []).forEach((name, i) => {
      out.push(insert('metric_levels', rows.level(metric.id, i, name, { hint: m.levelHints?.[i] ?? null })));
    });
    const goal = goalRow(m);
    if (goal) out.push(insert('metric_goals', rows.goal(metric.id, from, goal)));
  });
  const settings: [string, unknown][] = [
    ['startDate', config.startDate],
    ['requiredFrom', config.requiredFrom],
    ['dayStartsAtHour', config.dayStartsAtHour],
    ['eventMarkersOn', config.eventMarkersOn?.map((key) => categoryIds.get(key) ?? key)],
  ];
  for (const [key, value] of settings)
    if (value !== undefined) out.push(insert('user_settings', rows.userSetting(key, value)));
  return out;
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

/** Each metric's key in `config` (as the test config names it) → its key in the repository's config, by label. */
export function keysOf(config: Config, stored: Config): Record<string, string> {
  return Object.fromEntries(
    config.metrics.map((m) => {
      const found = stored.metrics.find((s) => s.label === m.label);
      if (!found) throw new Error(`the repository has no metric labelled "${m.label}"`);
      return [m.key, found.key];
    }),
  );
}
