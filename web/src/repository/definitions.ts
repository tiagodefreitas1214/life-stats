// LocalRepository's reading of what describes the metrics (ADR 0013, 0015): the categories, tags and lists, and each
// metric with every version, goal, level, pause and chain it ever had. Deleted versions and goals are loaded too: a version replaced
// on its own day is soft-deleted, and the values logged under it still point to it.
import type { SqlDriver } from '../db/driver';
import type { MetricDef } from '../metrics/defs';
import { inOrder } from '../model/positions';
import type {
  CategoryRow,
  EraseRequestRow,
  Instant,
  ListMetricRow,
  ListRow,
  MetricChainRow,
  MetricGoalRow,
  MetricLevelRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
  TagRow,
  UserSettingRow,
} from '../model/types';
import { dueAt, isWaiting } from './erase';
import { listDefsOf } from './lists';
import type { Definitions } from './types';

const byMetric = <T extends { metric_id: string }>(rows: readonly T[]) => {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(r.metric_id, [...(out.get(r.metric_id) ?? []), r]);
  return out;
};

/**
 * Definitions from rows already read: the live categories, tags and metrics (archived ones too), in their order; and
 * the deleted metrics and categories apart, newest first, each with when its erase is due, a category with the
 * metrics deleted with it.
 */
export function definitionsOf(rows: {
  categories: readonly CategoryRow[];
  tags: readonly TagRow[];
  metrics: readonly MetricRow[];
  versions: readonly MetricVersionRow[];
  goals: readonly MetricGoalRow[];
  levels: readonly MetricLevelRow[];
  pauses: readonly MetricPauseRow[];
  chains: readonly MetricChainRow[];
  settings: readonly UserSettingRow[];
  lists: readonly ListRow[];
  listMetrics: readonly ListMetricRow[];
  eraseRequests?: readonly EraseRequestRow[];
}): Definitions {
  const live = <T extends { deleted_at: string | null }>(list: readonly T[]) =>
    list.filter((r) => r.deleted_at === null);
  const versions = byMetric(rows.versions);
  const goals = byMetric(rows.goals);
  const levels = byMetric(rows.levels);
  const pauses = byMetric(rows.pauses);
  const chains = byMetric(rows.chains);
  const defOf = (metric: MetricRow): MetricDef => ({
    metric,
    versions: versions.get(metric.id) ?? [],
    goals: goals.get(metric.id) ?? [],
    levels: inOrder(levels.get(metric.id) ?? []),
    pauses: pauses.get(metric.id) ?? [],
    chains: chains.get(metric.id) ?? [],
  });
  const waiting = new Map<string, Instant>();
  for (const r of [...(rows.eraseRequests ?? [])]
    .filter(isWaiting)
    .sort((a, b) => (a.requested_at < b.requested_at ? 1 : -1)))
    if (r.target_id) waiting.set(r.target_id, dueAt(r.requested_at)); // the earliest wins
  const newest = <T extends { id: string; deleted_at: string | null }>(list: readonly T[]) =>
    list
      .filter((r) => r.deleted_at !== null)
      .sort((a, b) => (a.deleted_at! > b.deleted_at! ? -1 : a.deleted_at! < b.deleted_at! ? 1 : a.id < b.id ? -1 : 1));
  const deleted = newest(rows.metrics).map((m) => ({
    def: defOf(m),
    deletedAt: m.deleted_at!,
    eraseDueAt: waiting.get(m.id) ?? null,
  }));
  const deletedCategories = newest(rows.categories).map((c) => ({
    category: c,
    deletedAt: c.deleted_at!,
    eraseDueAt: waiting.get(c.id) ?? null,
    metrics: inOrder(rows.metrics.filter((m) => m.deleted_at !== null && m.deleted_with === c.id)).map((m) => m.id),
  }));
  return {
    categories: inOrder(live(rows.categories)),
    tags: inOrder(live(rows.tags)),
    metrics: inOrder(live(rows.metrics)).map(defOf),
    deleted,
    deletedCategories,
    lists: listDefsOf({ lists: rows.lists, places: rows.listMetrics, metrics: rows.metrics }),
    settings: Object.fromEntries(live(rows.settings).map((s) => [s.key, JSON.parse(s.value) as unknown])),
  };
}

/** Everything that describes the metrics, in a handful of small queries. */
export async function readDefinitions(db: SqlDriver): Promise<Definitions> {
  const all = async <T>(table: string) => (await db.query(`SELECT * FROM ${table}`)) as unknown as T[];
  const [
    categories,
    tags,
    metrics,
    versions,
    goals,
    levels,
    pauses,
    chains,
    settings,
    lists,
    listMetrics,
    eraseRequests,
  ] = await Promise.all([
    all<CategoryRow>('categories'),
    all<TagRow>('tags'),
    all<MetricRow>('metrics'),
    all<MetricVersionRow>('metric_versions'),
    all<MetricGoalRow>('metric_goals'),
    all<MetricLevelRow>('metric_levels'),
    all<MetricPauseRow>('metric_pauses'),
    all<MetricChainRow>('metric_chains'),
    all<UserSettingRow>('user_settings'),
    all<ListRow>('lists'),
    all<ListMetricRow>('list_metrics'),
    all<EraseRequestRow>('erase_requests'),
  ]);
  return definitionsOf({
    categories,
    tags,
    metrics,
    versions,
    goals,
    levels,
    pauses,
    chains,
    settings,
    lists,
    listMetrics,
    eraseRequests,
  });
}

/** One live metric with every row it ever had, archived or not; null when there is none. */
export async function readMetric(db: SqlDriver, id: string, deleted = false): Promise<MetricDef | null> {
  const live = deleted ? '' : ' AND deleted_at IS NULL';
  const [metric] = (await db.query('SELECT * FROM metrics WHERE id = ?' + live, [id])) as unknown as MetricRow[] | [];
  if (!metric) return null;
  const of = async <T>(table: string) =>
    (await db.query(`SELECT * FROM ${table} WHERE metric_id = ?`, [id])) as unknown as T[];
  const [versions, goals, levels, pauses, chains] = await Promise.all([
    of<MetricVersionRow>('metric_versions'),
    of<MetricGoalRow>('metric_goals'),
    of<MetricLevelRow>('metric_levels'),
    of<MetricPauseRow>('metric_pauses'),
    of<MetricChainRow>('metric_chains'),
  ]);
  return { metric, versions, goals, levels: inOrder(levels), pauses, chains };
}

/** A metric the page can save: live and not archived. A page loaded before it was removed is told to reload. */
export function metricToSave(defs: Definitions, id: string): MetricDef {
  const def = defs.metrics.find((m) => m.metric.id === id && m.metric.state !== 'archived');
  if (!def) {
    throw new Error(
      'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved',
    );
  }
  return def;
}
