// A Repository that keeps everything in memory: the fake for tests. Its rules are rules.ts, the ones LocalRepository
// keeps too, and the contract tests in contract.test.ts hold both to them.
import { newId } from '../model/ids';
import type { Config, Values } from '../types';
import {
  bySkip,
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

export interface MemoryData {
  config: Config;
  /** The saved settings; their keys are the settings there are. */
  settings: Settings;
  /** The values each setting accepts. */
  settingOptions: Record<string, readonly string[]>;
  days?: Entry[];
  events?: TimelineEvent[];
  skipped?: Skip[];
}

export class MemoryRepository implements Repository {
  private config: Config;
  private settings: Settings;
  private readonly options: Record<string, readonly string[]>;
  private readonly days = new Map<string, Entry>();
  private events: TimelineEvent[];
  private skipped: Skip[];

  constructor(data: MemoryData) {
    this.config = structuredClone(data.config);
    this.settings = { ...data.settings };
    this.options = data.settingOptions;
    for (const e of data.days ?? []) this.days.set(e.day, structuredClone(e));
    this.events = structuredClone(data.events ?? []);
    this.skipped = structuredClone(data.skipped ?? []);
  }

  /** Change the config, as editing the metrics would. */
  setConfig(config: Config) {
    this.config = structuredClone(config);
  }

  async getConfig() {
    return structuredClone(this.config);
  }

  async getSettings() {
    return { ...this.settings };
  }

  async saveSettings(changes: Settings) {
    checkSettings(changes, this.options);
    this.settings = { ...this.settings, ...changes };
    return { ...this.settings };
  }

  async getDays(range: { from?: string; to?: string } = {}) {
    const { from, to } = checkRange(range);
    return [...this.days.values()]
      .filter((e) => e.day >= from && e.day <= to)
      .sort((a, b) => (a.day < b.day ? -1 : 1))
      .map((e) => structuredClone(e));
  }

  async saveDay(day: string, values: Values) {
    checkDay(day);
    const metrics = this.config.metrics;
    checkMetricList(
      values,
      metrics.map((m) => m.key),
    );
    const existing = this.days.get(day);
    const known = new Set(metrics.map((m) => m.key));
    const stored: Values = {};
    for (const [key, value] of Object.entries(existing?.values ?? {})) if (!known.has(key)) stored[key] = value;
    for (const m of metrics) {
      // A blank is not stored (ADR 0015): a live value always holds something.
      const value = cleanValue(m, values[m.key]);
      if (value !== null) stored[m.key] = value;
    }
    if (!Object.keys(stored).length) {
      this.days.delete(day);
      return { day, values: {} };
    }
    const stamp = localStamp();
    const entry: Entry = { day, values: stored, createdAt: existing?.createdAt ?? stamp, updatedAt: stamp };
    this.days.set(day, entry);
    return structuredClone(entry);
  }

  async deleteDay(day: string) {
    checkDay(day);
    this.days.delete(day);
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
    checkSkip(metrics, new Set(this.config.metrics.filter((m) => m.required).map((m) => m.key)));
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
