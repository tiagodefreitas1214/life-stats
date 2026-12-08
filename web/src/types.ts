// The shapes of the config, the log and the settings as the server sends them (see README "Make it yours").
// These are today's formats; the new data model of plan step 3.9 gets its own types.

/** A stored value: a number (amounts, ratings, levels as 0, 1, 2…), yes/no, or null for "left blank". */
export type Value = number | boolean | null;

/** A day's values by metric key. A key that is missing was not logged. */
export type Values = Record<string, Value | undefined>;

export type MetricType = 'bool' | 'number' | 'scale' | 'level';

/** How a metric is summarised over a range: a total, the days with a yes, the nights over a threshold, the mean. */
export type StatKind = 'sum' | 'count' | 'countAtLeast' | 'avg';

export interface Goal {
  floor?: number | null;
  target?: number | null;
  /** 'week' scales the goal to the days in a range; without it the goal applies to the average. */
  per?: 'week';
  /** A limit to stay under (screen time) instead of a mark to reach. */
  lowerIsBetter?: boolean;
}

export interface Metric {
  key: string;
  label: string;
  short?: string;
  category?: string;
  type: MetricType;
  stat: StatKind;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  goal?: Goal | null;
  /** For stat 'countAtLeast': the value a night must reach (sleep). */
  threshold?: number;
  emptyValue?: Value;
  required?: boolean;
  requiredFrom?: string;
  since?: string;
  plainCount?: boolean;
  countsAsDone?: boolean;
  yesLabel?: string;
  noLabel?: string;
  timeFormat?: 'hm';
  records?: boolean;
  levels?: string[];
  levelHints?: string[];
  /** For a level metric that was yes/no before: the level a stored "yes" stands for. */
  fromYes?: number;
  renamedFrom?: string;
  hint?: string;
}

export interface Category {
  key: string;
  label: string;
}

export interface EventTag {
  key: string;
  label: string;
}

export interface Config {
  metrics: Metric[];
  categories?: Category[];
  eventTags?: EventTag[];
  /** Categories whose Stats charts mark timeline events with a small diamond (default ['mood']). */
  eventMarkersOn?: string[];
  startDate?: string;
  requiredFrom?: string;
  dayStartsAtHour?: number;
}

/** Reads a metric's value on a day ('YYYY-MM-DD'); undefined when nothing was logged. */
export type ValueGetter = (day: string, key: string) => Value | undefined;
