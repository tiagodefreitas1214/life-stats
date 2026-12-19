// Today's formats (the JSON export, config.json and settings.json) into the new data model (ADR 0011) and back, with
// nothing lost: toLegacy(fromLegacy(x)) gives x again. Today's times are local with no zone and the model's are UTC,
// so both ways need the zone they were written in. No DOM and no library: Intl knows the time zones.
import type { Value } from '../types';
import type {
  CategoryRow,
  Legacy,
  LegacyConfig,
  LegacyEntry,
  LegacyExport,
  LegacySettings,
  LocalTime,
  MetricRow,
  Model,
  Tables,
  UserSettingRow,
} from './types';

const DAY_MS = 86_400_000;
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

const clocks = new Map<string, Intl.DateTimeFormat>();

/** What a clock in the zone showed at an instant, written as the server writes times. */
function wallClock(ms: number, timeZone: string): LocalTime {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    clocks.set(timeZone, clock);
  }
  const part = Object.fromEntries(clock.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}`;
}

const isoUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 19) + 'Z';

/**
 * A local time in a zone, as UTC. A time the clocks showed twice (the night they go back) is the first of the two.
 * A time no clock showed (the hour skipped when they go forward) is read with the offset from before the change,
 * so it comes back an hour later: no saved time can be in that hour, since the server takes them from the clock.
 */
export function localToUtc(local: LocalTime, timeZone: string): string {
  const m = LOCAL.exec(local);
  if (!m) throw new Error(`"${local}" is not a time as Life Stats writes it (YYYY-MM-DDTHH:MM:SS)`);
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  const offsetAt = (ms: number) => Date.parse(wallClock(ms, timeZone) + 'Z') - ms;
  // The zone's offsets a day before and a day after: they differ only across a change of the clocks.
  const candidates = [asUtc - offsetAt(asUtc - DAY_MS), asUtc - offsetAt(asUtc + DAY_MS)];
  const exact = candidates.filter((ms) => wallClock(ms, timeZone) === local).sort((a, b) => a - b);
  return isoUtc(exact[0] ?? candidates[0]!);
}

/** A UTC time as a clock in the zone showed it. */
export function utcToLocal(utc: string, timeZone: string): LocalTime {
  if (!UTC.test(utc)) throw new Error(`"${utc}" is not a UTC time (YYYY-MM-DDTHH:MM:SSZ)`);
  return wallClock(Date.parse(utc), timeZone);
}

/** The prefix of a config.json field kept as a setting: 'config.startDate'. */
const CONFIG_PREFIX = 'config.';

/**
 * Today's export, config and settings as the new model. `timeZone` is the zone the times were written in (the
 * computer's own); `newId` makes the ids (random UUIDs unless a test gives its own). Anything the model has no place
 * for is an error, never dropped quietly; a day saved with no values at all has nothing to keep and is listed in
 * `notes`.
 */
export function fromLegacy(
  data: LegacyExport,
  config: LegacyConfig,
  settings: LegacySettings,
  timeZone: string,
  newId: () => string = () => crypto.randomUUID(),
): Model {
  const utc = (local: LocalTime) => localToUtc(local, timeZone);
  const exportedAt = utc(data.exportedAt);
  const notes: string[] = [];
  const base = (created: string, updated: string) => ({
    id: newId(),
    user_id: null,
    created_at: created,
    updated_at: updated,
    deleted_at: null,
  });
  // config.json and settings.json keep no times: the export's stands in.
  const now = () => base(exportedAt, exportedAt);

  const { metrics: definitions, categories, ...others } = config as Record<string, unknown> & LegacyConfig;
  const fields: Record<string, unknown> = { ...others };

  const categoryRows: CategoryRow[] = [];
  if (Array.isArray(categories) && categories.length) {
    categories.forEach((c: unknown, position) => {
      const { key, label, ...extra } = (c ?? {}) as Record<string, unknown>;
      if (typeof key !== 'string' || typeof label !== 'string' || Object.keys(extra).length)
        throw new Error(`category ${position + 1} in config.json is not a { key, label } the new model can keep`);
      categoryRows.push({ ...now(), key, label, position });
    });
  } else if (categories !== undefined) {
    fields.categories = categories; // an empty list, kept as written
  }
  const categoryId = new Map(categoryRows.map((c) => [c.key, c.id]));

  const metricRows: MetricRow[] = definitions.map((definition, position) => {
    const { key, label, type, stat, category, ...options } = definition;
    if (typeof key !== 'string' || typeof label !== 'string' || typeof type !== 'string' || typeof stat !== 'string')
      throw new Error(`metric ${position + 1} in config.json needs a key, a label, a type and a stat`);
    const category_id = typeof category === 'string' ? (categoryId.get(category) ?? null) : null;
    if (category !== undefined && category_id === null) options.category = category; // not a listed category: kept
    return { ...now(), key, label, type, stat, category_id, position, options: JSON.stringify(options) };
  });
  const metricId = new Map<string, string>();
  for (const m of metricRows) {
    if (metricId.has(m.key)) throw new Error(`two metrics in config.json have the key "${m.key}"`);
    metricId.set(m.key, m.id);
  }
  /** A metric's id; a key no longer in the config, whose values are kept, becomes a deleted metric of that name. */
  const metricFor = (key: string, sample: Value | undefined): string => {
    const known = metricId.get(key);
    if (known) return known;
    const yesNo = typeof sample === 'boolean';
    const gone: MetricRow = {
      ...now(),
      deleted_at: exportedAt,
      key,
      label: key,
      type: yesNo ? 'bool' : 'number',
      stat: yesNo ? 'count' : 'avg',
      category_id: null,
      position: metricRows.length,
      options: '{}',
    };
    metricRows.push(gone);
    metricId.set(key, gone.id);
    return gone.id;
  };

  const tables: Tables = {
    categories: categoryRows,
    metrics: metricRows,
    metric_values: [],
    skipped: [],
    events: [],
    user_settings: [],
    month_goals_archive: [],
  };
  for (const entry of data.entries) {
    const keys = Object.keys(entry.values);
    if (!keys.length) {
      notes.push(`${entry.day} was saved with no values at all, so it has nothing to keep`);
      continue;
    }
    const created = utc(entry.createdAt),
      updated = utc(entry.updatedAt);
    for (const key of keys) {
      const value = entry.values[key] ?? null;
      tables.metric_values.push({
        ...base(created, updated),
        day: entry.day,
        metric_id: metricFor(key, value),
        value: value === null ? null : JSON.stringify(value),
      });
    }
  }
  // The export doesn't say when a value was skipped: the export's time stands in.
  for (const s of data.skippedMissingData)
    tables.skipped.push({ ...now(), day: s.day, metric_id: metricFor(s.metric, undefined) });
  for (const e of data.events)
    tables.events.push({
      ...base(utc(e.createdAt), utc(e.updatedAt)),
      legacy_id: e.id,
      day: e.day,
      title: e.title,
      text: e.text,
      tags: JSON.stringify(e.tags),
    });
  for (const g of data.oldMonthlyGoals)
    tables.month_goals_archive.push({
      ...base(utc(g.createdAt), utc(g.updatedAt)),
      month: g.month,
      goals: JSON.stringify(g.goals),
      reflection: g.reflection,
      reviewed_at: g.reviewedAt === null ? null : utc(g.reviewedAt),
    });
  const setting = (key: string, value: unknown): UserSettingRow => ({ ...now(), key, value: JSON.stringify(value) });
  for (const [key, value] of Object.entries(settings)) tables.user_settings.push(setting(key, value));
  for (const [key, value] of Object.entries(fields)) tables.user_settings.push(setting(CONFIG_PREFIX + key, value));

  return { tables, timeZone, exportedAt, notes };
}

const live = <T extends { deleted_at: string | null }>(rows: T[]): T[] => rows.filter((r) => r.deleted_at === null);
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The model as today's export, config and settings, times written in the model's zone. Deleted rows are left out,
 * except a deleted metric's values, which today's format keeps under the old key. An event the model added has no
 * old number: it gets the next one.
 */
export function toLegacy(model: Model): Legacy {
  const { tables, timeZone } = model;
  const local = (utc: string) => utcToLocal(utc, timeZone);

  const categories = live(tables.categories).sort(byPosition);
  const categoryKey = new Map(categories.map((c) => [c.id, c.key]));
  const config: Record<string, unknown> = {
    metrics: live(tables.metrics)
      .sort(byPosition)
      .map((m) => {
        const metric: Record<string, unknown> = { key: m.key, label: m.label, type: m.type, stat: m.stat };
        const category = m.category_id === null ? undefined : categoryKey.get(m.category_id);
        if (category !== undefined) metric.category = category;
        return { ...metric, ...(JSON.parse(m.options) as Record<string, unknown>) };
      }),
  };
  if (categories.length) config.categories = categories.map((c) => ({ key: c.key, label: c.label }));
  const settings: LegacySettings = {};
  for (const s of live(tables.user_settings)) {
    const value: unknown = JSON.parse(s.value);
    if (s.key.startsWith(CONFIG_PREFIX)) config[s.key.slice(CONFIG_PREFIX.length)] = value;
    else settings[s.key] = value as string;
  }

  const metricKey = new Map(tables.metrics.map((m) => [m.id, m.key]));
  const days = new Map<string, LegacyEntry>();
  for (const v of live(tables.metric_values)) {
    let entry = days.get(v.day);
    if (!entry) {
      entry = { day: v.day, values: {}, createdAt: v.created_at, updatedAt: v.updated_at };
      days.set(v.day, entry);
    }
    entry.values[metricKey.get(v.metric_id)!] = v.value === null ? null : (JSON.parse(v.value) as Value);
    if (v.created_at < entry.createdAt) entry.createdAt = v.created_at;
    if (v.updated_at > entry.updatedAt) entry.updatedAt = v.updated_at;
  }
  const entries = [...days.values()]
    .sort((a, b) => compare(a.day, b.day))
    .map((e) => ({ ...e, createdAt: local(e.createdAt), updatedAt: local(e.updatedAt) }));

  let next = Math.max(0, ...tables.events.map((e) => e.legacy_id ?? 0)) + 1;
  const events = live(tables.events)
    .sort(
      (a, b) =>
        compare(a.day, b.day) ||
        (a.legacy_id ?? Infinity) - (b.legacy_id ?? Infinity) ||
        compare(a.created_at, b.created_at),
    )
    .map((e) => ({
      id: e.legacy_id ?? next++,
      day: e.day,
      title: e.title,
      text: e.text,
      tags: JSON.parse(e.tags) as string[],
      createdAt: local(e.created_at),
      updatedAt: local(e.updated_at),
    }));

  const skippedMissingData = live(tables.skipped)
    .map((s) => ({ day: s.day, metric: metricKey.get(s.metric_id)! }))
    .sort((a, b) => compare(a.day, b.day) || compare(a.metric, b.metric));
  const oldMonthlyGoals = live(tables.month_goals_archive)
    .sort((a, b) => compare(a.month, b.month))
    .map((g) => ({
      month: g.month,
      goals: JSON.parse(g.goals) as unknown,
      reflection: g.reflection,
      createdAt: local(g.created_at),
      updatedAt: local(g.updated_at),
      reviewedAt: g.reviewed_at === null ? null : local(g.reviewed_at),
    }));

  return {
    export: { exportedAt: local(model.exportedAt), entries, events, skippedMissingData, oldMonthlyGoals },
    config: config as LegacyConfig,
    settings,
  };
}
