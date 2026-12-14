// A Repository that keeps everything in memory: the fake for tests. It follows the server's rules (clean_values,
// clean_event, clean_skip and save_settings in lifestats.py) with the same messages, and the contract tests in
// contract.test.ts hold both to them.
import { isSet } from '../util';
import type { Config, Metric, Value, Values } from '../types';
import type { Entry, EventDraft, ExportKind, Repository, Settings, Skip, TimelineEvent } from './types';

const MAX_TITLE_CHARS = 120;
const MAX_EVENT_CHARS = 5000;
const MAX_TAGS = 12;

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
  private nextId: number;

  constructor(data: MemoryData) {
    this.config = structuredClone(data.config);
    this.settings = { ...data.settings };
    this.options = data.settingOptions;
    for (const e of data.days ?? []) this.days.set(e.day, structuredClone(e));
    this.events = structuredClone(data.events ?? []);
    this.skipped = structuredClone(data.skipped ?? []);
    this.nextId = Math.max(0, ...this.events.map((e) => e.id)) + 1;
  }

  /** Change the config, as editing config.json would. */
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
    const keys = Object.keys(changes);
    if (!keys.length) throw new Error('send the settings to change as an object');
    for (const key of keys) {
      const allowed = this.options[key];
      if (!allowed) throw new Error('unknown setting: ' + key);
      if (!allowed.includes(changes[key] ?? '')) throw new Error(key + ' must be one of: ' + allowed.join(', '));
    }
    this.settings = { ...this.settings, ...changes };
    return { ...this.settings };
  }

  async getDays(range: { from?: string; to?: string } = {}) {
    const from = range.from ?? '0000-01-01';
    const to = range.to ?? '9999-12-31';
    if (!isDayText(from) || !isDayText(to)) throw new Error('from/to must be YYYY-MM-DD');
    return [...this.days.values()]
      .filter((e) => e.day >= from && e.day <= to)
      .sort((a, b) => (a.day < b.day ? -1 : 1))
      .map((e) => structuredClone(e));
  }

  async saveDay(day: string, values: Values) {
    checkDay(day);
    const existing = this.days.get(day);
    const stored = cleanValues(values, this.config.metrics, existing?.values ?? {});
    const stamp = now();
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
    const stamp = now();
    const event: TimelineEvent = { id: this.nextId++, ...clean, createdAt: stamp, updatedAt: stamp };
    this.events = sortEvents([...this.events, event]);
    return structuredClone(event);
  }

  async updateEvent(id: number, draft: EventDraft) {
    const old = this.findEvent(id);
    const event: TimelineEvent = { ...old, ...cleanEvent(draft), updatedAt: now() };
    this.events = sortEvents(this.events.map((e) => (e.id === id ? event : e)));
    return structuredClone(event);
  }

  async deleteEvent(id: number) {
    this.findEvent(id);
    this.events = this.events.filter((e) => e.id !== id);
  }

  async listSkipped() {
    return structuredClone(this.skipped);
  }

  async skip(day: string, metrics: string[]) {
    checkDay(day);
    const required = new Set(this.config.metrics.filter((m) => m.required).map((m) => m.key));
    if (!Array.isArray(metrics) || !metrics.length || !metrics.every((k) => required.has(k))) {
      throw new Error('metrics must list required metrics');
    }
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

  exportUrl(kind: ExportKind) {
    return 'memory:export/' + kind; // nothing to download from a fake
  }

  private findEvent(id: number): TimelineEvent {
    const event = this.events.find((e) => e.id === id);
    if (!event) throw new Error('no such event');
    return event;
  }
}

/** A day the way the server writes it, and a real date. */
function isDayText(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}
function checkDay(day: string) {
  const ok = isDayText(day) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day;
  if (!ok) throw new Error('day must be a real date written as YYYY-MM-DD');
}

/** The local time to the second, as the server stamps rows ("2026-12-07T10:15:00"). */
function now(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function todayText(): string {
  return now().slice(0, 10);
}

/** clean_values: every metric of the config must be named; values are checked against their metric. */
function cleanValues(raw: Values, metrics: Metric[], existing: Values): Values {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error("'values' must be an object");
  const known = new Set(metrics.map((m) => m.key));
  const sent = Object.keys(raw);
  if (sent.length !== known.size || !sent.every((k) => known.has(k))) {
    throw new Error(
      'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved',
    );
  }
  const out: Values = {};
  for (const [key, value] of Object.entries(existing)) if (!known.has(key)) out[key] = value;
  for (const m of metrics) out[m.key] = cleanValue(m, raw[m.key]);
  return out;
}

function cleanValue(m: Metric, value: Value | undefined): Value {
  if (!isSet(value)) return m.emptyValue ?? null;
  if (m.type === 'bool') {
    if (typeof value !== 'boolean') throw new Error(m.key + ' must be true or false');
    return value;
  }
  if (m.type === 'level') {
    const top = (m.levels ?? []).length - 1;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > top) {
      throw new Error(m.key + ' must be a whole number from 0 to ' + top);
    }
    return value;
  }
  if (typeof value !== 'number') throw new Error(m.key + ' must be a number');
  const lo = m.min ?? 0;
  const hi = m.max ?? 1e9;
  if (value < lo || value > hi) throw new Error(m.key + ' must be between ' + lo + ' and ' + hi);
  if (m.integer && !Number.isInteger(value)) throw new Error(m.key + ' must be a whole number');
  if (m.type === 'scale' && m.step) {
    const k = (value - lo) / m.step;
    if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(m.key + ' must go in steps of ' + m.step);
  }
  return value;
}

/** clean_event: a real date that isn't in the future, a title or a description, up to 12 short tags. */
function cleanEvent(draft: EventDraft): EventDraft {
  const { day, title = '', text = '', tags = [] } = draft;
  checkDay(day);
  if (day > todayText()) throw new Error("an event can't be dated in the future");
  if (typeof title !== 'string' || typeof text !== 'string')
    throw new Error('the title and the description must be text');
  const t = title.trim();
  const x = text.trim();
  if (!t && !x) throw new Error('write a title or a description first');
  if (t.length > MAX_TITLE_CHARS) throw new Error(`a title can be at most ${MAX_TITLE_CHARS} characters`);
  if (x.length > MAX_EVENT_CHARS) throw new Error(`a description can be at most ${MAX_EVENT_CHARS} characters`);
  const short = (k: unknown) => typeof k === 'string' && k.length > 0 && k.length <= 40;
  if (!Array.isArray(tags) || tags.length > MAX_TAGS || !tags.every(short)) {
    throw new Error(`tags must be a list of up to ${MAX_TAGS} short names`);
  }
  return { day, title: t, text: x, tags: [...new Set(tags)] };
}

function sortEvents(list: TimelineEvent[]): TimelineEvent[] {
  return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.id - b.id));
}

function bySkip(a: Skip, b: Skip): number {
  return a.day < b.day ? -1 : a.day > b.day ? 1 : a.metric < b.metric ? -1 : a.metric > b.metric ? 1 : 0;
}
