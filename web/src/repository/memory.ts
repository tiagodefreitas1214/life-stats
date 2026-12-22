// A Repository that keeps everything in memory: the fake for tests. It holds the data model's rows for the metrics and
// what was logged, and saves a day with the same plan as LocalRepository (save.ts), checked by the same rules
// (rules.ts); the contract tests in contract.test.ts hold both to them, and check its rows with checkRows.
import type { Row } from '../db/driver';
import { versionOn } from '../metrics/defs';
import { newId } from '../model/ids';
import { makeRows, type RowMaker } from '../model/rows';
import { TABLE_NAMES } from '../model/schema';
import type { Instant, MetricIncrementRow, MetricValueRow, TableName } from '../model/types';
import { definitionsOf, metricToSave } from './definitions';
import { bySkip, checkAnswers, checkDay, checkRange, checkSettings, checkSkip, cleanEvent, localStamp } from './rules';
import { planAnswer, tidy, type RowChange } from './save';
import type { Answer, EventDraft, LoggedDay, Repository, Settings, Skip, TimelineEvent } from './types';

/** The rows that describe the metrics: what definitionsOf reads. */
export type DefinitionRows = Parameters<typeof definitionsOf>[0];

export interface MemoryData {
  definitions: DefinitionRows;
  /** The saved settings; their keys are the settings there are. */
  settings: Settings;
  /** The values each setting accepts. */
  settingOptions: Record<string, readonly string[]>;
  /** The profile every row is stamped with. */
  profileId: string;
  values?: MetricValueRow[];
  increments?: MetricIncrementRow[];
  events?: TimelineEvent[];
  skipped?: Skip[];
}

export class MemoryRepository implements Repository {
  private readonly definitions: DefinitionRows;
  private settings: Settings;
  private readonly options: Record<string, readonly string[]>;
  private readonly profileId: string;
  private readonly values: MetricValueRow[];
  private readonly increments: MetricIncrementRow[];
  private events: TimelineEvent[];
  private skipped: Skip[];
  private last = 0;

  constructor(data: MemoryData) {
    this.definitions = structuredClone(data.definitions);
    this.settings = { ...data.settings };
    this.options = data.settingOptions;
    this.profileId = data.profileId;
    this.values = structuredClone(data.values ?? []);
    this.increments = structuredClone(data.increments ?? []);
    this.events = structuredClone(data.events ?? []);
    this.skipped = structuredClone(data.skipped ?? []);
  }

  async getDefinitions() {
    return definitionsOf(structuredClone(this.definitions));
  }

  async getSettings() {
    return { ...this.settings };
  }

  async saveSettings(changes: Settings) {
    checkSettings(changes, this.options);
    this.settings = { ...this.settings, ...changes };
    return { ...this.settings };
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
    const changes: RowChange[] = Object.keys(answers).flatMap((id) => {
      const def = metricToSave(defs, id);
      const held = {
        value: this.values.find((v) => v.metric_id === id && v.day === day) ?? null,
        taps: this.increments.filter((t) => t.metric_id === id && t.day === day && t.deleted_at === null),
      };
      return planAnswer(def, day, held, answers[id]!, rows, now);
    });
    for (const c of changes) {
      if ('insert' in c) {
        if (c.table === 'metric_values') this.values.push(c.insert);
        else this.increments.push(c.insert);
      } else {
        const list: { id: string }[] = c.table === 'metric_values' ? this.values : this.increments;
        const row = list.find((r) => r.id === c.id);
        if (row) Object.assign(row, c.set);
      }
    }
    const [saved] = await this.getLog({ from: day, to: day });
    return saved ?? null;
  }

  async deleteDay(day: string) {
    checkDay(day);
    const now = this.stamp();
    for (const r of [...this.values, ...this.increments]) {
      if (r.day === day && r.deleted_at === null) Object.assign(r, { deleted_at: now, updated_at: now });
    }
  }

  async listEvents() {
    return structuredClone(this.events);
  }

  async createEvent(draft: EventDraft) {
    const clean = cleanEvent(draft);
    const stamp = localStamp();
    const event: TimelineEvent = { id: newId(), ...clean, createdAt: stamp, updatedAt: stamp };
    this.events = sortEvents([...this.events, event]);
    return structuredClone(event);
  }

  async updateEvent(id: string, draft: EventDraft) {
    const old = this.findEvent(id);
    const event: TimelineEvent = { ...old, ...cleanEvent(draft), updatedAt: localStamp() };
    this.events = sortEvents(this.events.map((e) => (e.id === id ? event : e)));
    return structuredClone(event);
  }

  async deleteEvent(id: string) {
    this.findEvent(id);
    this.events = this.events.filter((e) => e.id !== id);
  }

  async listSkipped() {
    return structuredClone(this.skipped);
  }

  async skip(day: string, metrics: string[]) {
    checkDay(day);
    const defs = await this.getDefinitions();
    checkSkip(metrics, new Set(defs.metrics.filter((m) => versionOn(m, day)?.required).map((m) => m.metric.id)));
    for (const metric of metrics) {
      if (!this.skipped.some((s) => s.day === day && s.metric === metric)) this.skipped.push({ day, metric });
    }
    this.skipped.sort(bySkip);
    return structuredClone(this.skipped);
  }

  async unskip(day: string, metric: string) {
    checkDay(day);
    this.skipped = this.skipped.filter((s) => !(s.day === day && s.metric === metric));
    return structuredClone(this.skipped);
  }

  /**
   * For tests: change the rows that describe the metrics, in place, as the metric editor (step 5.4) will through the
   * Repository. `make` stamps new rows with the profile and `now`.
   */
  redefine(
    change: (
      rows: { -readonly [K in keyof DefinitionRows]: DefinitionRows[K][number][] },
      make: RowMaker,
      now: Instant,
    ) => void,
  ) {
    const now = this.stamp();
    change(this.definitions as never, makeRows(this.profileId, now), now);
  }

  /** Every row it holds, by table, for checkRows: the metrics' rows and what was logged. */
  rows(): Map<TableName, Row[]> {
    const d = this.definitions;
    const held: Partial<Record<TableName, readonly object[]>> = {
      categories: d.categories,
      tags: d.tags,
      metrics: d.metrics,
      metric_versions: d.versions,
      metric_goals: d.goals,
      metric_levels: d.levels,
      metric_pauses: d.pauses,
      user_settings: d.settings,
      metric_values: this.values,
      metric_increments: this.increments,
    };
    return new Map(TABLE_NAMES.map((t) => [t, structuredClone((held[t] ?? []) as Row[])]));
  }

  /** The time of a write, in UTC: always later than the one before. */
  private stamp(): string {
    const t = Math.max(Date.now(), this.last + 1);
    this.last = t;
    return new Date(t).toISOString();
  }

  private findEvent(id: string): TimelineEvent {
    const event = this.events.find((e) => e.id === id);
    if (!event) throw new Error('no such event');
    return event;
  }
}

/** By day; a stable sort keeps events of one day in the order they were added. */
function sortEvents(list: TimelineEvent[]): TimelineEvent[] {
  return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
