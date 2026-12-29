// The test definitions (testing/definitions.ts) as the data model's rows, and a LocalRepository for a test on SQLite
// WASM in memory with them written in: the contract tests run the fake (testing/fixtures.ts) on the same rows. A
// metric's id, its first version's, its levels' and a category's are derived from their keys (metricId, versionId,
// levelId, categoryId), so a test names them the same way in both, and the store a test seeds names them as the
// repository it hands over does.
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { openDatabase } from '../model/database';
import { derivedId } from '../model/ids';
import { makeRows, type RowMaker } from '../model/rows';
import { insert, OTHER_KEY, update } from '../model/schema';
import { BUILT_IN_TAGS, builtInNames } from '../model/tags';
import type { TableName } from '../model/types';
import { LocalRepository } from '../repository/local';
import type { DefinitionRows } from '../repository/memory';
import { SETTING_OPTIONS } from '../settings/options';
import { TEST_DEFS, TEST_START, type TestDefs } from './definitions';
import { NOW } from './model';

/** The id a test metric gets in the data model: derived from its key, the same in every test. */
export const metricId = (key: string) => derivedId('test_metric', key);
/** The id of a test metric's first version. */
export const versionId = (key: string) => derivedId('test_version', key);
/** The id of a test metric's level, by its name. */
export const levelId = (key: string, name: string) => derivedId('test_level', key, name);
/** The id of a test category, by its key. */
export const categoryId = (key: string) => derivedId('test_category', key);

/** The id of a test tag of the user's own, by its key. */
export const tagId = (key: string) => derivedId('test_tag', key);

/**
 * The rows that describe `defs`' categories ("Other" last, as every database has it), tags, metrics and settings.
 * Every metric is measured from its start.
 */
export function definitionRows(defs: TestDefs, rows: RowMaker): DefinitionRows {
  const from = defs.start ?? TEST_START;
  const out = {
    categories: [] as unknown[],
    tags: [] as unknown[],
    metrics: [] as unknown[],
    versions: [] as unknown[],
    goals: [] as unknown[],
    levels: [] as unknown[],
    pauses: [] as unknown[],
    chains: [] as unknown[],
    settings: [] as unknown[],
    lists: [] as unknown[],
    listMetrics: [] as unknown[],
  };
  const categoryIds = new Map<string, string>();
  (defs.categories ?? []).forEach(([key, name], position) => {
    const row = rows.category({ id: categoryId(key), name, position });
    categoryIds.set(key, row.id);
    out.categories.push(row);
  });
  out.categories.push(rows.otherCategory({ position: defs.categories?.length ?? 0 }));
  (defs.tags ?? []).forEach((tag, i) =>
    out.tags.push(
      typeof tag === 'string'
        ? rows.tag({ key: tag, name: builtInNames(tag)[0], position: BUILT_IN_TAGS.indexOf(tag) })
        : rows.tag({ id: tagId(tag[0]), name: tag[1], position: BUILT_IN_TAGS.length + i }),
    ),
  );
  defs.metrics.forEach((m, position) => {
    const metric = rows.metric({
      id: metricId(m.key),
      category_id: categoryIds.get(m.category ?? '') ?? null,
      position,
      ...m.metric,
    });
    out.metrics.push(metric);
    out.versions.push(rows.version(metric.id, from, { id: versionId(m.key), ...m.version }));
    (m.levels ?? []).forEach(([name, hint], i) => {
      out.levels.push(rows.level(metric.id, i, name, { id: levelId(m.key, name), hint }));
    });
    if (m.goal) out.goals.push(rows.goal(metric.id, from, m.goal));
  });
  // The start date and "required from" settings are gone (ADR 0015): only these remain.
  const settings: [string, unknown][] = [
    ['dayStartsAtHour', defs.dayStartsAtHour],
    ['eventMarkersOn', defs.eventMarkersOn?.map((key) => categoryIds.get(key) ?? key)],
  ];
  for (const [key, value] of settings) {
    if (value !== undefined) out.settings.push(rows.userSetting(key, value));
  }
  return out as unknown as DefinitionRows;
}

/** Those rows as the statements that write them, into a database that already has its "Other" (moved last). */
export function definitionStatements(defs: TestDefs, rows: RowMaker): Statement[] {
  const r = definitionRows(defs, rows);
  const other = r.categories.find((c) => c.key === OTHER_KEY)!;
  const tables: [TableName, readonly object[]][] = [
    ['categories', r.categories.filter((c) => c !== other)],
    ['tags', r.tags],
    ['metrics', r.metrics],
    ['metric_versions', r.versions],
    ['metric_levels', r.levels],
    ['metric_goals', r.goals],
    ['metric_pauses', r.pauses],
    ['user_settings', r.settings],
    ['lists', r.lists],
    ['list_metrics', r.listMetrics],
  ];
  return [
    update('categories', other.id, { position: other.position }),
    ...tables.flatMap(([table, list]) => list.map((row) => insert(table, row as never))),
  ];
}

export interface LocalTest {
  repo: LocalRepository;
  db: SqlDriver;
}

/** A LocalRepository on a new database in memory that holds `defs`, and nothing logged. */
export async function localRepository(defs: TestDefs = TEST_DEFS, db?: SqlDriver): Promise<LocalTest> {
  const driver = db ?? (await memoryDriver());
  const info = await openDatabase(driver, 'user');
  await driver.batch(definitionStatements(defs, makeRows(info.profile_id, NOW)));
  return { repo: await LocalRepository.open(driver, { settingOptions: SETTING_OPTIONS }), db: driver };
}
