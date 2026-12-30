// The demo: made-up days for trying the app and for testing it, as rows of schema version 5 (ADR 0015, 0026). The same seed
// and days always give the same values. Like the page, it stores only what was logged: a day left at its default (a
// No, no coffee, no anger) has no row, because a default is worked out when a day is read. Its database says origin = 'demo' (database_info), written in the same
// transaction as its rows, so no later code can mistake it for the user's data. Nothing of the user's is ever read.
import type { SqlDriver, Statement } from '../db/driver';
import { liveVersions, versionOn } from '../metrics/defs';
import { convert } from '../metrics/scale';
import { createStatements, newInfo } from '../model/database';
import { addDays } from '../model/day';
import { newId } from '../model/ids';
import { makeRows } from '../model/rows';
import { BUILT_IN_TAGS, builtInNames } from '../model/tags';
import type {
  DatabaseInfoRow,
  Day,
  Instant,
  MetricChangeRow,
  MetricGoalRow,
  MetricRow,
  MetricVersionRow,
  Rows,
  TableName,
} from '../model/types';
import { answerWith, draftOf, METRIC_COLUMNS, planCreate, planEdit, type PlanContext } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { RowWrite } from '../repository/rowset';
import type { GoalDraft, LevelDraft, MetricFields } from '../repository/types';
import type { GoalWrite } from '../repository/yearGoals';
import { statementOf } from '../repository/writes';
import { dayValues, evening } from './days';
import { goalWrites } from './goals';
import { CATEGORIES, EVENTS, MARKED_CATEGORIES, METRICS, type DemoCategory, type DemoMetric } from './metrics';
import { seeded } from './random';

export interface DemoOptions {
  /** The demo's today: its days are the ones before it, and today is left to log. */
  today: Day;
  /** How many days before today: 150 for trying the app, 1825 (five years) for the speed tests. */
  days?: number;
  /**
   * How many metrics, for the speed tests only (`?demo-metrics=200`): the demo's 23 again and again under numbered
   * names ("Sleep 2"), each logged as its original. Left out, the demo's 23.
   */
  metrics?: number;
  /** The same with the year goals, `?demo-goals=200`. */
  goals?: number;
  seed?: number;
}

/** The demo's metrics, or `count` of them: copies of the 23 under numbered names, for the speed tests. */
function demoMetrics(count: number | undefined): DemoMetric[] {
  if (!count) return METRICS;
  return Array.from({ length: count }, (_, i) => {
    const d = METRICS[i % METRICS.length]!;
    const copy = Math.floor(i / METRICS.length);
    if (!copy) return d;
    const n = copy + 1;
    const short = d.metric.short_name;
    return {
      ...d,
      metric: { ...d.metric, name: `${d.metric.name} ${n}`, short_name: short ? `${short} ${n}` : short },
    };
  });
}

export const DEMO_DAYS = 150;

/** Every statement that makes the demo's database, from its tables to its last day, to run in one transaction. */
export const demoStatements = (options: DemoOptions): Statement[] => demoDatabase(options).statements;

/** The demo's database: its info (its profile, which every row carries), and every statement that makes it. */
export function demoDatabase(options: DemoOptions): { info: DatabaseInfoRow; statements: Statement[] } {
  const { info, writes } = demoRows(options);
  return { info, statements: [...createStatements(info), ...writes.map(statementOf)] };
}

/** One of the demo's rows, as the planners write them: a new row whole, or some columns of one already there. */
export type DemoWrite = { [K in TableName]: { table: K; insert: Rows[K] } }[TableName] | RowWrite | GoalWrite;

/** The demo as rows, in the order they are written: what the database above holds, and the demo in memory too. */
export function demoRows({ today, days = DEMO_DAYS, metrics: count, goals, seed = 7 }: DemoOptions): {
  info: DatabaseInfoRow;
  writes: DemoWrite[];
} {
  const first = addDays(today, -days);
  const info = newInfo('demo', evening(addDays(today, -1)));
  const out: DemoWrite[] = [];
  const setUp = makeRows(info.profile_id, evening(first));

  const categoryIds = new Map<DemoCategory, string>();
  CATEGORIES.forEach(([key, name, color], position) => {
    const row = setUp.category({ name, color, position });
    categoryIds.set(key, row.id);
    out.push({ table: 'categories', insert: row });
  });
  out.push({ table: 'categories', insert: setUp.otherCategory({ position: CATEGORIES.length }) });
  // Only the tags in use have a row, as in anyone's log: its events' here, and the rest of its goals' with them.
  const tagIds = new Map<string, string>();
  const used = new Set(EVENTS.flatMap(([ago, , , tags]) => (ago > days ? [] : tags)));
  for (const key of BUILT_IN_TAGS.filter((k) => used.has(k))) {
    const row = setUp.tag({ key, name: builtInNames(key)[0] ?? key, position: BUILT_IN_TAGS.indexOf(key) });
    tagIds.set(key, row.id);
    out.push({ table: 'tags', insert: row });
  }

  // Each metric is created on the first day, and some change halfway (DemoMetric.change): written that evening, through
  // the planner the metric editor uses, so their history holds both.
  const half = addDays(today, -Math.floor(days / 2));
  const metricRows: MetricRow[] = [];
  const context = (now: Instant, history: MetricChangeRow[] = []): PlanContext => ({
    today,
    now,
    profileId: info.profile_id,
    deviceId: info.device_id,
    metrics: metricRows,
    chains: [],
    history,
    hasValues: false,
  });
  const metrics = demoMetrics(count).map((d) => {
    const levels: LevelDraft[] = (d.levels ?? []).map(([name, hint]) => ({
      id: newId(),
      name,
      hint,
      color: null,
      retired: false,
    }));
    const made = planCreate(
      {
        metric: { ...METRIC_DEFAULTS, ...d.metric, category_id: categoryIds.get(d.category) ?? null },
        firstDay: first,
        answer: answerWith(d.version),
        levels,
        goal: d.goal ? goalDraft(d.goal, d.version.type, levels) : null,
      },
      context(evening(first)),
    );
    out.push(...made.writes);
    metricRows.push(made.next.metric);
    let def = made.next;
    if (d.change) {
      const draft = draftOf(def);
      const changed = planEdit(
        def,
        {
          ...draft,
          answer: { ...draft.answer, ...d.change.version },
          goal: draft.goal && d.change.goal ? { ...draft.goal, ...d.change.goal } : draft.goal,
        },
        { from: half },
        context(evening(half), made.change ? [made.change] : []),
      );
      out.push(...changed.writes);
      def = changed.next;
    }
    return { key: d.key, def };
  });

  const markedIds = MARKED_CATEGORIES.map((key) => categoryIds.get(key) ?? '');
  out.push({ table: 'user_settings', insert: setUp.userSetting('eventMarkersOn', markedIds) });

  const rnd = seeded(seed);
  // Which days were filled in later, from a sequence of its own: the days' values stay the ones the seed always gave.
  const late = seeded(seed + 1);
  for (let ago = days; ago >= 1; ago--) {
    const day = addDays(today, -ago);
    if (rnd.next() < 0.04) continue; // now and then a day isn't logged at all
    const values = dayValues(rnd, day, ago);
    if (rnd.next() < 0.05) values.energy = null; // or a rating is left blank
    // Now and then a day was filled in the evening after: its values count, and the logging streak breaks there. Never
    // the last one, whose evening after hasn't come.
    const filledLater = late.next() < 0.05 && ago > 1;
    const rows = makeRows(info.profile_id, evening(filledLater ? addDays(day, 1) : day));
    const before = out.length;
    for (const { key, def } of metrics) {
      const version = versionOn(def, day)!;
      const value = onVersion(values[key], version, liveVersions(def).at(-1)!);
      if (value === null || isDefault(version, value)) continue;
      if (version.input === 'increment') {
        // One row per cup, as tapping +1 writes them.
        for (let cup = 0; cup < Number(value); cup++) {
          out.push({ table: 'metric_increments', insert: rows.increment(def.metric.id, day, version.id, 1) });
        }
        continue;
      }
      // A level's row holds only its id: its score is read through it.
      const level = version.type === 'level' && typeof value === 'number' ? def.levels[value] : undefined;
      const number = level ? null : typeof value === 'boolean' ? Number(value) : value;
      out.push({
        table: 'metric_values',
        insert: rows.value(def.metric.id, day, version.id, number, { level_id: level?.id ?? null }),
      });
    }
    if (out.length > before && !filledLater) out.push({ table: 'logged_days', insert: rows.loggedDay(day) });
  }

  for (const [ago, title, text, tags] of EVENTS) {
    if (ago > days) continue;
    const day = addDays(today, -ago);
    const rows = makeRows(info.profile_id, evening(day));
    const event = rows.event(day, { title, text });
    out.push({ table: 'events', insert: event });
    for (const tag of tags) out.push({ table: 'event_tags', insert: rows.eventTag(event.id, tagIds.get(tag) ?? '') });
  }
  const tags = out.flatMap((w) => (w.table === 'tags' && 'insert' in w ? [w.insert] : []));
  out.push(...goalWrites(today, days, info, tags, goals));
  return { info, writes: out };
}

/** A metric's own fields as the data model makes them (rows.ts), for what a demo metric leaves out. */
const METRIC_DEFAULTS = Object.fromEntries(
  METRIC_COLUMNS.map((c) => [c, makeRows('', '').metric()[c]]),
) as unknown as MetricFields;

/** A demo goal as the editor sends it: a levels goal names its level, whose score is its place in the list. */
function goalDraft(goal: Partial<MetricGoalRow>, type: MetricVersionRow['type'], levels: LevelDraft[]): GoalDraft {
  const g = { ...ENDING, ...goal };
  const levelOf = (score: number | null) => (score === null ? null : (levels[score]?.id ?? null));
  const named = type === 'level' && g.direction !== 'none';
  return {
    ...g,
    target_level: named ? levelOf(g.target) : null,
    ideal_level: named && g.days_count === null ? levelOf(g.ideal) : null,
  };
}

/**
 * A day's value under the version in force: days.ts gives a rating on its latest range, and an earlier range reads it
 * by percentage, to its own step (Energy's 8 of 10 is 4 of 5).
 */
function onVersion(
  value: number | boolean | null,
  version: MetricVersionRow,
  latest: MetricVersionRow,
): number | boolean | null {
  if (typeof value !== 'number' || version.type !== 'scale' || version === latest) return value;
  const n = convert(value, latest, version) ?? value;
  const step = version.step ?? 1;
  return Math.round(n / step) * step;
}

/**
 * True when a value is what an optional metric shows anyway with nothing logged (a No, a 0, its lowest level): the
 * demo leaves such a day unlogged, as a user would.
 */
function isDefault(version: MetricVersionRow, value: number | boolean): boolean {
  if (version.required || version.when_blank !== 'default') return false;
  if (version.type === 'level') return value === 0;
  return Number(value) === (version.empty_value ?? 0);
}

/** Fill an empty database with the demo, in one transaction. */
export async function fillDemo(db: SqlDriver, options: DemoOptions): Promise<void> {
  await db.batch(demoStatements(options));
}
