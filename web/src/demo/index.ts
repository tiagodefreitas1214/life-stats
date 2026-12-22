// The demo: made-up days for trying the app and for testing it, as rows of schema version 2 (ADR 0015). The same seed
// and days always give the same values. Like the page, it stores only what was logged: a day left at its default (a
// No, no coffee, no anger) has no row, because a default is worked out when a day is read. Its database says origin = 'demo' (database_info), written in the same
// transaction as its rows, so no later code can mistake it for the user's data. Nothing of the user's is ever read.
import type { SqlDriver, Statement } from '../db/driver';
import { convert } from '../metrics/scale';
import { createStatements, newInfo } from '../model/database';
import { addDays } from '../model/day';
import { makeRows } from '../model/rows';
import { insert } from '../model/schema';
import type { Day, Instant, MetricLevelRow, MetricRow, MetricVersionRow } from '../model/types';
import { dayValues } from './days';
import { CATEGORIES, EVENTS, MARKED_CATEGORIES, METRICS, TAGS, type DemoCategory } from './metrics';
import { seeded } from './random';

export interface DemoOptions {
  /** The demo's today: its days are the ones before it, and today is left to log. */
  today: Day;
  /** How many days before today: 150 for trying the app, 1825 (five years) for the speed tests. */
  days?: number;
  seed?: number;
}

export const DEMO_DAYS = 150;

/** When the demo's rows of `day` were written: that evening (UTC, as every stored time). */
const evening = (day: Day): Instant => day + 'T20:30:00.000Z';

/** Every statement that makes the demo's database, from its tables to its last day, to run in one transaction. */
export function demoStatements({ today, days = DEMO_DAYS, seed = 7 }: DemoOptions): Statement[] {
  const first = addDays(today, -days);
  const info = newInfo('demo', evening(addDays(today, -1)));
  const out = createStatements(info);
  const setUp = makeRows(info.profile_id, evening(first));

  const categoryIds = new Map<DemoCategory, string>();
  CATEGORIES.forEach(([key, name], position) => {
    const row = setUp.category({ name, position });
    categoryIds.set(key, row.id);
    out.push(insert('categories', row));
  });
  const tagIds = new Map<string, string>();
  TAGS.forEach(([key, name], position) => {
    // A built-in tag keeps its English name too, so today's page knows it as a default tag and translates it.
    const row = setUp.tag({ key, name, position });
    tagIds.set(key, row.id);
    out.push(insert('tags', row));
  });

  // Halfway, some metrics change (DemoMetric.change): written that evening, as the metric creator would.
  const half = addDays(today, -Math.floor(days / 2));
  const changed = makeRows(info.profile_id, evening(half));
  const metrics = METRICS.map((d, position) => {
    const metric: MetricRow = setUp.metric({ ...d.metric, category_id: categoryIds.get(d.category) ?? null, position });
    const version: MetricVersionRow = setUp.version(metric.id, first, d.version);
    const later = d.change?.version ? changed.version(metric.id, half, { ...d.version, ...d.change.version }) : null;
    const levels: MetricLevelRow[] = (d.levels ?? []).map(([name, hint], i) =>
      setUp.level(metric.id, i, name, { hint }),
    );
    out.push(insert('metrics', metric), insert('metric_versions', version));
    if (later) out.push(insert('metric_versions', later));
    for (const level of levels) out.push(insert('metric_levels', level));
    if (d.goal) out.push(insert('metric_goals', setUp.goal(metric.id, first, d.goal)));
    if (d.goal && d.change?.goal) {
      out.push(insert('metric_goals', changed.goal(metric.id, half, { ...d.goal, ...d.change.goal })));
    }
    return { key: d.key, metric, version, later, levels };
  });

  const markedIds = MARKED_CATEGORIES.map((key) => categoryIds.get(key) ?? '');
  out.push(
    insert('user_settings', setUp.userSetting('dayStartsAtHour', 4)),
    insert('user_settings', setUp.userSetting('eventMarkersOn', markedIds)),
  );

  const rnd = seeded(seed);
  for (let ago = days; ago >= 1; ago--) {
    const day = addDays(today, -ago);
    if (rnd.next() < 0.04) continue; // now and then a day isn't logged at all
    const values = dayValues(rnd, day, ago);
    if (rnd.next() < 0.05) values.energy = null; // or a rating is left blank
    const rows = makeRows(info.profile_id, evening(day));
    for (const { key, metric, version: first, later, levels } of metrics) {
      const version = later && day >= half ? later : first;
      const value = onVersion(values[key], version, later ?? first);
      if (value === null || isDefault(version, value)) continue;
      if (version.input === 'increment') {
        // One row per cup, as tapping +1 writes them.
        for (let cup = 0; cup < Number(value); cup++) {
          out.push(insert('metric_increments', rows.increment(metric.id, day, version.id, 1)));
        }
        continue;
      }
      // A level's row holds only its id: its score is read through it.
      const level = version.type === 'level' && typeof value === 'number' ? levels[value] : undefined;
      const number = level ? null : typeof value === 'boolean' ? Number(value) : value;
      out.push(
        insert('metric_values', rows.value(metric.id, day, version.id, number, { level_id: level?.id ?? null })),
      );
    }
  }

  for (const [ago, title, text, tags] of EVENTS) {
    if (ago > days) continue;
    const day = addDays(today, -ago);
    const rows = makeRows(info.profile_id, evening(day));
    const event = rows.event(day, { title, text });
    out.push(insert('events', event));
    for (const tag of tags) out.push(insert('event_tags', rows.eventTag(event.id, tagIds.get(tag) ?? '')));
  }
  return out;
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

/**
 * Rebuild a demo database made for another schema version as the new demo, in one transaction: every table dropped,
 * then the demo written. Only for a database whose origin is 'demo' (repository/start.ts checks): never the user's.
 */
export async function replaceDemo(db: SqlDriver, options: DemoOptions): Promise<void> {
  const tables = await db.query<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  await db.batch([...tables.map((t) => ({ sql: `DROP TABLE "${t.name}"` })), ...demoStatements(options)]);
}

/** Fill an empty database with the demo, in one transaction. */
export async function fillDemo(db: SqlDriver, options: DemoOptions): Promise<void> {
  await db.batch(demoStatements(options));
}
