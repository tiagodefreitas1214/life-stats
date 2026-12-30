// A Repository that keeps everything in memory: the fake for tests, and the demo shown beside a database this version
// can't read (memoryDemo.ts), which must not be written to. It holds the data model's rows for the metrics and
// what was logged, and saves a day and changes a metric with the same plans as LocalRepository (save.ts, edit.ts,
// undo.ts), checked by the same rules (rules.ts); the contract tests in contract.test.ts hold both to them, and check
// its rows with checkRows.
import type { Row } from '../db/driver';
import type { MetricDef } from '../metrics/defs';
import { newId } from '../model/ids';
import { inOrder } from '../model/positions';
import { makeRows } from '../model/rows';
import { TABLE_NAMES } from '../model/schema';
import type {
  CategoryRow,
  Day,
  EraseRequestRow,
  EventRow,
  EventTagRow,
  GoalChangeRow,
  GoalEntryRow,
  GoalItemRow,
  MetricChangeRow,
  LoggedDayRow,
  MetricIncrementRow,
  MetricValueRow,
  Origin,
  TableName,
  YearGoalRow,
} from '../model/types';
import {
  categoryColumnOf,
  planCreateCategory,
  planEditCategory,
  planMoveCategory,
  planNewCategory,
  type CategoryDraft,
} from './categories';
import { definitionsOf, metricToSave } from './definitions';
import { draftOf, planCreate, planDrop, planEdit, planMove, type Plan, type PlanContext } from './edit';
import { isDue, whatGoes } from './erase';
import { eventOf, planCreateEvent, planEditEvent, timelineOf, type EventWorld } from './events';
import { historyOf } from './history';
import {
  listDefsOf,
  planCreateList,
  planEditList,
  planListDeleted,
  planMoveList,
  type ListDraft,
  type ListWorld,
} from './lists';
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
  type World,
} from './lifecycle';
import { planUndo } from './undo';
import {
  bySkip,
  checkAnswers,
  checkDay,
  checkRange,
  checkSettings,
  checkSkip,
  checkSkipDays,
  inUseOn,
  localStamp,
  LOG_LIST,
  logListOf,
  userToday,
} from './rules';
import { planAnswer, planClear, planSameDay, planTap, planUndoClear, tidy, type Held, type RowChange } from './save';
import { planCreateTag, planDeleteTag, planEditTag, planRestoreTag, type TagDraft } from './tags';
import type {
  Answer,
  Cleared,
  DeleteSummary,
  DeletedCategory,
  DeletedMetric,
  EditChoices,
  EventChoice,
  EventDraft,
  GoalDone,
  GoalEntryDraft,
  GoalTick,
  GoalTotal,
  LoggedDay,
  MetricDraft,
  PauseResult,
  PauseScope,
  Repository,
  Settings,
  Skip,
  TotalUndo,
  YearGoalAgain,
  YearGoalDraft,
  YearGoalStep,
} from './types';
import { planPause, planResume, planUndoPause, type PausePlan } from './pauses';
import { applyTo, type AnyWrite } from './writes';
import { yearGoalHistoryOf } from './yearGoalHistory';
import { goalIn, planCreateYearGoal, yearGoalOf, yearGoalsOf, type YearGoalWorld } from './yearGoals';
import { planRepeatYearGoal } from './yearGoalEnds';
import { planDeleteAnyEvent, planRestoreAnyEvent, planSettle } from './yearGoalEvents';
import { effectOfStep, goalOf, planSee, planStep, totalUndo } from './yearGoalWriting';

/** The rows that describe the metrics: what definitionsOf reads. */
export type DefinitionRows = Omit<Parameters<typeof definitionsOf>[0], 'eraseRequests'>;

/** Those rows, open to change. */
type HeldRows = { -readonly [K in keyof DefinitionRows]: DefinitionRows[K][number][] };

export interface MemoryData {
  definitions: DefinitionRows;
  /** The saved settings; their keys are the settings there are. */
  settings: Settings;
  /** The values each setting accepts. */
  settingOptions: Record<string, readonly string[]>;
  /** The profile every row is stamped with. */
  profileId: string;
  /** The device its history says it was made on; a new one when left out. */
  deviceId?: string;
  values?: MetricValueRow[];
  increments?: MetricIncrementRow[];
  /** The days on which something was logged that same day, and the metrics' history. */
  sameDay?: LoggedDayRow[];
  changes?: MetricChangeRow[];
  events?: EventRow[];
  eventTags?: EventTagRow[];
  /** The year goals with what is written in them, and their history. */
  yearGoals?: YearGoalRow[];
  goalEntries?: GoalEntryRow[];
  goalItems?: GoalItemRow[];
  goalChanges?: GoalChangeRow[];
  skipped?: Skip[];
  /** Whose data it is; the user's by default. */
  origin?: Origin;
}

export class MemoryRepository implements Repository {
  private readonly definitions: HeldRows;
  private settings: Settings;
  private readonly options: Record<string, readonly string[]>;
  private readonly profileId: string;
  private readonly deviceId: string;
  private readonly changes: MetricChangeRow[];
  private readonly values: MetricValueRow[];
  private readonly increments: MetricIncrementRow[];
  private readonly sameDay: LoggedDayRow[];
  private readonly events: EventRow[];
  private readonly eventTags: EventTagRow[];
  private readonly yearGoals: YearGoalRow[];
  private readonly goalEntries: GoalEntryRow[];
  private readonly goalItems: GoalItemRow[];
  private readonly goalChanges: GoalChangeRow[];
  private skipped: Skip[];
  private readonly eraseRequests: EraseRequestRow[] = [];
  private last = 0;
  private origin: Origin;

  constructor(data: MemoryData) {
    this.origin = data.origin ?? 'user';
    this.definitions = structuredClone(data.definitions) as HeldRows;
    this.settings = { ...data.settings };
    this.options = data.settingOptions;
    this.profileId = data.profileId;
    this.deviceId = data.deviceId ?? newId();
    this.values = structuredClone(data.values ?? []);
    this.increments = structuredClone(data.increments ?? []);
    this.sameDay = structuredClone(data.sameDay ?? []);
    this.changes = structuredClone(data.changes ?? []);
    this.events = structuredClone(data.events ?? []);
    this.eventTags = structuredClone(data.eventTags ?? []);
    this.yearGoals = structuredClone(data.yearGoals ?? []);
    this.goalEntries = structuredClone(data.goalEntries ?? []);
    this.goalItems = structuredClone(data.goalItems ?? []);
    this.goalChanges = structuredClone(data.goalChanges ?? []);
    this.skipped = structuredClone(data.skipped ?? []);
  }

  async getOrigin() {
    return this.origin;
  }

  /** The first metric, event, tag or year goal of a 'new' database makes it the user's (step 5.13b). */
  private markUser() {
    if (this.origin === 'new') this.origin = 'user';
  }

  async getDefinitions() {
    return definitionsOf({ ...structuredClone(this.definitions), eraseRequests: structuredClone(this.eraseRequests) });
  }

  async getSettings(): Promise<Settings> {
    return { ...this.settings, [LOG_LIST]: logListOf(this.settings[LOG_LIST], this.liveLists()) };
  }

  async saveSettings(changes: Settings) {
    checkSettings(changes, this.options, this.liveLists());
    this.settings = { ...this.settings, ...changes };
    return this.getSettings();
  }

  /** The live lists' ids: what `logList` may name. */
  private liveLists(): Set<string> {
    return new Set(this.definitions.lists.filter((l) => l.deleted_at === null).map((l) => l.id));
  }

  async getLog(range: { from?: string; to?: string } = {}) {
    const { from, to } = checkRange(range);
    const days = new Map<string, { day: LoggedDay; created: string; updated: string }>();
    const at = (row: { day: string; created_at: string; updated_at: string }) => {
      const found = days.get(row.day) ?? {
        day: { day: row.day, values: {}, taps: {} },
        created: row.created_at,
        updated: row.updated_at,
      };
      if (row.created_at < found.created) found.created = row.created_at;
      if (row.updated_at > found.updated) found.updated = row.updated_at;
      days.set(row.day, found);
      return found.day;
    };
    const inRange = (r: { day: string; deleted_at: string | null }) =>
      r.deleted_at === null && r.day >= from && r.day <= to;
    for (const v of this.values.filter(inRange)) {
      at(v).values[v.metric_id] = { value: v.value, level_id: v.level_id, version_id: v.version_id };
    }
    for (const t of this.increments.filter(inRange)) {
      const taps = (at(t).taps[t.metric_id] ??= []);
      const same = taps.find((x) => x.version_id === t.version_id);
      if (same) same.amount = tidy(same.amount + t.amount);
      else taps.push({ amount: t.amount, version_id: t.version_id });
    }
    return [...days.values()]
      .sort((a, b) => (a.day.day < b.day.day ? -1 : 1))
      .map(({ day, created, updated }) => ({
        ...structuredClone(day),
        createdAt: localStamp(new Date(created)),
        updatedAt: localStamp(new Date(updated)),
      }));
  }

  async saveValues(day: string, answers: Record<string, Answer>) {
    checkDay(day);
    checkAnswers(answers);
    const defs = await this.getDefinitions();
    const now = this.stamp();
    const rows = makeRows(this.profileId, now);
    // Planned whole before anything changes: a refused answer leaves the day as it was.
    const changes: RowChange[] = Object.keys(answers).flatMap((id) =>
      planAnswer(metricToSave(defs, id), day, this.held(day, id), answers[id]!, rows, now),
    );
    this.applyDay(day, changes, now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved ?? null;
  }

  async tap(day: string, metricId: string) {
    checkDay(day);
    const def = metricToSave(await this.getDefinitions(), metricId);
    const now = this.stamp();
    this.applyDay(day, planTap(def, day, this.held(day, metricId), makeRows(this.profileId, now)), now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved!;
  }

  async clearValue(day: string, metricId: string) {
    checkDay(day);
    metricToSave(await this.getDefinitions(), metricId);
    const at = this.stamp();
    const changes = planClear(this.held(day, metricId), at);
    this.applyDay(day, changes, at);
    const [saved] = await this.getLog({ from: day, to: day });
    return { saved: saved ?? null, cleared: changes.length ? { day, metric: metricId, at } : null };
  }

  async undoClear(cleared: Cleared) {
    const { day, metric } = cleared;
    checkDay(day);
    const now = this.stamp();
    this.applyDay(day, planUndoClear(this.held(day, metric, true), cleared.at, now), now);
    const [saved] = await this.getLog({ from: day, to: day });
    return saved!;
  }

  /** What `day` holds for one metric: its value row (live or deleted) and its live taps, or with `deletedToo` all. */
  private held(day: string, id: string, deletedToo = false): Held {
    return {
      value: this.values.find((v) => v.metric_id === id && v.day === day) ?? null,
      taps: this.increments.filter((t) => t.metric_id === id && t.day === day && (deletedToo || t.deleted_at === null)),
    };
  }

  /** Planned day rows written, in order, and with them the day's own row in `logged_days`. */
  private applyDay(day: string, changes: readonly RowChange[], now: string) {
    const live = [...this.values, ...this.increments].filter((r) => r.day === day && r.deleted_at === null);
    const row = this.sameDay.find((r) => r.day === day) ?? null;
    const known = { day, today: this.today(), row, live: live.map((r) => r.id) };
    this.apply([...changes, ...planSameDay(known, changes, makeRows(this.profileId, now), now)]);
  }

  /** Today as the user counts days. */
  private today(): Day {
    const start = this.definitions.settings.find((s) => s.key === 'dayStartsAtHour' && s.deleted_at === null);
    return userToday(start && JSON.parse(start.value));
  }

  async getSameDayLogs() {
    return this.sameDay
      .filter((r) => r.deleted_at === null)
      .map((r) => r.day)
      .sort();
  }

  async deleteDay(day: string) {
    checkDay(day);
    const now = this.stamp();
    // As the Log shows it: an archived or deleted metric's values stay.
    const inUse = new Set(
      this.definitions.metrics.filter((m) => m.deleted_at === null && m.state !== 'archived').map((m) => m.id),
    );
    const set = { updated_at: now, deleted_at: now };
    const going = (r: { day: string; deleted_at: string | null; metric_id: string }) =>
      r.day === day && r.deleted_at === null && inUse.has(r.metric_id);
    const changes: RowChange[] = [
      ...this.values.filter(going).map(({ id }): RowChange => ({ table: 'metric_values', id, set })),
      ...this.increments.filter(going).map(({ id }): RowChange => ({ table: 'metric_increments', id, set })),
    ];
    this.applyDay(day, changes, now);
  }

  // ------------------------------------------------------------------ events and tags

  /** What an event's or a tag's plan reads. */
  private timeline(): EventWorld {
    return { events: this.events, tags: this.definitions.tags, links: this.eventTags };
  }

  async listEvents() {
    return timelineOf(this.timeline());
  }

  async createEvent(draft: EventDraft) {
    const now = this.stamp();
    const { id, writes } = planCreateEvent(draft, this.timeline(), makeRows(this.profileId, now), now);
    this.apply(writes);
    this.markUser();
    return eventOf(this.timeline(), id);
  }

  async updateEvent(id: string, draft: EventDraft) {
    const now = this.stamp();
    this.apply(planEditEvent(id, draft, this.timeline(), makeRows(this.profileId, now), now));
    return eventOf(this.timeline(), id);
  }

  async deleteEvent(id: string) {
    this.apply(planDeleteAnyEvent(id, this.goalWorld()));
  }

  async restoreEvent(id: string) {
    this.apply(planRestoreAnyEvent(id, this.goalWorld()));
    return eventOf(this.timeline(), id);
  }

  async createTag(draft: TagDraft) {
    const { row, writes } = planCreateTag(draft, this.timeline(), makeRows(this.profileId, this.stamp()));
    this.apply(writes);
    this.markUser();
    return this.tag(row.id);
  }

  async editTag(id: string, draft: TagDraft) {
    this.apply(planEditTag(id, draft, this.timeline(), this.stamp()));
    return this.tag(id);
  }

  async deleteTag(id: string) {
    this.apply(planDeleteTag(id, this.timeline(), this.stamp()));
  }

  async restoreTag(id: string) {
    this.apply(planRestoreTag(id, this.timeline(), this.stamp()));
    return this.tag(id);
  }

  /** A tag's row, a copy. */
  private tag(id: string) {
    return structuredClone(this.definitions.tags.find((t) => t.id === id)!);
  }

  // ------------------------------------------------------------------ year goals

  /** What a goal's plan reads. */
  private goalWorld(): YearGoalWorld {
    return {
      ...this.timeline(),
      goals: this.yearGoals,
      entries: this.goalEntries,
      items: this.goalItems,
      changes: this.goalChanges,
      requests: this.eraseRequests,
      today: this.today(),
      now: this.stamp(),
      profileId: this.profileId,
      deviceId: this.deviceId,
    };
  }

  async getYearGoals() {
    return yearGoalsOf(this.goalWorld());
  }

  async createYearGoal(draft: YearGoalDraft) {
    const { writes, next } = planCreateYearGoal(draft, this.goalWorld());
    this.apply(writes);
    this.markUser();
    return this.yearGoal(next.goal.id);
  }

  async editYearGoal(id: string, draft: YearGoalDraft) {
    return this.goalStep({ do: 'edit', draft }, id);
  }

  async getYearGoalHistory(id: string) {
    goalIn(this.goalWorld(), id);
    return yearGoalHistoryOf(this.goalChanges, id);
  }

  /** A step of a goal: `goalId`, or the one its entry or item belongs to. */
  private goalStep(step: YearGoalStep, goalId?: string, event?: EventChoice) {
    const w = this.goalWorld();
    const { writes, next } = planStep(goalId ?? goalOf(w, step), step, w, event);
    this.apply(writes);
    return this.yearGoal(next.goal.id);
  }

  async addGoalEntry(goalId: string, entry: GoalEntryDraft, event?: EventChoice) {
    const { writes, next } = planStep(goalId, { do: 'addEntry', entry }, this.goalWorld(), event);
    this.apply(writes);
    return { goal: this.yearGoal(goalId), entry: next.entries.at(-1)!.id };
  }

  async editGoalEntry(id: string, entry: GoalEntryDraft, event?: EventChoice) {
    return this.goalStep({ do: 'editEntry', id, entry }, undefined, event);
  }

  async deleteGoalEntry(id: string, event?: EventChoice) {
    return this.goalStep({ do: 'deleteEntry', id }, undefined, event);
  }

  async restoreGoalEntry(id: string, event?: EventChoice) {
    return this.goalStep({ do: 'restoreEntry', id }, undefined, event);
  }

  async setGoalTotal(goalId: string, total: GoalTotal, event?: EventChoice) {
    const w = this.goalWorld();
    const { writes, next } = planStep(goalId, { do: 'setTotal', total }, w, event);
    const undo = totalUndo(goalIn(w, goalId), next); // before its rows change
    this.apply(writes);
    return { goal: this.yearGoal(goalId), undo };
  }

  async undoGoalTotal(undo: TotalUndo, event?: EventChoice) {
    return this.goalStep({ do: 'undoTotal', undo }, undo.goalId, event);
  }

  async tickGoalItem(item: string, done: GoalTick) {
    return this.goalStep({ do: 'tick', item, done });
  }

  async untickGoalItem(item: string, event?: EventChoice) {
    return this.goalStep({ do: 'untick', item }, undefined, event);
  }

  async finishYearGoal(goalId: string, done: GoalDone) {
    return this.goalStep({ do: 'finish', done }, goalId);
  }

  async unfinishYearGoal(goalId: string, event?: EventChoice) {
    return this.goalStep({ do: 'unfinish' }, goalId, event);
  }

  async giveMoreTime(goalId: string, last_day: Day) {
    return this.goalStep({ do: 'moreTime', last_day }, goalId);
  }

  async repeatYearGoal(goalId: string, again: YearGoalAgain) {
    const { writes, next } = planRepeatYearGoal(goalId, again, this.goalWorld());
    this.apply(writes);
    return this.yearGoal(next.goal.id);
  }

  async setYearGoalAbandoned(goalId: string, abandoned: boolean) {
    return this.goalStep({ do: abandoned ? 'abandon' : 'takeUp' }, goalId);
  }

  async deleteYearGoal(goalId: string) {
    this.apply(planStep(goalId, { do: 'delete' }, this.goalWorld()).writes);
    return yearGoalsOf(this.goalWorld()).deleted.find((d) => d.goal.goal.id === goalId)!;
  }

  async restoreYearGoal(goalId: string) {
    return this.goalStep({ do: 'restore' }, goalId);
  }

  async seeYearGoal(goalId: string) {
    this.apply(planSee(goalId, this.goalWorld()).writes);
    return this.yearGoal(goalId);
  }

  async yearGoalEffect(goalId: string, step: YearGoalStep) {
    return effectOfStep(goalId, step, this.goalWorld());
  }

  async settleYearGoals() {
    const { writes, goals } = planSettle(this.goalWorld());
    this.apply(writes);
    return goals;
  }

  async undoYearGoalChange(change: string) {
    const w = this.goalWorld();
    const { writes, next } = planStep(goalOf(w, { do: 'undo', change }), { do: 'undo', change }, w);
    this.apply(writes);
    return next.goal.deleted_at === null ? this.yearGoal(next.goal.id) : null;
  }

  private yearGoal(id: string) {
    return yearGoalOf(this.goalWorld(), id);
  }

  // ------------------------------------------------------------------ skipped values

  async listSkipped() {
    return structuredClone(this.skipped);
  }

  async skip(day: string, metrics: string[]) {
    checkDay(day);
    const defs = await this.getDefinitions();
    checkSkip(metrics, inUseOn(defs.metrics, day));
    for (const metric of metrics) this.addSkip({ day, metric });
    return structuredClone(this.skipped);
  }

  async unskip(day: string, metric: string) {
    checkDay(day);
    this.skipped = this.skipped.filter((s) => !(s.day === day && s.metric === metric));
    return structuredClone(this.skipped);
  }

  async skipDays(days: string[]) {
    checkSkipDays(days, this.today());
    for (const day of days) this.addSkip({ day, metric: null });
    return structuredClone(this.skipped);
  }

  async unskipDay(day: string) {
    checkDay(day);
    this.skipped = this.skipped.filter((s) => !(s.day === day && s.metric === null));
    return structuredClone(this.skipped);
  }

  private addSkip(skip: Skip) {
    if (!this.skipped.some((s) => s.day === skip.day && s.metric === skip.metric)) this.skipped.push(skip);
    this.skipped.sort(bySkip);
  }

  async createMetric(draft: MetricDraft) {
    const ctx = this.context(null);
    const made = planNewCategory(draft, this.definitions.categories, makeRows(this.profileId, ctx.now));
    const plan = planCreate(draft, ctx);
    this.checkCategory(plan, draft);
    this.apply(made);
    const def = await this.carryOut(plan.next.metric.id, plan);
    this.markUser();
    return def;
  }

  async editMetric(id: string, draft: MetricDraft, choices: EditChoices) {
    const ctx = this.context(id);
    const made = planNewCategory(draft, this.definitions.categories, makeRows(this.profileId, ctx.now));
    const plan = planEdit(this.metric(id), draft, choices, ctx);
    this.checkCategory(plan, draft);
    if (plan.writes.length) this.apply(made);
    return this.carryOut(id, plan);
  }

  // ------------------------------------------------------------------ categories (step 5.9a)

  async createCategory(draft: CategoryDraft) {
    const { row, writes } = planCreateCategory(
      draft,
      this.definitions.categories,
      makeRows(this.profileId, this.stamp()),
    );
    this.apply(writes);
    return this.category(row.id);
  }

  async editCategory(id: string, draft: CategoryDraft) {
    this.apply(planEditCategory(this.category(id, true), draft, this.definitions.categories, this.stamp()));
    return this.category(id);
  }

  async moveCategory(id: string, before: string | null) {
    this.apply(planMoveCategory(this.definitions.categories, id, before, this.stamp()));
  }

  async setCategoryArchived(id: string, archived: boolean) {
    this.apply(planArchiveCategory(this.world(), id, archived));
    return this.category(id);
  }

  async deleteCategory(id: string, typedName?: string): Promise<DeletedCategory> {
    this.apply(planDeleteCategory(this.world(), id, typedName));
    const found = (await this.getDefinitions()).deletedCategories.find((c) => c.category.id === id);
    if (!found) throw new Error('no such deleted category');
    return found;
  }

  async restoreCategory(id: string) {
    this.apply(planRestoreCategory(this.world(), id));
    return this.category(id);
  }

  /** The category a create or an edit puts the metric in: live, and not archived for one in use. */
  private checkCategory(plan: Plan, draft: MetricDraft) {
    const m = plan.next.metric;
    const made = draft.newCategory?.id ?? null;
    checkMetricCategory(m.id, m.category_id, m.state === 'active', this.definitions.categories, made);
  }

  /** A live category (or a deleted one too), a copy; else "no such category". */
  private category(id: string, deleted = false): CategoryRow {
    const found = this.definitions.categories.find((c) => c.id === id && (deleted || c.deleted_at === null));
    if (!found) throw new Error('no such category');
    return structuredClone(found);
  }

  async moveMetric(id: string, before: string | null, toCategory?: string | null) {
    if (toCategory === undefined) {
      this.apply(planMove(this.definitions.metrics, id, before, this.stamp()));
      return;
    }
    const def = this.metric(id);
    const category = categoryColumnOf(this.definitions.categories, toCategory);
    const plan = planDrop(def, before, category, this.context(id));
    this.checkCategory(plan, draftOf(def));
    this.apply(plan.writes);
  }

  async getHistory(id: string) {
    this.metric(id);
    return historyOf(structuredClone(this.changes.filter((c) => c.metric_id === id)));
  }

  async getEditContext(id: string) {
    this.metric(id);
    const { history, hasValues } = this.context(id);
    return { history: [...history], hasValues };
  }

  async undoChange(changeId: string) {
    const change = this.changes.find((c) => c.id === changeId);
    if (!change) throw new Error('no such change');
    const id = change.metric_id;
    return this.carryOut(id, planUndo(this.metric(id), changeId, this.context(id)));
  }

  async setArchived(id: string, archived: boolean) {
    this.apply(planArchive(this.world(), id, archived));
    return this.metric(id);
  }

  async deleteSummary(target: { metric: string } | { category: string }): Promise<DeleteSummary> {
    const w = this.world();
    const going = goingWith(w, target);
    if (!going.length) return { ...EMPTY_SUMMARY, names: [] };
    const ids = new Set(going.map((d) => d.metric.id));
    const live = (r: { metric_id: string; deleted_at: string | null }) => ids.has(r.metric_id) && r.deleted_at === null;
    const values = this.values.filter(live);
    const taps = this.increments.filter(live);
    return {
      metrics: ids.size,
      names: going.map((d) => d.metric.name),
      values: values.length,
      taps: taps.length,
      days: new Set([...values, ...taps].map((r) => r.day)).size,
      lists: new Set(
        this.definitions.listMetrics
          .filter((p) => ids.has(p.metric_id) && p.deleted_at === null)
          .map((p) => p.list_id)
          .filter((l) => this.definitions.lists.some((x) => x.id === l && x.deleted_at === null)),
      ).size,
      chains: this.definitions.chains.filter(
        (c) => c.deleted_at === null && (ids.has(c.metric_id) || ids.has(c.after_metric_id)),
      ).length,
      nothingLogged: ![...ids].some((id) => w.logged.has(id)),
    };
  }

  async deleteMetric(id: string, typedName?: string): Promise<DeletedMetric> {
    this.apply(planDeleteMetric(this.world(), id, typedName));
    return this.deletedOf(id);
  }

  async restoreMetric(id: string) {
    this.apply(planRestoreMetric(this.world(), id));
    return this.metric(id);
  }

  // ------------------------------------------------------------------ pauses (step 5.11a)

  async pause(scope: PauseScope, from: Day, to: Day | null) {
    return this.applyPause(planPause(this.world(), scope, from, to));
  }

  async resume(scope: PauseScope) {
    return this.applyPause(planResume(this.world(), scope));
  }

  async undoPause(done: PauseResult) {
    return this.applyPause(planUndoPause(this.world(), done));
  }

  /** A pause plan's rows written, all at once. */
  private applyPause({ writes, result }: PausePlan): PauseResult {
    this.apply(writes);
    return structuredClone(result);
  }

  // ------------------------------------------------------------------ lists (step 5.9c)

  async createList(draft: ListDraft) {
    const { row, writes } = planCreateList(draft, this.listWorld(), makeRows(this.profileId, this.stamp()));
    this.apply(writes);
    return this.listDef(row.id);
  }

  async editList(id: string, draft: ListDraft) {
    const now = this.stamp();
    this.apply(planEditList(id, draft, this.listWorld(), makeRows(this.profileId, now), now));
    return this.listDef(id);
  }

  async moveList(id: string, before: string | null) {
    this.apply(planMoveList(this.listWorld(), id, before, this.stamp()));
  }

  async setListDeleted(id: string, deleted: boolean) {
    this.apply(planListDeleted(this.listWorld(), id, deleted, this.stamp()));
  }

  /** What a list's plan reads (copies). */
  private listWorld(): ListWorld {
    const d = this.definitions;
    return { lists: structuredClone(d.lists), places: structuredClone(d.listMetrics), metrics: d.metrics };
  }

  private listDef(id: string) {
    const found = listDefsOf(this.listWorld()).find((l) => l.list.id === id);
    if (!found) throw new Error('no such list');
    return found;
  }

  // ------------------------------------------------------------------ erase (step 5.6b)

  async eraseDue(now = new Date()): Promise<string[]> {
    const stamp = this.stamp();
    const erased: string[] = [];
    for (const r of this.eraseRequests.filter((x) => isDue(x, now))) {
      const id = r.target_id ?? '';
      const { table, gone, cleared } = whatGoes(r.target);
      const held = (t: TableName) => (this.tables()[t] ?? []) as unknown as Record<string, unknown>[];
      if (held(table).some((x) => x.id === id && x.deleted_at === null)) {
        Object.assign(r, { cancelled_at: stamp, updated_at: stamp }); // brought back since
        continue;
      }
      if (!erased.includes(id)) {
        erased.push(id);
        for (const { table: t, column } of [...gone, { table, column: 'id' }]) {
          const list = held(t);
          list.splice(0, list.length, ...list.filter((x) => x[column] !== id));
        }
        for (const { table: t, column } of cleared)
          for (const x of held(t)) if (x[column] === id) Object.assign(x, { [column]: null, updated_at: stamp });
        this.skipped = this.skipped.filter((x) => x.metric !== id);
      }
      Object.assign(r, { done_at: stamp, updated_at: stamp });
    }
    return erased;
  }

  /** What the lifecycle planners read: every metric, category and erase request, and which metrics were ever logged. */
  private world(): World {
    const d = this.definitions;
    return {
      defs: d.metrics.map((m) => this.metric(m.id, true)),
      categories: structuredClone(d.categories),
      requests: structuredClone(this.eraseRequests),
      logged: new Set([...this.values, ...this.increments].map((r) => r.metric_id)),
      ctx: this.context(null),
    };
  }

  private deletedOf(id: string): DeletedMetric {
    const found = definitionsOf({
      ...structuredClone(this.definitions),
      eraseRequests: this.eraseRequests,
    }).deleted.find((d) => d.def.metric.id === id);
    if (!found) throw new Error('no such deleted metric');
    return found;
  }

  /** A live metric, archived or not (or a deleted one too), with every row it ever had (a copy); else "no such metric". */
  private metric(id: string, deleted = false): MetricDef {
    const d = this.definitions;
    const metric = d.metrics.find((m) => m.id === id && (deleted || m.deleted_at === null));
    if (!metric) throw new Error('no such metric');
    const of = <T extends { metric_id: string }>(rows: readonly T[]) => rows.filter((r) => r.metric_id === id);
    return structuredClone({
      metric,
      versions: of(d.versions),
      goals: of(d.goals),
      levels: inOrder(of(d.levels)),
      pauses: of(d.pauses),
      chains: of(d.chains),
    });
  }

  private context(id: string | null): PlanContext {
    const logged = (r: { metric_id: string; deleted_at: string | null }) => r.metric_id === id && r.deleted_at === null;
    return {
      today: this.today(),
      now: this.stamp(),
      profileId: this.profileId,
      deviceId: this.deviceId,
      metrics: structuredClone(this.definitions.metrics),
      chains: structuredClone(this.definitions.chains.filter((c) => c.deleted_at === null)),
      history: structuredClone(this.changes.filter((c) => c.metric_id === id)),
      hasValues: this.values.some(logged) || this.increments.some(logged),
    };
  }

  private carryOut(id: string, plan: Plan, deleted = false): MetricDef {
    this.apply(plan.writes);
    return this.metric(id, deleted);
  }

  /** A plan's rows written, whichever plan it is: new rows added, changed ones changed in place. */
  private apply(writes: readonly AnyWrite[]) {
    applyTo(this.tables(), writes);
  }

  /** Every row it holds, by table, for checkRows. */
  rows(): Map<TableName, Row[]> {
    const held = this.tables();
    return new Map(TABLE_NAMES.map((t) => [t, structuredClone((held[t] ?? []) as unknown as Row[])]));
  }

  /** The lists it holds, by the table they stand for. */
  private tables(): Partial<Record<TableName, { id: string }[]>> {
    const d = this.definitions;
    return {
      categories: d.categories,
      tags: d.tags,
      metrics: d.metrics,
      metric_versions: d.versions,
      metric_goals: d.goals,
      metric_levels: d.levels,
      metric_pauses: d.pauses,
      metric_chains: d.chains,
      metric_changes: this.changes,
      user_settings: d.settings,
      lists: d.lists,
      list_metrics: d.listMetrics,
      metric_values: this.values,
      metric_increments: this.increments,
      logged_days: this.sameDay,
      events: this.events,
      event_tags: this.eventTags,
      year_goals: this.yearGoals,
      goal_entries: this.goalEntries,
      goal_items: this.goalItems,
      goal_changes: this.goalChanges,
      erase_requests: this.eraseRequests,
    };
  }

  /** The time of a write, in UTC: always later than the one before. */
  private stamp(): string {
    const t = Math.max(Date.now(), this.last + 1);
    this.last = t;
    return new Date(t).toISOString();
  }
}
