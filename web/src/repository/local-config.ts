// LocalRepository's reading of what describes the metrics (ADR 0013's categories, tags, metrics and their versions,
// levels and goals, and the user's settings) and of the shape the page knows them in (types.ts's Config). A metric's
// key in that shape is its id; a category's or a tag's is its built-in key, or else its id (a category) or its
// name (a tag, as events carry tags by name).
import type { SqlDriver } from '../db/driver';
import { inOrder } from '../model/positions';
import { inForceOn } from '../model/read';
import type {
  CategoryRow,
  Day,
  MetricGoalRow,
  MetricLevelRow,
  MetricRow,
  MetricVersionRow,
  TagRow,
  UserSettingRow,
} from '../model/types';
import type { Config, Metric } from '../types';

/** Everything that describes the metrics, read at once: a handful of small queries. */
export interface Definitions {
  categories: CategoryRow[];
  tags: TagRow[];
  /** The metrics the page shows: live and not archived, in their order. */
  metrics: MetricRow[];
  /** Every metric's rows, deleted and archived ones' included, so their values can still be read. */
  versions: Map<string, MetricVersionRow[]>;
  levels: Map<string, MetricLevelRow[]>;
  goals: Map<string, MetricGoalRow[]>;
  /** The user's settings, as stored (JSON parsed). */
  settings: Map<string, unknown>;
}

const byMetric = <T extends { metric_id: string }>(rows: T[]) => {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(r.metric_id, [...(out.get(r.metric_id) ?? []), r]);
  return out;
};

export async function readDefinitions(db: SqlDriver): Promise<Definitions> {
  const live = async <T>(table: string) =>
    (await db.query(`SELECT * FROM ${table} WHERE deleted_at IS NULL`)) as unknown as T[];
  const [categories, tags, metrics, versions, levels, goals, settings] = await Promise.all([
    live<CategoryRow>('categories'),
    live<TagRow>('tags'),
    live<MetricRow>('metrics'),
    live<MetricVersionRow>('metric_versions'),
    live<MetricLevelRow>('metric_levels'),
    live<MetricGoalRow>('metric_goals'),
    live<UserSettingRow>('user_settings'),
  ]);
  return {
    categories: inOrder(categories),
    tags: inOrder(tags),
    metrics: inOrder(metrics.filter((m) => m.state !== 'archived')),
    versions: byMetric(versions),
    levels: new Map([...byMetric(levels)].map(([id, rows]) => [id, inOrder(rows)])),
    goals: byMetric(goals),
    settings: new Map(settings.map((s) => [s.key, JSON.parse(s.value) as unknown])),
  };
}

/** How a metric was measured on `day`; for a day before its first version, that first version. */
export function versionFor(defs: Definitions, metricId: string, day: Day): MetricVersionRow {
  const versions = defs.versions.get(metricId) ?? [];
  const version = inForceOn(versions, day) ?? [...versions].sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1))[0];
  if (!version) throw new Error('This metric has no version, so its values cannot be read or saved.');
  return version;
}

export const categoryKey = (c: CategoryRow) => c.key ?? c.id;
export const tagKey = (t: TagRow) => t.key ?? t.name;

/** A metric as the page knows it, measured as on `day`. Fields that hold their default are left out. */
export function metricOf(defs: Definitions, m: MetricRow, day: Day): Metric {
  const v = versionFor(defs, m.id, day);
  const out: Metric = { key: m.id, label: m.name, type: v.type, stat: v.stat };
  const category = defs.categories.find((c) => c.id === m.category_id);
  if (m.short_name !== null) out.short = m.short_name;
  if (category) out.category = categoryKey(category);
  if (v.unit !== null) out.unit = v.unit;
  if (v.min !== null) out.min = v.min;
  if (v.max !== null) out.max = v.max;
  if (v.step !== null) out.step = v.step;
  if (v.decimals === 0) out.integer = true;
  if (v.threshold !== null) out.threshold = v.threshold;
  if (v.empty_value !== null) out.emptyValue = v.type === 'bool' ? v.empty_value !== 0 : v.empty_value;
  const goal = inForceOn(defs.goals.get(m.id) ?? [], day);
  if (goal && (goal.floor !== null || goal.target !== null)) {
    out.goal = {};
    if (goal.floor !== null) out.goal.floor = goal.floor;
    if (goal.target !== null) out.goal.target = goal.target;
    if (goal.period === 'week') out.goal.per = 'week';
    if (goal.direction === 'at_most') out.goal.lowerIsBetter = true;
  }
  if (m.required) out.required = true;
  if (m.required_from !== null) out.requiredFrom = m.required_from;
  if (m.tracked_from !== null) out.since = m.tracked_from;
  if (v.plain_count) out.plainCount = true;
  if (!v.counts_as_done) out.countsAsDone = false;
  if (v.yes_label !== null) out.yesLabel = v.yes_label;
  if (v.no_label !== null) out.noLabel = v.no_label;
  if (v.time_format !== null) out.timeFormat = v.time_format;
  if (!m.in_records) out.records = false;
  if (v.type === 'level') {
    const levels = defs.levels.get(m.id) ?? [];
    out.levels = levels.map((l) => l.name);
    if (levels.some((l) => l.hint !== null)) out.levelHints = levels.map((l) => l.hint ?? '');
  }
  if (m.hint !== null) out.hint = m.hint;
  return out;
}

/** The whole config the page reads, with each metric as measured `today`. */
export function configOf(defs: Definitions, today: Day): Config {
  const config: Config = {
    metrics: defs.metrics.map((m) => metricOf(defs, m, today)),
    categories: defs.categories.map((c) => ({ key: categoryKey(c), label: c.name || categoryKey(c) })),
    eventTags: defs.tags.map((t) => ({ key: tagKey(t), label: t.name || tagKey(t) })),
  };
  const setting = <T>(key: string) => defs.settings.get(key) as T | undefined;
  const startDate = setting<string>('startDate');
  const requiredFrom = setting<string>('requiredFrom');
  const dayStartsAtHour = setting<number>('dayStartsAtHour');
  const eventMarkersOn = setting<string[]>('eventMarkersOn');
  if (startDate !== undefined) config.startDate = startDate;
  if (requiredFrom !== undefined) config.requiredFrom = requiredFrom;
  if (dayStartsAtHour !== undefined) config.dayStartsAtHour = dayStartsAtHour;
  if (eventMarkersOn !== undefined) {
    // Stored as category ids, which never change; the page names a category by its key.
    const named = (id: string) => defs.categories.find((c) => c.id === id);
    config.eventMarkersOn = eventMarkersOn.map((id) => {
      const category = named(id);
      return category ? categoryKey(category) : id;
    });
  }
  return config;
}
