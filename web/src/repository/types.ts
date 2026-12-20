// The only way the page reaches its data (ADR 0002). Today HttpRepository talks to lifestats.py; LocalRepository keeps
// the data in the page's own SQLite database (ADR 0012, 0013), and the views move to it in step 4.3. MemoryRepository
// is the fake for tests, and contract.test.ts holds the tests the fake and LocalRepository both pass.
import type { Config, Values } from '../types';

/**
 * One logged day, as stored. Values of metrics that left the config stay in `values`. The times are local, to the
 * second ('2026-12-07T10:15:00').
 */
export interface Entry {
  day: string;
  values: Values;
  createdAt?: string;
  updatedAt?: string;
}

/** A timeline event. Its id is text: a UUID in the data model (ADR 0013). */
export interface TimelineEvent {
  id: string;
  day: string;
  title: string;
  text: string;
  tags: string[];
  createdAt?: string;
  updatedAt?: string;
}

/** What the page sends to create or change an event. */
export interface EventDraft {
  day: string;
  title: string;
  text: string;
  tags: string[];
}

/** A value left blank on purpose, so Missing data stops asking for it. */
export interface Skip {
  day: string;
  metric: string;
}

/** The saved look and layout: setting key → chosen value (see SETTINGS in lifestats.py). */
export type Settings = Record<string, string>;

export type ExportKind = 'data.json' | 'entries.csv' | 'events.csv';

export interface Repository {
  getConfig(): Promise<Config>;

  getSettings(): Promise<Settings>;
  /** Change some settings; answers with all of them as saved. */
  saveSettings(changes: Settings): Promise<Settings>;

  /** Logged days, oldest first, optionally only from/to (inclusive, 'YYYY-MM-DD'). */
  getDays(range?: { from?: string; to?: string }): Promise<Entry[]>;
  /**
   * Save a day. `values` must name every metric of the config (null = blank), so a page loaded with an older
   * config can't blank a metric it doesn't know. Answers with the day as stored.
   */
  saveDay(day: string, values: Values): Promise<Entry>;
  deleteDay(day: string): Promise<void>;

  /** Timeline events, by day, then in the order they were added. */
  listEvents(): Promise<TimelineEvent[]>;
  createEvent(draft: EventDraft): Promise<TimelineEvent>;
  updateEvent(id: string, draft: EventDraft): Promise<TimelineEvent>;
  deleteEvent(id: string): Promise<void>;

  /** Values skipped on purpose, by day, then metric. */
  listSkipped(): Promise<Skip[]>;
  /** Skip required metrics of a day; answers with every skip. */
  skip(day: string, metrics: string[]): Promise<Skip[]>;
  /** Ask for a skipped value again; answers with every skip. */
  unskip(day: string, metric: string): Promise<Skip[]>;

  /** Where the browser downloads an export from. */
  exportUrl(kind: ExportKind): string;
}
