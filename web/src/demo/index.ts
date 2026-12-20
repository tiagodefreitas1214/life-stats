// The demo: made-up days for trying the app and for testing it, as rows of schema version 1 (ADR 0013). The same seed
// and days always give the same values. Its database says origin = 'demo' (database_info), written in the same
// transaction as its rows, so no later code can mistake it for the user's data. Nothing of the user's is ever read.
import type { SqlDriver, Statement } from '../db/driver';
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

  const metrics = METRICS.map((d, position) => {
    const metric: MetricRow = setUp.metric({ ...d.metric, category_id: categoryIds.get(d.category) ?? null, position });
    const version: MetricVersionRow = setUp.version(metric.id, first, d.version);
    const levels: MetricLevelRow[] = (d.levels ?? []).map(([name, hint], i) =>
      setUp.level(metric.id, i, name, { hint }),
    );
    out.push(insert('metrics', metric), insert('metric_versions', version));
    for (const level of levels) out.push(insert('metric_levels', level));
    if (d.goal) out.push(insert('metric_goals', setUp.goal(metric.id, first, d.goal)));
    return { key: d.key, metric, version, levels };
  });

  const markedIds = MARKED_CATEGORIES.map((key) => categoryIds.get(key) ?? '');
  out.push(
    insert('user_settings', setUp.userSetting('startDate', first)),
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
    for (const { key, metric, version, levels } of metrics) {
      const value = values[key];
      if (version.input === 'increment') {
        // One row per cup, as tapping +1 writes them.
        for (let cup = 0; cup < Number(value); cup++) {
          out.push(insert('metric_increments', rows.increment(metric.id, day, version.id, 1)));
        }
        continue;
      }
      const level = version.type === 'level' && typeof value === 'number' ? levels[value] : undefined;
      const number = value === null ? null : typeof value === 'boolean' ? Number(value) : (level?.score ?? value);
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

/** Fill an empty database with the demo, in one transaction. */
export async function fillDemo(db: SqlDriver, options: DemoOptions): Promise<void> {
  await db.batch(demoStatements(options));
}
