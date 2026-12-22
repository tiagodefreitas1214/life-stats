// LocalRepository's reading of what describes the metrics (ADR 0013's categories, tags, metrics and their versions,
// levels and goals, and the user's settings) and of the shape the page knows them in (types.ts's Config). A metric's
// key in that shape is its id; a category's or a tag's is its built-in key, or else its id (a category) or its
// name (a tag, as events carry tags by name).
//
// Until step 5.2d the page still reads metrics in that shape, which knows only a floor and a target per day or week:
// metricOf maps schema version 2's goals onto it as closely as it can (ADR 0015). Goals it can't express (between,
// at most a number of days, every N days, none at all) are left out until the views read the new model.
import type { SqlDriver } from '../db/driver';
import { inOrder } from '../model/positions';
import { inForceOn, isGoal } from '../model/read';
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

type LegacyGoal = NonNullable<Metric['goal']>;

/** How many days each goal period has, to put a month's or a year's goal per week in today's page shape. */
const PERIOD_DAYS = { day: 1, week: 7, month: 30, year: 365 } as const;

/** How many weekdays a goal's weekday bits ask for (Monday 1 … Sunday 64). */
const weekdayCount = (bits: number) => [1, 2, 4, 8, 16, 32, 64].filter((b) => bits & b).length;

/** How today's page sums a metric up: from its type, its summary, and a goal that counts days over a threshold. */
function statOf(m: MetricRow, v: MetricVersionRow, goal: MetricGoalRow | null): Metric['stat'] {
  if (v.type === 'bool' || v.type === 'level') return 'count';
  if (v.type === 'scale') return 'avg';
  if (goal?.measure === 'day' && goal.days_count !== null && goal.direction === 'at_least' && goal.target !== null) {
    return 'countAtLeast';
  }
  return m.summary === 'total' ? 'sum' : 'avg';
}

/** A version 2 goal in today's page shape (a floor and a target, per day or per week), or undefined when it has none. */
function legacyGoal(v: MetricVersionRow, goal: MetricGoalRow | null): LegacyGoal | undefined {
  if (!goal || !isGoal(goal) || goal.target === null) return undefined;
  if (goal.direction !== 'at_least' && goal.direction !== 'at_most') return undefined;
  if (goal.every_days !== null || goal.days_limit === 'at_most') return undefined;
  const lower = goal.direction === 'at_most' ? { lowerIsBetter: true } : {};
  const perWeek = (n: number) => Math.round(((n * 7) / PERIOD_DAYS[goal.period]) * 10) / 10;
  const pair = (target: number, ideal: number | null): LegacyGoal =>
    ideal === null ? { target } : { floor: target, target: ideal };
  if (goal.measure === 'day' && goal.days_count !== null) {
    return { ...pair(perWeek(goal.days_count), goal.ideal === null ? null : perWeek(goal.ideal)), per: 'week' };
  }
  if (goal.measure === 'day' && goal.weekdays !== null && v.type === 'bool') {
    return { floor: weekdayCount(goal.weekdays), per: 'week' };
  }
  if (goal.measure === 'total') {
    return { ...pair(perWeek(goal.target), goal.ideal === null ? null : perWeek(goal.ideal)), per: 'week', ...lower };
  }
  // An average, or a daily mark: today's page measures both against the average.
  return { ...pair(goal.target, goal.ideal), ...lower };
}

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
  const goal = inForceOn(defs.goals.get(m.id) ?? [], day);
  const out: Metric = { key: m.id, label: m.name, type: v.type, stat: statOf(m, v, goal) };
  const category = defs.categories.find((c) => c.id === m.category_id);
  if (m.short_name !== null) out.short = m.short_name;
  if (category) out.category = categoryKey(category);
  if (v.unit !== null) out.unit = v.unit;
  if (v.min !== null) out.min = v.min;
  if (v.max !== null) out.max = v.max;
  if (v.step !== null) out.step = v.step;
  if (v.decimals === 0) out.integer = true;
  if (out.stat === 'countAtLeast' && goal?.target != null) out.threshold = goal.target;
  const levels = v.type === 'level' ? (defs.levels.get(m.id) ?? []) : [];
  if (!v.required && v.when_blank === 'default' && v.type !== 'bool') {
    // A level's default is the lowest-score level; today's page knows a level by its place.
    const lowest = levels.reduce<MetricLevelRow | null>((low, l) => (!low || l.score < low.score ? l : low), null);
    if (v.type === 'level') out.emptyValue = lowest ? levels.indexOf(lowest) : null;
    else if (v.empty_value !== null) out.emptyValue = v.empty_value;
  }
  const legacy = legacyGoal(v, goal);
  if (legacy) out.goal = legacy;
  if (v.required) out.required = true;
  if ((v.type === 'bool' || v.type === 'level') && m.better === 'lower') {
    // "Lower is better" stands for both of today's flags: counted as days without, and not a "done" on the Log.
    out.plainCount = true;
    out.countsAsDone = false;
  }
  if (v.yes_label !== null) out.yesLabel = v.yes_label;
  if (v.no_label !== null) out.noLabel = v.no_label;
  if (v.time_format !== null) out.timeFormat = v.time_format;
  if (!m.in_records) out.records = false;
  if (v.type === 'level') {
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
