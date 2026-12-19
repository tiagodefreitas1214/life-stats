// The new data model (ADR 0011), as TypeScript: one row type per table of schema.sql, column for column (hence the
// snake_case names), and today's formats it is converted from (convert.ts). The app doesn't use it yet.
import type { Value } from '../types';

/** The columns every table has. Times are UTC ISO 8601 ('2026-12-08T20:30:00Z'); ids are UUIDs. */
interface Row {
  id: string;
  /** null until accounts exist (Phase 9). */
  user_id: string | null;
  created_at: string;
  updated_at: string;
  /** Set instead of removing the row, so a deletion syncs like any other change. */
  deleted_at: string | null;
}

export interface CategoryRow extends Row {
  key: string;
  label: string;
  position: number;
}

export interface MetricRow extends Row {
  key: string;
  label: string;
  type: string;
  stat: string;
  category_id: string | null;
  position: number;
  /** JSON: the rest of the metric's definition in config.json (unit, goal, levels, …). */
  options: string;
}

export interface MetricValueRow extends Row {
  day: string;
  metric_id: string;
  /** JSON: a number or true/false; null: left blank. */
  value: string | null;
}

export interface SkippedRow extends Row {
  day: string;
  metric_id: string;
}

export interface EventRow extends Row {
  legacy_id: number | null;
  day: string;
  title: string;
  text: string;
  /** JSON: a list of tag keys. */
  tags: string;
}

export interface UserSettingRow extends Row {
  /** A settings.json key ('style'), or 'config.<name>' for one of config.json's other fields. */
  key: string;
  /** JSON. */
  value: string;
}

export interface MonthGoalsRow extends Row {
  month: string;
  /** JSON, as the old table held it. */
  goals: string;
  reflection: string | null;
  reviewed_at: string | null;
}

/** Every table of schema.sql, by its name. */
export interface Tables {
  categories: CategoryRow[];
  metrics: MetricRow[];
  metric_values: MetricValueRow[];
  skipped: SkippedRow[];
  events: EventRow[];
  user_settings: UserSettingRow[];
  month_goals_archive: MonthGoalsRow[];
}

export interface Model {
  tables: Tables;
  /** The IANA time zone today's local times were read in, and are written back in ('Europe/Madrid'). */
  timeZone: string;
  /** When the export was made, UTC. */
  exportedAt: string;
  /** What could not be kept, in words; empty when nothing was lost. */
  notes: string[];
}

// ------------------------------------------------------------ today's formats

/** A time as the server writes it: local, to the second, with no zone ('2026-12-08T21:30:00'). */
export type LocalTime = string;

export interface LegacyEntry {
  day: string;
  values: Record<string, Value>;
  createdAt: LocalTime;
  updatedAt: LocalTime;
}

export interface LegacyEvent {
  id: number;
  day: string;
  title: string;
  text: string;
  tags: string[];
  createdAt: LocalTime;
  updatedAt: LocalTime;
}

export interface LegacyMonthGoals {
  month: string;
  goals: unknown;
  reflection: string | null;
  createdAt: LocalTime;
  updatedAt: LocalTime;
  reviewedAt: LocalTime | null;
}

/** GET /api/export/data.json. */
export interface LegacyExport {
  exportedAt: LocalTime;
  entries: LegacyEntry[];
  events: LegacyEvent[];
  skippedMissingData: { day: string; metric: string }[];
  oldMonthlyGoals: LegacyMonthGoals[];
}

/** config.json as GET /api/config sends it: any fields, `metrics` among them. */
export type LegacyConfig = Record<string, unknown> & { metrics: Record<string, unknown>[] };

/** settings.json as GET /api/settings sends it. */
export type LegacySettings = Record<string, string>;

export interface Legacy {
  export: LegacyExport;
  config: LegacyConfig;
  settings: LegacySettings;
}
