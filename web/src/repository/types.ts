// The only way the page reaches its data (ADR 0002). LocalRepository keeps it in the page's own SQLite database
// (ADR 0012, 0013, 0015); MemoryRepository is the fake for tests, and contract.test.ts holds the tests both pass.
import type { MetricDef } from '../metrics/defs';
import type { LoggedTap, LoggedValue } from '../metrics/reading';
import type { CategoryRow, Day, TagRow } from '../model/types';

/** What describes the metrics, read at once. */
export interface Definitions {
  categories: CategoryRow[];
  tags: TagRow[];
  /** The metrics the page shows: live and not archived, in their order, each with every row it ever had. */
  metrics: MetricDef[];
  /** The user's settings as stored, JSON parsed (the day start, the event markers…). */
  settings: Record<string, unknown>;
}

/** What one day holds, as stored: live rows only. The times are local, to the second ('2026-12-07T10:15:00'). */
export interface LoggedDay {
  day: Day;
  /** Metric id → its typed value (a level by its id). */
  values: Record<string, LoggedValue>;
  /** Metric id → its +1 taps and hand corrections, summed by version. */
  taps: Record<string, LoggedTap[]>;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * A value to save for one metric: a number (a yes/no's 1 or 0), a level by its id, or null to clear what the day
 * holds for it. A +1 metric's number is the day's total: the difference is saved as a hand correction.
 */
export type Answer = { value: number } | { level: string } | null;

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

/** The saved look and layout: setting key → chosen value (settings/options.ts). */
export type Settings = Record<string, string>;

export interface Repository {
  getDefinitions(): Promise<Definitions>;

  getSettings(): Promise<Settings>;
  /** Change some settings; answers with all of them as saved. */
  saveSettings(changes: Settings): Promise<Settings>;

  /** Logged days, oldest first, optionally only from/to (inclusive, 'YYYY-MM-DD'). */
  getLog(range?: { from?: string; to?: string }): Promise<LoggedDay[]>;
  /**
   * Save the answers of one day, in one transaction: only the metrics named change, so a value not touched keeps
   * its own version, and no default is ever stored. A new or changed value is checked against, and stored under,
   * the version in force on its day. Answers with the day as stored, or null when it holds nothing.
   */
  saveValues(day: string, answers: Record<string, Answer>): Promise<LoggedDay | null>;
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
}
