// The Repository on the page's own SQLite database (ADR 0012), in the data model of schema version 1 (ADR 0013).
// It never knows which driver it has. Its rules are the fake's (rules.ts), held to by contract.test.ts.
//
// - Every save is one driver batch, so one transaction: it lands whole or not at all.
// - SQL enforces no link or uniqueness under PowerSync's client rules, so this class writes each row under the id
//   the model gives it (a derived id for a day's value, a mark, a setting, an event's tag) and reads before it
//   writes: an existing row is updated, never inserted twice. No upserts: PowerSync's views don't take them.
// - Deleting hides a row (deleted_at) and keeps it: nothing here ever erases data.
// - A value is checked against, and stored under, the version of its metric in force on its day.
import type { SqlDriver, Statement } from '../db/driver';
import { openDatabase } from '../model/database';
import { dayOf } from '../model/day';
import { derivedId } from '../model/ids';
import { inOrder } from '../model/positions';
import { makeRows, type RowMaker } from '../model/rows';
import { insert, update } from '../model/schema';
import { settingRow } from '../model/settings';
import type {
  DatabaseInfoRow,
  DeviceSettingRow,
  EventRow,
  EventTagRow,
  Instant,
  Rows,
  TableName,
  TagRow,
  UserSettingRow,
} from '../model/types';
import type { Metric, Value, Values } from '../types';
import { metricOf, configOf, readDefinitions, tagKey, versionFor, type Definitions } from './local-config';
import {
  checkDay,
  checkMetricList,
  checkRange,
  checkSettings,
  checkSkip,
  cleanEvent,
  cleanValue,
  localStamp,
} from './rules';
import type { Entry, EventDraft, Repository, Settings, Skip, TimelineEvent } from './types';

export interface LocalOptions {
  /** The values each setting accepts, its default first (settings/options.ts). */
  settingOptions: Record<string, readonly string[]>;
}

/** A sum of +1 taps and a correction: rounded so 0.1 + 0.2 makes 0.3, not 0.30000000000000004. */
const tidy = (n: number) => Math.round(n * 1e9) / 1e9;

export class LocalRepository implements Repository {
  private last = 0;

  private constructor(
    private readonly db: SqlDriver,
    private readonly info: DatabaseInfoRow,
    private readonly options: LocalOptions,
  ) {}

  /** The repository on `db`; an empty database is made first, as the user's. */
  static async open(db: SqlDriver, options: LocalOptions): Promise<LocalRepository> {
    return new LocalRepository(db, await openDatabase(db, 'user'), options);
  }

  // ------------------------------------------------------------------ config and settings

  async getConfig() {
    const defs = await readDefinitions(this.db);
    return configOf(defs, this.today(defs));
  }

  async getSettings(): Promise<Settings> {
    const rows = [
      ...(await this.db.query<UserSettingRow & Record<string, string>>(
        'SELECT * FROM user_settings WHERE deleted_at IS NULL',
      )),
      ...(await this.db.query<DeviceSettingRow & Record<string, string>>('SELECT * FROM device_settings')),
    ];
    const stored = new Map(rows.map((r) => [r.key, JSON.parse(r.value) as unknown]));
    return Object.fromEntries(
      Object.entries(this.options.settingOptions).map(([key, values]) => {
        const value = stored.get(key);
        return [key, typeof value === 'string' && values.includes(value) ? value : (values[0] ?? '')];
      }),
    );
  }

  async saveSettings(changes: Settings) {
    checkSettings(changes, this.options.settingOptions);
    const now = this.stamp();
    const rows = this.rows(now);
    const statements: Statement[] = [];
    for (const [key, value] of Object.entries(changes)) {
      const setting = settingRow(rows, key, value);
      const changed = { value: setting.row.value, updated_at: now };
      if (setting.table === 'user_settings') {
        statements.push(await this.put('user_settings', setting.row, { ...changed, deleted_at: null }));
      } else {
        statements.push(await this.put('device_settings', setting.row, changed));
      }
    }
    await this.db.batch(statements);
    return this.getSettings();
  }

  // ------------------------------------------------------------------ days

  async getDays(range: { from?: string; to?: string } = {}) {
    const { from, to } = checkRange(range);
    const levels = await this.levelIndex();
    // One row per day, its values gathered by SQLite as JSON: reading a row out of SQLite WASM costs far more than
    // parsing it, so this is six times faster on five years than a row per value. A level comes out as its id (the
    // only text; its row holds no number), a yes/no as true or false, anything else as its number.
    const values = await this.db.query<{ day: string; vals: string; created_at: string; updated_at: string }>(
      `SELECT v.day, MIN(v.created_at) AS created_at, MAX(v.updated_at) AS updated_at,
         json_group_object(v.metric_id, CASE
           WHEN ver.type = 'level' THEN v.level_id
           WHEN v.value IS NULL THEN NULL
           WHEN ver.type = 'bool' THEN json(CASE WHEN v.value <> 0 THEN 'true' ELSE 'false' END)
           ELSE v.value END) AS vals
       FROM metric_values v JOIN metric_versions ver ON ver.id = v.version_id
       WHERE v.deleted_at IS NULL AND v.day >= ? AND v.day <= ?
       GROUP BY v.day`,
      [from, to],
    );
    const totals = await this.db.query<{
      metric_id: string;
      day: string;
      total: number;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT metric_id, day, SUM(amount) AS total, MIN(created_at) AS created_at, MAX(updated_at) AS updated_at
       FROM metric_increments WHERE deleted_at IS NULL AND day >= ? AND day <= ? GROUP BY metric_id, day`,
      [from, to],
    );
    const days = new Map<string, { values: Values; created: string; updated: string }>();
    const add = (day: string, metricId: string, value: Value, created: string, updated: string) => {
      const entry = days.get(day) ?? { values: {}, created, updated };
      entry.values[metricId] = value;
      if (created < entry.created) entry.created = created;
      if (updated > entry.updated) entry.updated = updated;
      days.set(day, entry);
    };
    for (const v of values) {
      const stored = JSON.parse(v.vals) as Record<string, number | boolean | string | null>;
      for (const [metricId, value] of Object.entries(stored)) {
        add(
          v.day,
          metricId,
          typeof value === 'string' ? (levels.get(value) ?? null) : value,
          v.created_at,
          v.updated_at,
        );
      }
    }
    for (const t of totals) add(t.day, t.metric_id, tidy(t.total), t.created_at, t.updated_at);
    return [...days.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([day, e]): Entry => ({
        day,
        values: e.values,
        createdAt: localStamp(new Date(e.created)),
        updatedAt: localStamp(new Date(e.updated)),
      }));
  }

  async saveDay(day: string, values: Values) {
    checkDay(day);
    const defs = await readDefinitions(this.db);
    checkMetricList(
      values,
      defs.metrics.map((m) => m.id),
    );
    // Checked as measured that day, every value before anything is written.
    const clean = defs.metrics.map((m) => {
      const shape = metricOf(defs, m, day);
      return { metric: m, shape, version: versionFor(defs, m.id, day), value: cleanValue(shape, values[m.id]) };
    });
    const now = this.stamp();
    const rows = this.rows(now);
    const stored = new Map(
      (
        await this.db.query<{
          id: string;
          value: number | null;
          level_id: string | null;
          version_id: string;
          deleted_at: string | null;
        }>('SELECT id, value, level_id, version_id, deleted_at FROM metric_values WHERE day = ?', [day])
      ).map((r) => [r.id, r]),
    );
    const taps = new Map(
      (
        await this.db.query<{ metric_id: string; total: number }>(
          `SELECT metric_id, SUM(amount) AS total FROM metric_increments
           WHERE day = ? AND deleted_at IS NULL GROUP BY metric_id`,
          [day],
        )
      ).map((r) => [r.metric_id, r]),
    );
    const statements: Statement[] = [];
    for (const { metric, shape, version, value } of clean) {
      if (version.input === 'increment') {
        const logged = taps.get(metric.id);
        if (value === null) {
          // A +1 metric can't be "left blank": blank takes its taps back, so the day has nothing logged.
          if (logged) statements.push(this.hideTaps(metric.id, day, now));
          continue;
        }
        // A hand correction is one more row, for the difference: taps from other devices are never overwritten.
        const amount = tidy(Number(value) - (logged?.total ?? 0));
        if (amount !== 0 || !logged) {
          statements.push(
            insert('metric_increments', rows.increment(metric.id, day, version.id, amount, { source: 'manual' })),
          );
        }
        continue;
      }
      const { number, levelId } = this.encode(defs, shape, value);
      const row = rows.value(metric.id, day, version.id, number, { level_id: levelId });
      const old = stored.get(row.id);
      if (number === null && levelId === null) {
        // A live row always holds a number or a level (ADR 0015): clearing a value deletes its row.
        if (old && old.deleted_at === null) {
          statements.push(update('metric_values', row.id, { updated_at: now, deleted_at: now }));
        }
      } else if (!old) {
        statements.push(insert('metric_values', row));
      } else if (
        old.deleted_at !== null ||
        old.value !== number ||
        old.level_id !== levelId ||
        old.version_id !== version.id
      ) {
        statements.push(
          update('metric_values', row.id, {
            value: number,
            level_id: levelId,
            version_id: version.id,
            source: 'manual',
            updated_at: now,
            deleted_at: null,
          }),
        );
      }
    }
    if (statements.length) await this.db.batch(statements);
    const [entry] = await this.getDays({ from: day, to: day });
    return entry ?? { day, values: {} };
  }

  async deleteDay(day: string) {
    checkDay(day);
    const now = this.stamp();
    await this.db.batch(
      ['metric_values', 'metric_increments'].map((table) => ({
        sql: `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE day = ? AND deleted_at IS NULL`,
        params: [now, now, day],
      })),
    );
  }

  // ------------------------------------------------------------------ events

  async listEvents(): Promise<TimelineEvent[]> {
    const events = await this.db.query<EventRow & Record<string, string>>(
      'SELECT * FROM events WHERE deleted_at IS NULL ORDER BY day, created_at, id',
    );
    const tags = await this.db.query<{
      event_id: string;
      id: string;
      key: string | null;
      name: string;
      position: number;
    }>(
      `SELECT et.event_id, t.id, t.key, t.name, t.position FROM event_tags et JOIN tags t ON t.id = et.tag_id
       WHERE et.deleted_at IS NULL AND t.deleted_at IS NULL`,
    );
    const byEvent = new Map<string, typeof tags>();
    for (const t of tags) byEvent.set(t.event_id, [...(byEvent.get(t.event_id) ?? []), t]);
    return events.map((e) => ({
      id: e.id,
      day: e.day,
      title: e.title,
      text: e.text,
      tags: inOrder(byEvent.get(e.id) ?? []).map((t) => tagKey(t as unknown as TagRow)),
      createdAt: localStamp(new Date(e.created_at)),
      updatedAt: localStamp(new Date(e.updated_at)),
    }));
  }

  async createEvent(draft: EventDraft) {
    const clean = cleanEvent(draft);
    const now = this.stamp();
    const rows = this.rows(now);
    const event = rows.event(clean.day, { title: clean.title, text: clean.text });
    const { statements, tagIds } = await this.tagsNamed(rows, clean.tags);
    statements.push(insert('events', event));
    for (const tagId of tagIds) statements.push(insert('event_tags', rows.eventTag(event.id, tagId)));
    await this.db.batch(statements);
    return this.event(event.id);
  }

  async updateEvent(id: string, draft: EventDraft) {
    await this.event(id);
    const clean = cleanEvent(draft);
    const now = this.stamp();
    const rows = this.rows(now);
    const { statements, tagIds } = await this.tagsNamed(rows, clean.tags);
    statements.push(update('events', id, { day: clean.day, title: clean.title, text: clean.text, updated_at: now }));
    const links = await this.db.query<EventTagRow & Record<string, string>>(
      'SELECT * FROM event_tags WHERE event_id = ?',
      [id],
    );
    const wanted = new Set(tagIds);
    for (const link of links) {
      if (link.deleted_at === null && !wanted.has(link.tag_id)) {
        statements.push(update('event_tags', link.id, { deleted_at: now, updated_at: now }));
      }
    }
    for (const tagId of tagIds) {
      const link = links.find((l) => l.tag_id === tagId);
      if (!link) statements.push(insert('event_tags', rows.eventTag(id, tagId)));
      else if (link.deleted_at !== null)
        statements.push(update('event_tags', link.id, { deleted_at: null, updated_at: now }));
    }
    await this.db.batch(statements);
    return this.event(id);
  }

  async deleteEvent(id: string) {
    await this.event(id);
    const now = this.stamp();
    await this.db.batch([update('events', id, { deleted_at: now, updated_at: now })]);
  }

  // ------------------------------------------------------------------ skipped values

  async listSkipped(): Promise<Skip[]> {
    return this.db.query<{ day: string; metric: string }>(
      `SELECT day, metric_id AS metric FROM day_marks
       WHERE mark = 'skipped' AND metric_id IS NOT NULL AND deleted_at IS NULL ORDER BY day, metric_id`,
    );
  }

  async skip(day: string, metrics: string[]) {
    checkDay(day);
    const defs = await readDefinitions(this.db);
    checkSkip(metrics, new Set(defs.metrics.filter((m) => versionFor(defs, m.id, day).required).map((m) => m.id)));
    const now = this.stamp();
    const rows = this.rows(now);
    const statements: Statement[] = [];
    for (const metricId of new Set(metrics)) {
      const mark = rows.mark(day, metricId, 'skipped');
      statements.push(await this.put('day_marks', mark, { mark: 'skipped', updated_at: now, deleted_at: null }));
    }
    await this.db.batch(statements);
    return this.listSkipped();
  }

  async unskip(day: string, metric: string) {
    checkDay(day);
    const now = this.stamp();
    await this.db.batch([
      {
        sql: `UPDATE day_marks SET deleted_at = ?, updated_at = ? WHERE id = ? AND mark = 'skipped' AND deleted_at IS NULL`,
        params: [now, now, derivedId('mark', metric, day)],
      },
    ]);
    return this.listSkipped();
  }

  // ------------------------------------------------------------------ helpers

  /** The time of a write, in UTC: always later than the one before, so rows written in turn keep their order. */
  private stamp(): Instant {
    const t = Math.max(Date.now(), this.last + 1);
    this.last = t;
    return new Date(t).toISOString();
  }

  private rows(now: Instant): RowMaker {
    return makeRows(this.info.profile_id, now);
  }

  /** Today under the user's day start. */
  private today(defs: Definitions) {
    const hour = defs.settings.get('dayStartsAtHour');
    return dayOf(new Date(), typeof hour === 'number' ? hour : 0);
  }

  /** The row inserted, or, when a row with its id is already there (even a deleted one), those columns changed. */
  private async put<K extends TableName>(table: K, row: Rows[K], changes: Partial<Rows[K]>): Promise<Statement> {
    const [found] = await this.db.query(`SELECT 1 AS found FROM ${table} WHERE id = ?`, [row.id]);
    return found ? update(table, row.id, changes) : insert(table, row);
  }

  private hideTaps(metricId: string, day: string, now: Instant): Statement {
    return {
      sql: 'UPDATE metric_increments SET deleted_at = ?, updated_at = ? WHERE metric_id = ? AND day = ? AND deleted_at IS NULL',
      params: [now, now, metricId, day],
    };
  }

  /** A value as its columns: a number (yes is 1, no is 0), or, for a level, only its id: its score is read through it. */
  private encode(defs: Definitions, m: Metric, value: Value): { number: number | null; levelId: string | null } {
    if (value === null) return { number: null, levelId: null };
    if (typeof value === 'boolean') return { number: value ? 1 : 0, levelId: null };
    if (m.type === 'level') {
      const level = (defs.levels.get(m.key) ?? [])[value];
      if (!level) throw new Error(m.label + ' has no level ' + value);
      return { number: null, levelId: level.id };
    }
    return { number: value, levelId: null };
  }

  /** Each live level's place among its metric's levels: the number the page stores for it. */
  private async levelIndex(): Promise<Map<string, number>> {
    const levels = await this.db.query<{ id: string; metric_id: string; position: number }>(
      'SELECT id, metric_id, position FROM metric_levels WHERE deleted_at IS NULL',
    );
    const byMetric = new Map<string, typeof levels>();
    for (const l of levels) byMetric.set(l.metric_id, [...(byMetric.get(l.metric_id) ?? []), l]);
    const index = new Map<string, number>();
    for (const list of byMetric.values()) inOrder(list).forEach((l, i) => index.set(l.id, i));
    return index;
  }

  /**
   * The tags named, as an event carries them: a built-in tag by its key, the user's own by its name. A name no tag
   * has yet becomes a new tag, at the end of the list.
   */
  private async tagsNamed(rows: RowMaker, names: string[]) {
    const tags = await this.db.query<TagRow & Record<string, string>>('SELECT * FROM tags WHERE deleted_at IS NULL');
    let last = Math.max(-1, ...tags.map((t) => t.position));
    const statements: Statement[] = [];
    const tagIds: string[] = [];
    for (const name of names) {
      let tag: TagRow | undefined =
        tags.find((t) => t.key === name) ?? tags.find((t) => t.key === null && t.name === name);
      if (!tag) {
        tag = rows.tag({ name, position: ++last });
        tags.push(tag as TagRow & Record<string, string>);
        statements.push(insert('tags', tag));
      }
      tagIds.push(tag.id);
    }
    return { statements, tagIds };
  }

  /** A live event, or "no such event". */
  private async event(id: string): Promise<TimelineEvent> {
    const event = (await this.listEvents()).find((e) => e.id === id);
    if (!event) throw new Error('no such event');
    return event;
  }
}
