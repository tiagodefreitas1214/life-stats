// TEMPORARY (5.2c → 5.2d): the bridge from the data model to the shape Stats, Records, Correlations and the
// Timeline's month numbers still read (types.ts's Config and the old days), until step 5.2d moves them onto the
// readings of metrics/ and deletes this file. The Log and Missing data already read the model.
//
// A metric's key in that shape is its id; a category's or a tag's is its built-in key, or else its id (a category) or
// its name (a tag, as events carry tags by name). That shape knows only a floor and a target per day or week:
// metricOf maps schema version 2's goals onto it as closely as it can (ADR 0015). Goals it can't express (between,
// at most a number of days, every N days, none at all) are left out until the views read the new model.
import { goalOn, versionOn, type MetricDef } from './metrics/defs';
import { readDay } from './metrics/reading';
import type { Day, MetricGoalRow, MetricLevelRow, MetricRow, MetricVersionRow } from './model/types';
import { categoryKey, tagKey } from './repository/rules';
import type { Definitions, LoggedDay } from './repository/types';
import type { Config, Metric, Values } from './types';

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
  if (!goal || goal.target === null) return undefined;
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

/** A metric as the page knows it, measured as on `day`. Fields that hold their default are left out. */
export function metricOf(defs: Definitions, def: MetricDef, day: Day): Metric {
  const m = def.metric;
  const v = versionOn(def, day);
  if (!v) throw new Error(`${m.name} has no version, so its values cannot be read.`);
  const goal = goalOn(def, day);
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
  const levels = v.type === 'level' ? liveLevels(def) : [];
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

/** A levels metric's live levels, in their order: the page knows a level by its place among them. */
const liveLevels = (def: MetricDef): MetricLevelRow[] => def.levels.filter((l) => l.deleted_at === null);

/** The whole config the old views read, each metric as measured `today`, from `start` (derived in the store). */
export function configOf(defs: Definitions, today: Day, start: Day | null): Config {
  const config: Config = {
    metrics: defs.metrics.map((m) => metricOf(defs, m, today)),
    categories: defs.categories.map((c) => ({ key: categoryKey(c), label: c.name || categoryKey(c) })),
    eventTags: defs.tags.map((t) => ({ key: tagKey(t), label: t.name || tagKey(t) })),
  };
  const setting = <T>(key: string) => defs.settings[key] as T | undefined;
  const dayStartsAtHour = setting<number>('dayStartsAtHour');
  const eventMarkersOn = setting<string[]>('eventMarkersOn');
  if (start !== null) config.startDate = start;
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

/** One logged day in the old shape. Values of metrics that left the config stay in `values`. */
export interface Entry {
  day: string;
  values: Values;
  createdAt?: string;
  updatedAt?: string;
}

/** The logged days in the old shape: a yes/no as true or false, a level by its place, an amount as the day's total. */
export function entriesOf(defs: Definitions, log: readonly LoggedDay[], today: Day): Entry[] {
  return log.map((d) => {
    const values: Values = {};
    for (const def of defs.metrics) {
      const id = def.metric.id;
      if (!d.values[id] && !d.taps[id]) continue;
      const r = readDay(def, d.day, { value: d.values[id], taps: d.taps[id] }, today);
      if (r.kind !== 'logged' || r.value === null || !r.version) continue;
      if (r.version.type === 'bool') values[id] = r.value === 1;
      else if (r.version.type === 'level') {
        const place = liveLevels(def).findIndex((l) => l.id === r.level?.id);
        if (place >= 0) values[id] = place;
      } else values[id] = r.value;
    }
    return { day: d.day, values, createdAt: d.createdAt, updatedAt: d.updatedAt };
  });
}
