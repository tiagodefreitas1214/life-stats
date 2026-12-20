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
import type { Config } from '../types';
import { TEST_CONFIG } from './config';
import { NOW } from './model';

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
      required: m.required ? 1 : 0,
      required_from: m.requiredFrom ?? null,
      tracked_from: m.since ?? null,
      in_records: m.records === false ? 0 : 1,
    });
    const empty = m.emptyValue;
    const version = rows.version(metric.id, from, {
      type: m.type,
      stat: m.stat,
      unit: m.unit ?? null,
      min: m.min ?? null,
      max: m.max ?? null,
      step: m.step ?? null,
      decimals: m.integer ? 0 : null,
      threshold: m.threshold ?? null,
      empty_value: empty === undefined || empty === null ? null : typeof empty === 'boolean' ? Number(empty) : empty,
      yes_label: m.yesLabel ?? null,
      no_label: m.noLabel ?? null,
      time_format: m.timeFormat ?? null,
      counts_as_done: m.countsAsDone === false ? 0 : 1,
      plain_count: m.plainCount ? 1 : 0,
    });
    out.push(insert('metrics', metric), insert('metric_versions', version));
    (m.levels ?? []).forEach((name, i) => {
      out.push(insert('metric_levels', rows.level(metric.id, i, name, { hint: m.levelHints?.[i] ?? null })));
    });
    const goal = m.goal;
    if (goal && (goal.floor != null || goal.target != null)) {
      const row = rows.goal(metric.id, from, {
        floor: goal.floor ?? null,
        target: goal.target ?? null,
        period: goal.per === 'week' ? 'week' : 'day',
        direction: goal.lowerIsBetter ? 'at_most' : 'at_least',
      });
      out.push(insert('metric_goals', row));
    }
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
