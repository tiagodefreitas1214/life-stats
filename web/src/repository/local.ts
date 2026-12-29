// The Repository on the page's own SQLite database (ADR 0012), in the data model of schema version 5 (ADR 0013,
// 0015, 0018, 0021).
// It never knows which driver it has. Its rules are the fake's (rules.ts), held to by contract.test.ts.
//
// - Every save is one driver batch, so one transaction: it lands whole or not at all.
// - SQL enforces no link or uniqueness under PowerSync's client rules, so this class writes each row under the id
//   the model gives it (a derived id for a day's value, a mark, a setting, an event's tag) and reads before it
//   writes: an existing row is updated, never inserted twice. No upserts: PowerSync's views don't take them.
// - Deleting hides a row (deleted_at) and keeps it. Only an erase the user asked for, once its wait is over
//   (eraseDue, erase.ts), removes rows for good.
// - A value is checked against, and stored under, the version of its metric in force on its day (save.ts, the plan
//   the fake carries out too).
import type { SqlDriver, Statement } from '../db/driver';
import { openDatabase } from '../model/database';
import { derivedId } from '../model/ids';
import { inOrder } from '../model/positions';
import { makeRows, type RowMaker } from '../model/rows';
import { insert, update } from '../model/schema';
import { settingRow } from '../model/settings';
import { BUILT_IN_TAGS } from '../model/tags';
import type {
  CategoryRow,
  DatabaseInfoRow,
  DeviceSettingRow,
  Day,
  EraseRequestRow,
  MetricChangeRow,
  MetricChainRow,
  MetricRow,
  EventRow,
  EventTagRow,
  Instant,
  ListMetricRow,
  ListRow,
  LoggedDayRow,
  MetricIncrementRow,
  MetricValueRow,
  Origin,
  Rows,
  TableName,
  TagRow,
  UserSettingRow,
} from '../model/types';
import type { MetricDef } from '../metrics/defs';
import type { LoggedTap, LoggedValue } from '../metrics/reading';
import { metricToSave, readDefinitions, readMetric } from './definitions';
import { draftOf, planCreate, planDrop, planEdit, planMove, type Plan, type PlanContext } from './edit';
import { CATEGORY_LINKS, ERASABLE, ERASED, isDue, UNLINKED } from './erase';
import {
  categoryColumnOf,
  planCreateCategory,
  planEditCategory,
  planMoveCategory,
  planNewCategory,
  type CategoryDraft,
  type CategoryWrite,
} from './categories';
import { historyOf } from './history';
import type { RowWrite } from './rowset';
import {
  checkMetricCategory,
  EMPTY_SUMMARY,
  goingWith,
  planArchive,
  planArchiveCategory,
  planDeleteCategory,
  planDeleteMetric,
  planRestoreCategory,
  planRestoreMetric,
  type LifeWrite,
  type World,
} from './lifecycle';
import { planUndo } from './undo';
import {
  checkAnswers,
  checkDay,
  checkRange,
  checkSettings,
  checkSkip,
  checkSkipDays,
  inUseOn,
  cleanEvent,
  localStamp,
  LOG_LIST,
  logListOf,
  tagKey,
  userToday,
} from './rules';
import {
  listDefsOf,
  planCreateList,
  planEditList,
  planListDeleted,
  planMoveList,
  type ListDraft,
  type ListWorld,
  type ListWrite,
} from './lists';
import {
  planAnswer,
  planSameDay,
  planTap,
  planClear,
  planUndoClear,
  tidy,
  type Held,
  type RowChange,
  type SameDayChange,
} from './save';
import type {
  Answer,
  Cleared,
  DeleteSummary,
  DeletedCategory,
  DeletedMetric,
  EditChoices,
  EventDraft,
  LoggedDay,
  MetricDraft,
  PauseResult,
  PauseScope,
  Repository,
  Settings,
  Skip,
  TimelineEvent,
} from './types';
import { planPause, planResume, planUndoPause, type PausePlan } from './pauses';

export interface LocalOptions {
  /** The values each setting accepts, its default first (settings/options.ts). */
  settingOptions: Record<string, readonly string[]>;
  /** What an empty database is made as: 'new' for the page (the welcome screen), the user's by default (tests). */
  originIfNew?: Origin;
}

export class LocalRepository implements Repository {
  private last = 0;

  private constructor(
    private readonly db: SqlDriver,
    private readonly info: DatabaseInfoRow,
    private readonly options: LocalOptions,
  ) {}

  /** The repository on `db`; an empty database is made first, as `originIfNew` says (the user's by default). */
  static async open(db: SqlDriver, options: LocalOptions): Promise<LocalRepository> {
    return new LocalRepository(db, await openDatabase(db, options.originIfNew ?? 'user'), options);
  }

  async getOrigin(): Promise<Origin> {
    const [row] = await this.db.query<{ origin: Origin }>("SELECT origin FROM database_info WHERE id = 'database'");
    return row?.origin ?? this.info.origin;
  }

  /**
   * The first metric or event of a 'new' database makes it the user's (step 5.13b), in the same transaction as the
   * metric or the event: from then on nothing may replace it without asking.
   */
  private markedUser(now: Instant): Statement[] {
    return [
      {
        sql: "UPDATE database_info SET origin = 'user', updated_at = ? WHERE id = 'database' AND origin = 'new'",
        params: [now],
      },
    ];
  }

  // ------------------------------------------------------------------ definitions and settings

  getDefinitions() {
    return readDefinitions(this.db);
  }

  async getSettings(): Promise<Settings> {
    const rows = [
      ...(await this.db.query<UserSettingRow & Record<string, string>>(
        'SELECT * FROM user_settings WHERE deleted_at IS NULL',
      )),
      ...(await this.db.query<DeviceSettingRow & Record<string, string>>('SELECT * FROM device_settings')),
    ];
    const stored = new Map(rows.map((r) => [r.key, JSON.parse(r.value) as unknown]));
    return {
      ...Object.fromEntries(
        Object.entries(this.options.settingOptions).map(([key, values]) => {
          const value = stored.get(key);
          return [key, typeof value === 'string' && values.includes(value) ? value : (values[0] ?? '')];
        }),
      ),
      [LOG_LIST]: logListOf(stored.get(LOG_LIST), await this.liveLists()),
    };
  }

  /** The live lists' ids: what `logList` may name. */
  private async liveLists(): Promise<Set<string>> {
    const rows = await this.db.query<{ id: string }>('SELECT id FROM lists WHERE deleted_at IS NULL');
    return new Set(rows.map((r) => r.id));
  }

  async saveSettings(changes: Settings) {
    checkSettings(changes, this.options.settingOptions, await this.liveLists());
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

  async getLog(range: { from?: string; to?: string } = {}): Promise<LoggedDay[]> {
    const { from, to } = checkRange(range);
    // One row per day, its values gathered by SQLite as JSON: reading a row out of SQLite WASM costs far more than
    // parsing it, so this is several times faster on five years than a row per value. Taps come summed by version.
    type Grouped = { day: string; items: string; created_at: string; updated_at: string };
    const values = await this.db.query<Grouped>(
      `SELECT day, MIN(created_at) AS created_at, MAX(updated_at) AS updated_at,
         json_group_array(json_array(metric_id, value, level_id, version_id)) AS items
       FROM metric_values WHERE deleted_at IS NULL AND day >= ? AND day <= ? GROUP BY day`,
      [from, to],
    );
    const taps = await this.db.query<Grouped>(
      `SELECT day, MIN(created_at) AS created_at, MAX(updated_at) AS updated_at,
         json_group_array(json_array(metric_id, version_id, total)) AS items
       FROM (SELECT day, metric_id, version_id, SUM(amount) AS total,
               MIN(created_at) AS created_at, MAX(updated_at) AS updated_at
             FROM metric_increments WHERE deleted_at IS NULL AND day >= ? AND day <= ?
             GROUP BY day, metric_id, version_id)
       GROUP BY day`,
      [from, to],
    );
    const days = new Map<string, { day: LoggedDay; created: string; updated: string }>();
    const at = (g: Grouped) => {
      const found = days.get(g.day);
      if (!found) {
        const fresh = {
          day: { day: g.day, values: {}, taps: {} } as LoggedDay,
          created: g.created_at,
          updated: g.updated_at,
        };
        days.set(g.day, fresh);
        return fresh;
      }
      if (g.created_at < found.created) found.created = g.created_at;
      if (g.updated_at > found.updated) found.updated = g.updated_at;
      return found;
    };
    for (const g of values) {
      const { day } = at(g);
      for (const [metricId, value, levelId, versionId] of JSON.parse(g.items) as [
        string,
        number | null,
        string | null,
        string,
      ][]) {
        day.values[metricId] = { value, level_id: levelId, version_id: versionId } satisfies LoggedValue;
      }
    }
    for (const g of taps) {
      const { day } = at(g);
      for (const [metricId, versionId, total] of JSON.parse(g.items) as [string, string, number][]) {
        (day.taps[metricId] ??= []).push({ amount: tidy(total), version_id: versionId } satisfies LoggedTap);
      }
    }
    return [...days.values()]
      .sort((a, b) => (a.day.day < b.day.day ? -1 : 1))
      .map(({ day, created, updated }) => ({
        ...day,
        createdAt: localStamp(new Date(created)),
        updatedAt: localStamp(new Date(updated)),
      }));
  }

  async saveValues(day: string, answers: Record<string, Answer>) {
    checkDay(day);
    checkAnswers(answers);
    const defs = await readDefinitions(this.db);
    const ids = Object.keys(answers);
    const named = ids.map((id) => metricToSave(defs, id));
    const held = await this.held(day, ids);
    const now = this.stamp();
    const rows = this.rows(now);
    // Every answer is checked before anything is written; the writes are one batch, so one transaction.
    const changes = named.flatMap((def) =>
      planAnswer(def, day, held(def.metric.id), answers[def.metric.id]!, rows, now),
    );
    await this.writeDay(day, changes, now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved ?? null;
  }

  async tap(day: string, metricId: string) {
    checkDay(day);
    const def = metricToSave(await readDefinitions(this.db), metricId);
    const held = await this.held(day, [metricId]);
    const now = this.stamp();
    await this.writeDay(day, planTap(def, day, held(metricId), this.rows(now)), now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved!;
  }

  async clearValue(day: string, metricId: string) {
    checkDay(day);
    metricToSave(await readDefinitions(this.db), metricId);
    const held = await this.held(day, [metricId]);
    const at = this.stamp();
    const changes = planClear(held(metricId), at);
    await this.writeDay(day, changes, at);
    const [saved] = await this.getLog({ from: day, to: day });
    return { saved: saved ?? null, cleared: changes.length ? { day, metric: metricId, at } : null };
  }

  async undoClear(cleared: Cleared) {
    const { day, metric } = cleared;
    checkDay(day);
    const held = await this.held(day, [metric], true);
    const now = this.stamp();
    await this.writeDay(day, planUndoClear(held(metric), cleared.at, now), now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved!;
  }

  /** A day's planned rows written in one transaction, and with them the day's own row in `logged_days`. */
  private async writeDay(day: Day, changes: readonly RowChange[], now: Instant) {
    if (!changes.length) return;
    const today = await this.today();
    // Only today's can change (planSameDay): any other day needs nothing read for it.
    const live =
      day === today
        ? await this.db.query<{ id: string }>(
            `SELECT id FROM metric_values WHERE day = ? AND deleted_at IS NULL
             UNION ALL SELECT id FROM metric_increments WHERE day = ? AND deleted_at IS NULL`,
            [day, day],
          )
        : [];
    const [row] = await this.db.query<LoggedDayRow & Record<string, string>>('SELECT * FROM logged_days WHERE id = ?', [
      derivedId('logged_day', this.info.profile_id, day),
    ]);
    const known = { day, today, row: row ?? null, live: live.map((r) => r.id) };
    await this.db.batch([...changes, ...planSameDay(known, changes, this.rows(now), now)].map(statementOf));
  }

  /** Today as the user counts days (rules.ts), by the hour stored now. */
  private async today(): Promise<Day> {
    const [start] = await this.db.query<{ value: string }>(
      "SELECT value FROM user_settings WHERE key = 'dayStartsAtHour' AND deleted_at IS NULL",
    );
    return userToday(start && JSON.parse(start.value));
  }

  async getSameDayLogs(): Promise<Day[]> {
    const rows = await this.db.query<{ day: Day }>('SELECT day FROM logged_days WHERE deleted_at IS NULL ORDER BY day');
    return rows.map((r) => r.day);
  }

  /**
   * What `day` holds for each of `ids`: its value row (live or deleted) and its live taps, or with `deletedToo` every
   * tap, read in two queries.
   */
  private async held(day: string, ids: readonly string[], deletedToo = false): Promise<(id: string) => Held> {
    const marks = ids.map(() => '?').join(', ');
    const values = await this.db.query<MetricValueRow & Record<string, string>>(
      `SELECT * FROM metric_values WHERE day = ? AND metric_id IN (${marks})`,
      [day, ...ids],
    );
    const taps = await this.db.query<MetricIncrementRow & Record<string, string>>(
      `SELECT * FROM metric_increments WHERE day = ? ${deletedToo ? '' : 'AND deleted_at IS NULL '}AND metric_id IN (${marks})`,
      [day, ...ids],
    );
    return (id) => ({
      value: values.find((v) => v.metric_id === id) ?? null,
      taps: taps.filter((t) => t.metric_id === id),
    });
  }

  async deleteDay(day: string) {
    checkDay(day);
    const now = this.stamp();
    const set = { updated_at: now, deleted_at: now };
    const changes: RowChange[] = [];
    for (const table of ['metric_values', 'metric_increments'] as const) {
      const rows = await this.db.query<{ id: string }>(
        `SELECT id FROM ${table} WHERE day = ? AND deleted_at IS NULL
           AND metric_id IN (SELECT id FROM metrics WHERE deleted_at IS NULL AND state != 'archived')`,
        [day],
      );
      changes.push(...rows.map(({ id }): RowChange => ({ table, id, set })));
    }
    await this.writeDay(day, changes, now);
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
    await this.db.batch([...statements, ...this.markedUser(now)]);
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

  async restoreEvent(id: string) {
    const deleted = await this.db.query('SELECT id FROM events WHERE id = ? AND deleted_at IS NOT NULL', [id]);
    if (deleted.length) await this.db.batch([update('events', id, { deleted_at: null, updated_at: this.stamp() })]);
    return this.event(id);
  }

  // ------------------------------------------------------------------ skipped values

  async listSkipped(): Promise<Skip[]> {
    // The whole day's mark (no metric) first in its day: NULLs sort first in SQLite.
    return this.db.query<{ day: string; metric: string | null }>(
      `SELECT day, metric_id AS metric FROM day_marks
       WHERE mark = 'skipped' AND deleted_at IS NULL ORDER BY day, metric_id`,
    );
  }

  async skip(day: string, metrics: string[]) {
    checkDay(day);
    const defs = await readDefinitions(this.db);
    checkSkip(metrics, inUseOn(defs.metrics, day));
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
    return this.unmark(derivedId('mark', metric, day));
  }

  async skipDays(days: string[]) {
    checkSkipDays(days, await this.today());
    const now = this.stamp();
    const rows = this.rows(now);
    const statements: Statement[] = [];
    for (const day of new Set(days)) {
      const mark = rows.mark(day, null, 'skipped');
      statements.push(await this.put('day_marks', mark, { mark: 'skipped', updated_at: now, deleted_at: null }));
    }
    await this.db.batch(statements);
    return this.listSkipped();
  }

  async unskipDay(day: string) {
    checkDay(day);
    return this.unmark(derivedId('day_mark', this.info.profile_id, day));
  }

  /** A skip's mark taken back (deleted_at); answers with every skip. */
  private async unmark(id: string) {
    const now = this.stamp();
    await this.db.batch([
      {
        sql: `UPDATE day_marks SET deleted_at = ?, updated_at = ? WHERE id = ? AND mark = 'skipped' AND deleted_at IS NULL`,
        params: [now, now, id],
      },
    ]);
    return this.listSkipped();
  }

  // ------------------------------------------------------------------ metrics

  async createMetric(draft: MetricDraft) {
    const ctx = await this.context(null);
    const made = await this.newCategory(draft, ctx.now);
    const plan = planCreate(draft, ctx);
    await this.checkCategory(plan, draft);
    await this.db.batch([...made, ...plan.writes.map(writeOf), ...this.markedUser(ctx.now)]);
    return this.metric(plan.next.metric.id);
  }

  async editMetric(id: string, draft: MetricDraft, choices: EditChoices) {
    const ctx = await this.context(id);
    const made = await this.newCategory(draft, ctx.now);
    const plan = planEdit(await this.metric(id), draft, choices, ctx);
    await this.checkCategory(plan, draft);
    return this.carryOut(id, plan, false, [], made);
  }

  // ------------------------------------------------------------------ categories (step 5.9a)

  async createCategory(draft: CategoryDraft) {
    const { row, writes } = planCreateCategory(draft, await this.categories(), this.rows(this.stamp()));
    await this.db.batch(writes.map(writeOf));
    return this.category(row.id);
  }

  async editCategory(id: string, draft: CategoryDraft) {
    const writes = planEditCategory(await this.category(id, true), draft, await this.categories(), this.stamp());
    if (writes.length) await this.db.batch(writes.map(writeOf));
    return this.category(id);
  }

  async moveCategory(id: string, before: string | null) {
    const writes = planMoveCategory(await this.categories(), id, before, this.stamp());
    if (writes.length) await this.db.batch(writes.map(writeOf));
  }

  async setCategoryArchived(id: string, archived: boolean) {
    await this.carryOutLife(planArchiveCategory(await this.world(), id, archived));
    return this.category(id);
  }

  async deleteCategory(id: string, typedName?: string): Promise<DeletedCategory> {
    await this.carryOutLife(planDeleteCategory(await this.world(), id, typedName));
    const found = (await this.getDefinitions()).deletedCategories.find((c) => c.category.id === id);
    if (!found) throw new Error('no such deleted category');
    return found;
  }

  async restoreCategory(id: string) {
    await this.carryOutLife(planRestoreCategory(await this.world(), id));
    return this.category(id);
  }

  // ------------------------------------------------------------------ pauses (step 5.11a)

  async pause(scope: PauseScope, from: Day, to: Day | null) {
    return this.carryOutPause(planPause(await this.world(), scope, from, to));
  }

  async resume(scope: PauseScope) {
    return this.carryOutPause(planResume(await this.world(), scope));
  }

  async undoPause(done: PauseResult) {
    return this.carryOutPause(planUndoPause(await this.world(), done));
  }

  /** A pause plan's rows, in one batch: one transaction. */
  private async carryOutPause({ writes, result }: PausePlan): Promise<PauseResult> {
    if (writes.length) await this.db.batch(writes.map(writeOf));
    return result;
  }

  // ------------------------------------------------------------------ lists (step 5.9c)

  async createList(draft: ListDraft) {
    const { row, writes } = planCreateList(draft, await this.listWorld(), this.rows(this.stamp()));
    await this.db.batch(writes.map(writeOf));
    return this.listDef(row.id);
  }

  async editList(id: string, draft: ListDraft) {
    const now = this.stamp();
    const writes = planEditList(id, draft, await this.listWorld(), this.rows(now), now);
    if (writes.length) await this.db.batch(writes.map(writeOf));
    return this.listDef(id);
  }

  async moveList(id: string, before: string | null) {
    const writes = planMoveList(await this.listWorld(), id, before, this.stamp());
    if (writes.length) await this.db.batch(writes.map(writeOf));
  }

  async setListDeleted(id: string, deleted: boolean) {
    const writes = planListDeleted(await this.listWorld(), id, deleted, this.stamp());
    if (writes.length) await this.db.batch(writes.map(writeOf));
  }

  /** What a list's plan reads: every list, place and metric, deleted ones too. */
  private async listWorld(): Promise<ListWorld> {
    const [lists, places, metrics] = await Promise.all([
      this.db.query<ListRow & Record<string, string>>('SELECT * FROM lists'),
      this.db.query<ListMetricRow & Record<string, string>>('SELECT * FROM list_metrics'),
      this.db.query<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM metrics'),
    ]);
    return { lists, places, metrics };
  }

  private async listDef(id: string) {
    const found = listDefsOf(await this.listWorld()).find((l) => l.list.id === id);
    if (!found) throw new Error('no such list');
    return found;
  }

  /** Every category row, deleted ones too. */
  private async categories(): Promise<CategoryRow[]> {
    return this.db.query<CategoryRow & Record<string, string>>('SELECT * FROM categories');
  }

  /** A live category (or a deleted one too); else "no such category". */
  private async category(id: string, deleted = false): Promise<CategoryRow> {
    const found = (await this.categories()).find((c) => c.id === id && (deleted || c.deleted_at === null));
    if (!found) throw new Error('no such category');
    return found;
  }

  /** The category a create or an edit puts the metric in: live, and not archived for one in use. */
  private async checkCategory(plan: Plan, draft: MetricDraft) {
    const m = plan.next.metric;
    checkMetricCategory(
      m.id,
      m.category_id,
      m.state === 'active',
      await this.categories(),
      draft.newCategory?.id ?? null,
    );
  }

  /** The statements of the category a metric's draft makes on screen 4, if any. */
  private async newCategory(draft: MetricDraft, now: Instant): Promise<Statement[]> {
    return planNewCategory(draft, await this.categories(), this.rows(now)).map(writeOf);
  }

  async moveMetric(id: string, before: string | null, toCategory?: string | null) {
    if (toCategory === undefined) {
      const metrics = await this.db.query<MetricRow & Record<string, string>>('SELECT * FROM metrics');
      const writes = planMove(metrics, id, before, this.stamp());
      if (writes.length) await this.db.batch(writes.map(writeOf));
      return;
    }
    const def = await this.metric(id);
    const plan = planDrop(def, before, categoryColumnOf(await this.categories(), toCategory), await this.context(id));
    await this.checkCategory(plan, draftOf(def));
    if (plan.writes.length) await this.db.batch(plan.writes.map(writeOf));
  }

  async getHistory(id: string) {
    await this.metric(id);
    return historyOf(await this.changes(id));
  }

  async getEditContext(id: string) {
    await this.metric(id);
    const { history, hasValues } = await this.context(id);
    return { history: [...history], hasValues };
  }

  async undoChange(changeId: string) {
    const [found] = await this.db.query<{ metric_id: string }>('SELECT metric_id FROM metric_changes WHERE id = ?', [
      changeId,
    ]);
    if (!found) throw new Error('no such change');
    const plan = planUndo(await this.metric(found.metric_id), changeId, await this.context(found.metric_id));
    return this.carryOut(found.metric_id, plan);
  }

  async setArchived(id: string, archived: boolean) {
    await this.carryOutLife(planArchive(await this.world(), id, archived));
    return this.metric(id);
  }

  async deleteSummary(target: { metric: string } | { category: string }): Promise<DeleteSummary> {
    const w = await this.world();
    const going = goingWith(w, target);
    const ids = going.map((d) => d.metric.id);
    if (!ids.length) return { ...EMPTY_SUMMARY, names: [] };
    const marks = ids.map(() => '?').join(', ');
    const live = `WHERE metric_id IN (${marks}) AND deleted_at IS NULL`;
    const [row] = await this.db.query<Record<string, number>>(
      `SELECT (SELECT COUNT(*) FROM metric_values ${live}) AS logged,
              (SELECT COUNT(*) FROM metric_increments ${live}) AS taps,
              (SELECT COUNT(*) FROM (SELECT day FROM metric_values ${live}
                                     UNION SELECT day FROM metric_increments ${live})) AS days,
              (SELECT COUNT(DISTINCT m.list_id) FROM list_metrics m JOIN lists l ON l.id = m.list_id
                 WHERE m.metric_id IN (${marks}) AND m.deleted_at IS NULL AND l.deleted_at IS NULL) AS lists,
              (SELECT COUNT(*) FROM metric_chains WHERE deleted_at IS NULL
                 AND (metric_id IN (${marks}) OR after_metric_id IN (${marks}))) AS chains`,
      [...ids, ...ids, ...ids, ...ids, ...ids, ...ids, ...ids],
    );
    const n = (key: string) => Number(row?.[key] ?? 0);
    return {
      metrics: ids.length,
      names: going.map((d) => d.metric.name),
      values: n('logged'),
      taps: n('taps'),
      days: n('days'),
      lists: n('lists'),
      chains: n('chains'),
      nothingLogged: !ids.some((id) => w.logged.has(id)),
    };
  }

  async deleteMetric(id: string, typedName?: string): Promise<DeletedMetric> {
    await this.carryOutLife(planDeleteMetric(await this.world(), id, typedName));
    return this.deletedOf(id);
  }

  async restoreMetric(id: string) {
    await this.carryOutLife(planRestoreMetric(await this.world(), id));
    return this.metric(id);
  }

  // ------------------------------------------------------------------ erase (step 5.6b)

  async eraseDue(now = new Date()): Promise<string[]> {
    const due = (await this.requests(null)).filter((r) => isDue(r, now));
    if (!due.length) return [];
    const stamp = this.stamp();
    const statements: Statement[] = [];
    const erased: string[] = [];
    for (const r of due) {
      const id = r.target_id ?? '';
      if (r.target === 'category') {
        const erasing = await this.erasingCategory(r, id, stamp);
        statements.push(...erasing.statements);
        if (erasing.erased && !erased.includes(id)) erased.push(id);
        continue;
      }
      const [metric] = await this.db.query<MetricRow & Record<string, string>>('SELECT * FROM metrics WHERE id = ?', [
        id,
      ]);
      if (metric?.deleted_at === null) {
        // Brought back since (on another device, once synced): the request is cancelled, nothing goes.
        statements.push(update('erase_requests', r.id, { cancelled_at: stamp, updated_at: stamp }));
        continue;
      }
      if (!erased.includes(id)) {
        erased.push(id);
        statements.push(
          ...ERASED.map((l) => ({ sql: `DELETE FROM ${l.table} WHERE ${l.column} = ?`, params: [id] })),
          ...UNLINKED.map((c) => {
            const [table, column] = c.split('.') as [string, string];
            return {
              sql: `UPDATE ${table} SET ${column} = NULL, updated_at = ? WHERE ${column} = ?`,
              params: [stamp, id],
            };
          }),
          { sql: 'DELETE FROM metrics WHERE id = ?', params: [id] },
        );
      }
      statements.push(update('erase_requests', r.id, { done_at: stamp, updated_at: stamp }));
    }
    await this.db.batch(statements);
    return erased;
  }

  /**
   * A due category erase: cancelled when the category is live again; else the request is marked done, every link to
   * the category is cleared (a metric that named it comes back in "Other") and its row goes.
   */
  private async erasingCategory(
    r: EraseRequestRow,
    id: string,
    stamp: Instant,
  ): Promise<{ statements: Statement[]; erased: boolean }> {
    const [row] = await this.db.query<CategoryRow & Record<string, string>>('SELECT * FROM categories WHERE id = ?', [
      id,
    ]);
    if (row?.deleted_at === null) {
      return {
        statements: [update('erase_requests', r.id, { cancelled_at: stamp, updated_at: stamp })],
        erased: false,
      };
    }
    return {
      erased: true,
      statements: [
        update('erase_requests', r.id, { done_at: stamp, updated_at: stamp }),
        ...CATEGORY_LINKS.map((l) => ({
          sql: `UPDATE ${l.table} SET ${l.column} = NULL, updated_at = ? WHERE ${l.column} = ?`,
          params: [stamp, id],
        })),
        { sql: 'DELETE FROM categories WHERE id = ?', params: [id] },
      ],
    };
  }

  /** A metric's erase requests, every one ever made (null: every request this version carries out). */
  private async requests(id: string | null): Promise<EraseRequestRow[]> {
    const rows = await this.db.query<EraseRequestRow & Record<string, string>>(
      id === null
        ? `SELECT * FROM erase_requests WHERE target IN (${ERASABLE.map(() => '?').join(', ')})`
        : "SELECT * FROM erase_requests WHERE target = 'metric' AND target_id = ?",
      id === null ? [...ERASABLE] : [id],
    );
    return rows;
  }

  /** What the lifecycle planners read: every metric, category and erase request, and which metrics were ever logged. */
  private async world(): Promise<World> {
    const defs = await this.getDefinitions();
    const logged = await this.db.query<{ metric_id: string }>(
      'SELECT metric_id FROM metric_values UNION SELECT metric_id FROM metric_increments',
    );
    return {
      defs: [...defs.metrics, ...defs.deleted.map((d) => d.def)],
      categories: await this.categories(),
      requests: await this.requests(null),
      logged: new Set(logged.map((r) => r.metric_id)),
      ctx: await this.context(null),
    };
  }

  /** A lifecycle plan's rows, in one batch: one transaction. */
  private async carryOutLife(writes: readonly LifeWrite[]) {
    if (writes.length) await this.db.batch(writes.map(writeOf));
  }

  /** A deleted metric as the definitions list it, with when its erase is due. */
  private async deletedOf(id: string): Promise<DeletedMetric> {
    const found = (await this.getDefinitions()).deleted.find((d) => d.def.metric.id === id);
    if (!found) throw new Error('no such deleted metric');
    return found;
  }

  /** A live metric, archived or not (or a deleted one too), with every row it ever had; else "no such metric". */
  private async metric(id: string, deleted = false): Promise<MetricDef> {
    const def = await readMetric(this.db, id, deleted);
    if (!def) throw new Error('no such metric');
    return def;
  }

  private async changes(id: string) {
    return this.db.query<MetricChangeRow & Record<string, string>>('SELECT * FROM metric_changes WHERE metric_id = ?', [
      id,
    ]);
  }

  /** What a plan needs to know besides the metric: one time for every row it writes. */
  private async context(id: string | null): Promise<PlanContext> {
    const metrics = await this.db.query<MetricRow & Record<string, string>>('SELECT * FROM metrics');
    const chains = await this.db.query<MetricChainRow & Record<string, string>>(
      'SELECT * FROM metric_chains WHERE deleted_at IS NULL',
    );
    const history = id ? await this.changes(id) : [];
    const logged = id
      ? await this.db.query(
          `SELECT 1 FROM metric_values WHERE metric_id = ? AND deleted_at IS NULL
           UNION ALL SELECT 1 FROM metric_increments WHERE metric_id = ? AND deleted_at IS NULL LIMIT 1`,
          [id, id],
        )
      : [];
    return {
      today: await this.today(),
      now: this.stamp(),
      profileId: this.info.profile_id,
      deviceId: this.info.device_id,
      metrics,
      chains,
      history,
      hasValues: logged.length > 0,
    };
  }

  /** A plan's rows written in one batch, so one transaction (with `first` before them); then the metric as stored. */
  private async carryOut(id: string, plan: Plan, deleted = false, more: Statement[] = [], first: Statement[] = []) {
    if (plan.writes.length) await this.db.batch([...first, ...plan.writes.map(writeOf), ...more]);
    return this.metric(id, deleted);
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

  /** The row inserted, or, when a row with its id is already there (even a deleted one), those columns changed. */
  private async put<K extends TableName>(table: K, row: Rows[K], changes: Partial<Rows[K]>): Promise<Statement> {
    const [found] = await this.db.query(`SELECT 1 AS found FROM ${table} WHERE id = ?`, [row.id]);
    return found ? update(table, row.id, changes) : insert(table, row);
  }

  /**
   * The tags named, as an event carries them: a built-in tag by its key, the user's own by its name. One no row has yet
   * gets its row here: a built-in tag in its place, with an id from its key, so two devices make the same one; any
   * other as a tag of the user's own, at the end of the list.
   */
  private async tagsNamed(rows: RowMaker, names: string[]) {
    const tags = await this.db.query<TagRow & Record<string, string>>('SELECT * FROM tags WHERE deleted_at IS NULL');
    let last = Math.max(BUILT_IN_TAGS.length - 1, ...tags.map((t) => t.position));
    const statements: Statement[] = [];
    const tagIds: string[] = [];
    for (const name of names) {
      let tag: TagRow | undefined =
        tags.find((t) => t.key === name) ?? tags.find((t) => t.key === null && t.name === name);
      if (!tag) {
        const place = BUILT_IN_TAGS.findIndex(([key]) => key === name);
        const builtIn = BUILT_IN_TAGS[place];
        tag = builtIn
          ? rows.tag({
              id: derivedId('tag', this.info.profile_id, name),
              key: name,
              name: builtIn[1],
              position: place,
            })
          : rows.tag({ name, position: ++last });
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

/** One planned row of a metric's, a category's or a lifecycle change as SQL. */
function writeOf(w: RowWrite | CategoryWrite | ListWrite): Statement {
  return 'insert' in w ? insert(w.table, w.insert as never) : update(w.table, w.id, w.set as never);
}

/** One planned change of save.ts as SQL. */
function statementOf(c: RowChange | SameDayChange): Statement {
  return 'insert' in c ? insert(c.table, c.insert as never) : update(c.table, c.id, c.set as never);
}
