// What the page's tests share: the default settings, a new fake repository, and the store filled in one call.
// No vitest import here: see repository/contract.test.ts.
import type { Entry } from '../bridge';
import {
  setConfig,
  setDefinitions,
  setEntries,
  setEvents,
  setLog,
  setRepository,
  setSkipped,
  setWeekStart,
} from '../data';
import { makeRows } from '../model/rows';
import { definitionsOf } from '../repository/definitions';
import { MemoryRepository, type DefinitionRows } from '../repository/memory';
import type { LoggedDay, Repository, Skip, TimelineEvent } from '../repository/types';
import { SETTING_OPTIONS } from '../settings/options';
import type { Day } from '../model/types';
import type { Config } from '../types';
import { TEST_CONFIG } from './config';
import { configRows, levelId, metricId, versionId } from './local';
import type { TestMetric } from './metric';
import { NOW } from './model';

/** The rows that describe the metrics, open to change: what a test's `define` edits in place. */
export type EditableRows = { -readonly [K in keyof DefinitionRows]: DefinitionRows[K][number][] };

/** The profile the fake's rows are stamped with. */
export const TEST_PROFILE = '00000000-0000-4000-8000-0000000000aa';

/** The default of every setting. */
export const DEFAULT_SETTINGS: Record<string, string> = Object.fromEntries(
  Object.entries(SETTING_OPTIONS).map(([key, values]) => [key, values[0] ?? '']),
);

/**
 * `config` as the data model's rows (each metric's ids derived from its key: testing/local.ts), then changed by
 * `define`: what the old config can't say, such as a +1 metric or a second version.
 */
export function testRows(config: Config = TEST_CONFIG, define?: (rows: EditableRows) => void): DefinitionRows {
  const rows = configRows(config, makeRows(TEST_PROFILE, NOW));
  define?.(rows as EditableRows);
  return rows;
}

/** The version row of a test config's metric, in rows a `define` is given. */
export const versionOf = (rows: EditableRows, key: string) => rows.versions.find((v) => v.id === versionId(key))!;

/** A new fake repository on `config`, every setting at its default, with `events` already saved. */
export const memoryRepository = (
  config: Config = TEST_CONFIG,
  events: TimelineEvent[] = [],
  define?: (rows: EditableRows) => void,
) =>
  new MemoryRepository({
    definitions: testRows(config, define),
    settings: DEFAULT_SETTINGS,
    settingOptions: SETTING_OPTIONS,
    profileId: TEST_PROFILE,
    events,
  });

/**
 * A day as the repository gives it, for test config metrics named by key: a number (a yes/no's 1 or 0) as the typed
 * value, a level by its name; `taps`, a +1 metric's taps summed. All under each metric's first version.
 */
export function logged(
  day: Day,
  values: Record<string, number | string>,
  taps: Record<string, number> = {},
): LoggedDay {
  return {
    day,
    values: Object.fromEntries(
      Object.entries(values).map(([key, v]) => [
        metricId(key),
        typeof v === 'string'
          ? { value: null, level_id: levelId(key, v), version_id: versionId(key) }
          : { value: v, level_id: null, version_id: versionId(key) },
      ]),
    ),
    taps: Object.fromEntries(
      Object.entries(taps).map(([key, amount]) => [metricId(key), [{ amount, version_id: versionId(key) }]]),
    ),
  };
}

/** What seedStore puts in the store. Left out: TEST_CONFIG, nothing logged, and a new fake repository. */
export interface Seed {
  config?: Config;
  /** Changes to the config's rows, for the store and the fake repository alike. */
  define?: (rows: EditableRows) => void;
  /** What the Log and Missing data read: logged days by metric id (see logged()). */
  log?: LoggedDay[];
  /** TEMPORARY (5.2c → 5.2d): what the old views read, as their tests give it. */
  entries?: Entry[];
  events?: TimelineEvent[];
  skipped?: Skip[];
  repository?: Repository;
}

/**
 * Put metrics built by hand (testing/metric.ts) in the store, with their logged days (loggedOn) and skips, no
 * categories, and weeks that start on Monday: for the tests of what the views read from the store.
 */
export function seedMetrics(metrics: readonly TestMetric[], log: LoggedDay[] = [], skipped: Skip[] = []) {
  setRepository(memoryRepository());
  setDefinitions({ categories: [], tags: [], metrics: metrics.map((m) => m.def), settings: {} });
  setSkipped(skipped);
  setLog(log);
  setEvents([]);
  setWeekStart('monday');
}

/**
 * Put a whole log in the store: the definitions of `config`, the days, the events, the skipped values, the repository,
 * and weeks that start on Monday. Every part is set, so nothing an earlier test left in the store is still there.
 */
export function seedStore({
  config = TEST_CONFIG,
  define,
  log = [],
  entries = [],
  events = [],
  skipped = [],
  repository,
}: Seed = {}) {
  setRepository(repository ?? memoryRepository(config, events, define));
  setDefinitions(definitionsOf(testRows(config, define)));
  setSkipped(skipped);
  setLog(log);
  // TEMPORARY (5.2c → 5.2d): the old views' tests give their config and days in the old shape.
  setConfig(config);
  setEntries(entries);
  setEvents(events);
  setWeekStart('monday');
}
