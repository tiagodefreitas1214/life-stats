// The demo in memory: what "See the demo" shows beside a database this version can't read (shell/OtherVersion.tsx).
// Nothing of it touches that database, and nothing in it outlives a reload. On MemoryRepository, which passes the same
// tests as the one on SQLite, because the Windows app's security rules allow no SQLite in the page's own memory.
import { demoRows, type DemoWrite } from '../demo';
import { DAY_START, dayOf } from '../model/day';
import { inOrder } from '../model/positions';
import { TABLE_NAMES } from '../model/schema';
import type { Rows, TableName } from '../model/types';
import { SETTING_OPTIONS } from '../settings/options';
import { MemoryRepository } from './memory';
import { localStamp, tagKey } from './rules';
import type { Settings } from './types';

type Tables = { [K in TableName]: Rows[K][] };

/** The rows each table ends up with once every write is done, in order. */
function tablesOf(writes: readonly DemoWrite[]): Tables {
  const tables = Object.fromEntries(TABLE_NAMES.map((name) => [name, []])) as unknown as Tables;
  for (const w of writes) {
    const rows = tables[w.table] as { id: string }[];
    if ('insert' in w) rows.push({ ...w.insert });
    else Object.assign(rows.find((r) => r.id === w.id) ?? {}, w.set);
  }
  return tables;
}

/** A new demo, in the look and the language of `settings`. */
export function memoryDemo(settings: Settings, now = new Date()): MemoryRepository {
  const { info, writes } = demoRows({ today: dayOf(now, DAY_START) });
  const tables = tablesOf(writes);
  const defaults = Object.fromEntries(Object.entries(SETTING_OPTIONS).map(([key, values]) => [key, values[0] ?? '']));
  return new MemoryRepository({
    origin: info.origin,
    profileId: info.profile_id,
    deviceId: info.device_id,
    settings: { ...defaults, ...settings },
    settingOptions: SETTING_OPTIONS,
    definitions: {
      categories: tables.categories,
      tags: tables.tags,
      metrics: tables.metrics,
      versions: tables.metric_versions,
      goals: tables.metric_goals,
      levels: tables.metric_levels,
      pauses: tables.metric_pauses,
      chains: tables.metric_chains,
      settings: tables.user_settings,
      lists: tables.lists,
      listMetrics: tables.list_metrics,
    },
    values: tables.metric_values,
    increments: tables.metric_increments,
    sameDay: tables.logged_days,
    changes: tables.metric_changes,
    events: tables.events
      .map((e) => ({
        id: e.id,
        day: e.day,
        title: e.title,
        text: e.text,
        tags: inOrder(tables.tags)
          .filter((tag) => tables.event_tags.some((x) => x.event_id === e.id && x.tag_id === tag.id))
          .map(tagKey),
        createdAt: localStamp(new Date(e.created_at)),
        updatedAt: localStamp(new Date(e.updated_at)),
      }))
      .sort((a, b) => (a.day < b.day ? -1 : 1)),
  });
}
