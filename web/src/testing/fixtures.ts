// What the page's tests share: the default settings, a new fake repository, and the store filled in one call.
// No vitest import here: see repository/contract.test.ts.
import {
  DEFS,
  setDefinitions,
  setEvents,
  setLog,
  setLogList,
  setRepository,
  setSameDayLogs,
  setSkipped,
  setYearGoals,
  today,
} from '../data';
import type { YearGoalDef } from '../goals/defs';
import type { MetricDef } from '../metrics/defs';
import { makeRows } from '../model/rows';
import { tagKey } from '../model/tags';
import type { Day, EventRow, EventTagRow } from '../model/types';
import { definitionsOf } from '../repository/definitions';
import { MemoryRepository, type DefinitionRows } from '../repository/memory';
import type { LoggedDay, Repository, Skip, TimelineEvent } from '../repository/types';
import { yearGoalsOf } from '../repository/yearGoals';
import { SETTING_OPTIONS } from '../settings/options';
import { TEST_DEFS, type TestDefs } from './definitions';
import { definitionRows, levelId, metricId, versionId } from './local';
import type { TestMetric } from './metric';
import { NOW } from './model';
import { goalWorld } from './yearGoals';

/** The rows that describe the metrics, open to change: what a test's `define` edits in place. */
export type EditableRows = { -readonly [K in keyof DefinitionRows]: DefinitionRows[K][number][] };

/** The profile the fake's rows are stamped with. */
export const TEST_PROFILE = '00000000-0000-4000-8000-0000000000aa';

/** The default of every setting: the first value each offers, and the Log on all its metrics. */
export const DEFAULT_SETTINGS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([key, values]) => [key, values[0] ?? ''])),
  logList: 'all',
};

/**
 * `defs` as the data model's rows (each metric's ids derived from its key: testing/local.ts), then changed by
 * `define`: what one version per metric can't say, such as a second version or a pause.
 */
export function testRows(defs: TestDefs = TEST_DEFS, define?: (rows: EditableRows) => void): DefinitionRows {
  const rows = definitionRows(defs, makeRows(TEST_PROFILE, NOW));
  define?.(rows as EditableRows);
  return rows;
}

/** The version row of a test metric, in rows a `define` is given. */
export const versionOf = (rows: EditableRows, key: string) => rows.versions.find((v) => v.id === versionId(key))!;

/** Events as rows, each with its links to the tags that `rows` has a row for. */
function eventRows(events: readonly TimelineEvent[], { tags }: DefinitionRows) {
  const out = { events: [] as EventRow[], eventTags: [] as EventTagRow[] };
  const make = makeRows(TEST_PROFILE, NOW);
  for (const { id, day, title, text, tags: keys } of events) {
    out.events.push(make.event(day, { id, title, text }));
    for (const tag of tags.filter((t) => keys.includes(tagKey(t)))) out.eventTags.push(make.eventTag(id, tag.id));
  }
  return out;
}

/** A new fake repository on `defs`, every setting at its default, with `events` and `goals` already saved. */
export const memoryRepository = (
  defs: TestDefs = TEST_DEFS,
  events: TimelineEvent[] = [],
  define?: (rows: EditableRows) => void,
  goals: readonly YearGoalDef[] = [],
) => {
  const definitions = testRows(defs, define);
  return new MemoryRepository({
    definitions,
    settings: DEFAULT_SETTINGS,
    settingOptions: SETTING_OPTIONS,
    profileId: TEST_PROFILE,
    yearGoals: goals.map((g) => g.goal),
    goalEntries: goals.flatMap((g) => g.entries),
    goalItems: goals.flatMap((g) => g.items),
    ...eventRows(events, definitions),
  });
};

/**
 * A day as the repository gives it, for test metrics named by key: a number (a yes/no's 1 or 0) as the typed value,
 * a level by its name; `taps`, a +1 metric's taps summed. All under each metric's first version.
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

/** A test metric's definition in the store, by its key. */
export function defOf(key: string): MetricDef {
  const def = DEFS?.metrics.find((d) => d.metric.id === metricId(key));
  if (!def) throw new Error(`no metric "${key}" in the store`);
  return def;
}

/** What seedStore puts in the store. Left out: TEST_DEFS, nothing logged, and a new fake repository. */
export interface Seed {
  defs?: TestDefs;
  /** Changes to the definitions' rows, for the store and the fake repository alike. */
  define?: (rows: EditableRows) => void;
  /** Logged days by metric id (see logged()). */
  log?: LoggedDay[];
  events?: TimelineEvent[];
  /** Year goals as rows (testing/yearGoals.ts), for the store and the fake repository alike. */
  yearGoals?: readonly YearGoalDef[];
  skipped?: Skip[];
  /** The days on which something was logged that same day: the streak's. */
  sameDay?: Day[];
  repository?: Repository;
}

/**
 * Put metrics built by hand (testing/metric.ts) in the store, with their logged days (loggedOn) and skips, no
 * categories, and weeks that start on Monday: for the tests of what the views read from the store.
 */
export function seedMetrics(metrics: readonly TestMetric[], log: LoggedDay[] = [], skipped: Skip[] = []) {
  setRepository(memoryRepository());
  setDefinitions({
    categories: [],
    tags: [],
    metrics: metrics.map((m) => m.def),
    deleted: [],
    deletedCategories: [],
    lists: [],
    settings: {},
  });
  setSkipped(skipped);
  setLog(log);
  setSameDayLogs([]);
  setEvents([]);
  setYearGoals({ goals: [], deleted: [] });
  setLogList('all');
}

/** A test metric's levels renamed, in order, to names with no words ("😀"), each keeping its description. */
export function wordlessLevels(rows: EditableRows, key: string, names: readonly string[]): void {
  const own = rows.levels.filter((l) => l.metric_id === metricId(key)).sort((a, b) => a.position - b.position);
  own.forEach((l, i) => (l.name = names[i] ?? l.name));
}
/** Anger's levels as faces: None 😶 "Not at all", Low 🙂 "Brief", Moderate 😠 "A while", High 🤬 "Most of the day". */
export const ANGER_FACES = ['😶', '🙂', '😠', '🤬'] as const;

/**
 * Put a whole log in the store: the definitions, the days, the events, the year goals, the skipped values, the repository. Every
 * part is set, so nothing an earlier test left in the store is still there.
 */
export function seedStore({
  defs = TEST_DEFS,
  define,
  log = [],
  events = [],
  yearGoals = [],
  skipped = [],
  sameDay = [],
  repository,
}: Seed = {}) {
  const rows = testRows(defs, define);
  setRepository(repository ?? memoryRepository(defs, events, define, yearGoals));
  setDefinitions(definitionsOf(rows));
  setSkipped(skipped);
  setLog(log);
  setSameDayLogs(sameDay);
  setEvents(events);
  setYearGoals(yearGoalsOf({ ...goalWorld(yearGoals, today()), tags: rows.tags }));
  setLogList('all');
}
