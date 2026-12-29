// The rows of schema.sql (schema version 5, ADR 0026), one type per table, column for column: every column is
// present, a nullable one as `| null`. schema.test.ts checks the two agree.

/** 'YYYY-MM-DD', the user's local day under their day start (day.ts). */
export type Day = string;
/** UTC, ISO 8601: '2026-12-19T20:30:00.000Z'. */
export type Instant = string;
/** 1 or 0. */
export type Flag = 0 | 1;

/** The columns every synced row has. */
interface Synced {
  id: string;
  /** The local profile id (database_info.profile_id), from the first write. */
  user_id: string;
  created_at: Instant;
  updated_at: Instant;
}
/** Synced rows that can be deleted: deleted_at hides them and keeps them; only an erase request removes rows. */
interface Deletable extends Synced {
  deleted_at: Instant | null;
}

export interface CategoryRow extends Deletable {
  /** A built-in category's identity ('other', a template's group); null for the user's own. */
  key: string | null;
  /** The user's own words; empty with a key: the key's words in the page's language. */
  name: string;
  color: string | null;
  position: number;
  archived_at: Instant | null;
}

export interface ListRow extends Deletable {
  name: string;
  color: string | null;
  position: number;
}

export interface ListMetricRow extends Deletable {
  list_id: string;
  metric_id: string;
  position: number;
}

export type Priority = 'high' | 'normal' | 'low';
/** Which way is good: a goal or a template fills it in; without either it is 'neither'. */
export type Better = 'higher' | 'lower' | 'neither';
/** How an amount is summed up over a range. */
export type Summary = 'total' | 'average';
/** Paused is not a state: it is worked out from metric_pauses and the day. */
export type MetricState = 'active' | 'archived';

export interface MetricRow extends Deletable {
  name: string;
  short_name: string | null;
  icon: string | null;
  color: string | null;
  hint: string | null;
  category_id: string | null;
  position: number;
  priority: Priority;
  template_key: string | null;
  /** 1: the name shows the template's words in the page's language until the user changes it. */
  name_from_template: Flag;
  hint_from_template: Flag;
  better: Better;
  summary: Summary | null;
  in_records: Flag;
  state: MetricState;
  archived_at: Instant | null;
  /** The category it was archived with, while archived. */
  archived_with: string | null;
  /** The category it was deleted with, while deleted. */
  deleted_with: string | null;
}

export interface MetricPauseRow extends Deletable {
  metric_id: string;
  from_day: Day;
  to_day: Day | null;
}

export type MetricType = 'bool' | 'number' | 'scale' | 'level';
export type MetricInput = 'value' | 'increment';
/** What an optional day with nothing logged shows: the default, blank, or the last value logged. */
export type WhenBlank = 'default' | 'blank' | 'last';

/** How a rating or a typed amount is answered on the Log (design/log.md, "The bar"). */
export type LogControl = 'bar' | 'number' | 'buttons';

export interface MetricVersionRow extends Deletable {
  metric_id: string;
  valid_from: Day;
  type: MetricType;
  input: MetricInput;
  increment: number | null;
  unit: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  decimals: number | null;
  min_label: string | null;
  max_label: string | null;
  yes_label: string | null;
  no_label: string | null;
  time_format: 'hm' | null;
  /** How it is answered on the Log; null: the automatic one (metrics/control.ts). */
  log_control: LogControl | null;
  required: Flag;
  when_blank: WhenBlank;
  empty_value: number | null;
}

export interface MetricLevelRow extends Deletable {
  metric_id: string;
  position: number;
  score: number;
  /** A template's level ('low'): its name and hint follow the page's language until the user changes either. */
  key: string | null;
  name: string;
  hint: string | null;
  color: string | null;
  from_day: Day | null;
  retired_from: Day | null;
}

/** 'none': none at all, the goal of quitting. */
export type GoalDirection = 'at_least' | 'at_most' | 'between' | 'none';
/** What a goal measures: each day, or a total or an average over its period. */
export type GoalMeasure = 'day' | 'total' | 'average';
/** At least or at most that many days. */
export type DaysLimit = 'at_least' | 'at_most';
export type Period = 'day' | 'week' | 'month';
export type GoalPeriod = Period | 'year';

export interface MetricGoalRow extends Deletable {
  metric_id: string;
  valid_from: Day;
  measure: GoalMeasure;
  direction: GoalDirection;
  target: number | null;
  target_high: number | null;
  ideal: number | null;
  period: GoalPeriod;
  days_count: number | null;
  days_limit: DaysLimit | null;
  /** Monday 1, Tuesday 2 … Sunday 64, whatever day the week starts on; null: every day. */
  weekdays: number | null;
  every_days: number | null;
  strict: Flag;
}

export interface MetricChangeRow extends Synced {
  metric_id: string;
  device_id: string;
  field: string;
  before: string | null;
  after: string | null;
  valid_from: Day | null;
}

export interface MetricChainRow extends Deletable {
  metric_id: string;
  after_metric_id: string;
}

export type ValueSource = 'manual' | 'import' | 'health';

export interface MetricValueRow extends Deletable {
  metric_id: string;
  day: Day;
  value: number | null;
  level_id: string | null;
  version_id: string;
  source: ValueSource;
}

export type IncrementSource = 'plus_one' | 'manual' | 'import' | 'health';

export interface MetricIncrementRow extends Deletable {
  metric_id: string;
  day: Day;
  amount: number;
  version_id: string;
  source: IncrementSource;
}

export type Mark = 'done' | 'skipped';

export interface DayMarkRow extends Deletable {
  day: Day;
  metric_id: string | null;
  mark: Mark;
}

/** A day on which something was logged that same day: what the logging streak counts. */
export interface LoggedDayRow extends Deletable {
  day: Day;
}

export interface QuitPeriodRow extends Deletable {
  metric_id: string;
  started_on: Day;
  started_at: Instant | null;
  ended_on: Day | null;
  ended_at: Instant | null;
  relapse_event_id: string | null;
}

export interface MetricCostRow extends Deletable {
  metric_id: string;
  valid_from: Day;
  amount: number;
  currency: string;
  period: Period;
}

export type EventKind = 'note' | 'relapse' | 'milestone' | 'goal_reached' | 'metric_change';

export interface EventRow extends Deletable {
  day: Day;
  kind: EventKind;
  title: string;
  text: string;
  metric_id: string | null;
  goal_id: string | null;
  /** For 'goal_reached': the day the app last gave it. While `day` is the same, the event follows its goal. */
  goal_day: Day | null;
}

export interface TagRow extends Deletable {
  key: string | null;
  name: string;
  color: string | null;
  position: number;
}

export interface EventTagRow extends Deletable {
  event_id: string;
  tag_id: string;
}

/** What a year goal asks for: a sum, a value, an average, a checklist, or something done once. */
export type YearGoalKind = 'sum' | 'value' | 'average' | 'checklist' | 'once';
/** How often a goal asks to be checked: never, halfway, or at each third or quarter of its term. */
export type YearGoalReminders = 'none' | 'half' | 'thirds' | 'quarters';
/** A time as a whole number of its smallest unit: 'ms' minutes and seconds, in seconds; 'hm' hours and minutes, in
 *  minutes. (A metric's 'hm' is a number of hours.) */
export type YearGoalTime = 'ms' | 'hm';

export interface YearGoalRow extends Deletable {
  kind: YearGoalKind;
  name: string;
  why: string;
  tag_id: string | null;
  icon: string | null;
  color: string | null;
  first_day: Day;
  /** Null: until it is reached. */
  last_day: Day | null;
  /** The number to reach; for a checklist how many items, and null every one. */
  target: number | null;
  /** Which way is good, for a value and an average. */
  direction: 'up' | 'down' | null;
  /** When a value counts: the last one at the end of the term, or any of them. */
  counts: 'end' | 'any' | null;
  start_value: number | null;
  unit: string | null;
  decimals: number | null;
  time_format: YearGoalTime | null;
  reminders: YearGoalReminders;
  /** The day the reminders are spread from, once the last day changed; null: the first day. */
  reminders_from: Day | null;
  /** The day it was last checked; it starts as the day it was made. */
  checked_on: Day;
  /** Reaching it makes its event on the timeline. */
  on_timeline: Flag;
  /** "I did it": the day, and the words the user wrote then. */
  done_on: Day | null;
  done_words: string | null;
  abandoned_on: Day | null;
}

export interface GoalEntryRow extends Deletable {
  goal_id: string;
  day: Day;
  amount: number;
  note: string;
}

export interface GoalItemRow extends Deletable {
  goal_id: string;
  name: string;
  position: number;
  done_on: Day | null;
  note: string;
}

/** One entry of a goal's History: what was done, and what it changed as JSON. */
export interface GoalChangeRow extends Synced {
  goal_id: string;
  device_id: string;
  field: string;
  before: string | null;
  after: string | null;
}

export interface UserSettingRow extends Deletable {
  key: string;
  /** JSON. */
  value: string;
}

export type EraseTarget = 'metric' | 'category' | 'year_goal' | 'event' | 'everything';

export interface EraseRequestRow extends Synced {
  target: EraseTarget;
  target_id: string | null;
  requested_at: Instant;
  cancelled_at: Instant | null;
  done_at: Instant | null;
}

/** Local, never synced. */
export interface DeviceSettingRow {
  id: string;
  key: string;
  /** JSON. */
  value: string;
  created_at: Instant;
  updated_at: Instant;
}

/** 'new': nothing in it yet; 'demo': filled by the demo; 'user': the user's own. */
export type Origin = 'new' | 'demo' | 'user';

/** Local, never synced: one row, id 'database'. */
export interface DatabaseInfoRow {
  id: 'database';
  schema_version: number;
  origin: Origin;
  profile_id: string;
  device_id: string;
  created_at: Instant;
  updated_at: Instant;
}

/** Every table and the type of its rows. */
export interface Rows {
  categories: CategoryRow;
  lists: ListRow;
  list_metrics: ListMetricRow;
  metrics: MetricRow;
  metric_pauses: MetricPauseRow;
  metric_versions: MetricVersionRow;
  metric_levels: MetricLevelRow;
  metric_goals: MetricGoalRow;
  metric_changes: MetricChangeRow;
  metric_chains: MetricChainRow;
  metric_values: MetricValueRow;
  metric_increments: MetricIncrementRow;
  day_marks: DayMarkRow;
  logged_days: LoggedDayRow;
  quit_periods: QuitPeriodRow;
  metric_costs: MetricCostRow;
  events: EventRow;
  tags: TagRow;
  event_tags: EventTagRow;
  year_goals: YearGoalRow;
  goal_entries: GoalEntryRow;
  goal_items: GoalItemRow;
  goal_changes: GoalChangeRow;
  user_settings: UserSettingRow;
  erase_requests: EraseRequestRow;
  device_settings: DeviceSettingRow;
  database_info: DatabaseInfoRow;
}

export type TableName = keyof Rows;
