// What the page's tests run on, in the data model's own form (like demo/metrics.ts): one metric of every kind the page
// draws, two of them required, with goals of each direction. testing/local.ts writes them as rows; each metric's ids
// are derived from its key, so a test names them the same way everywhere.
import type { Day, MetricGoalRow, MetricRow, MetricVersionRow } from '../model/types';

/** One metric: its row, its first version, its goal and its levels (from the lowest score: [name, hint]). */
export interface TestMetricSpec {
  key: string;
  /** A category's key in TestDefs.categories. */
  category?: string;
  metric: Partial<MetricRow> & Pick<MetricRow, 'name'>;
  version: Partial<MetricVersionRow> & Pick<MetricVersionRow, 'type'>;
  goal?: Partial<MetricGoalRow>;
  levels?: [string, string | null][];
}

export interface TestDefs {
  /** The day every metric's first version and goal start on. */
  start?: Day;
  /** [key, name], in order. */
  categories?: [string, string][];
  /** The tags with a row, in order: a built-in one by its key, or one of the user's own as [key, name] (tagId(key)). */
  tags?: (string | [key: string, name: string])[];
  metrics: TestMetricSpec[];
  dayStartsAtHour?: number;
  /** Category keys whose charts mark timeline events. */
  eventMarkersOn?: string[];
}

export const TEST_START: Day = '2026-11-01';

export const TEST_METRICS: TestMetricSpec[] = [
  {
    key: 'sleep',
    category: 'body',
    metric: { name: 'Sleep', summary: 'average' },
    version: { type: 'number', unit: 'h', min: 0, max: 24, step: 0.5, required: 1 },
    goal: { measure: 'average', direction: 'at_least', target: 8, period: 'week' },
  },
  {
    key: 'gym',
    category: 'body',
    metric: { name: 'Gym' },
    version: { type: 'bool', required: 1 },
    goal: {
      measure: 'day',
      direction: 'at_least',
      target: 1,
      days_count: 2,
      days_limit: 'at_least',
      ideal: 3,
      period: 'week',
    },
  },
  {
    key: 'coffee',
    category: 'body',
    metric: { name: 'Coffee', summary: 'total' },
    version: { type: 'number', unit: 'cups', min: 0, max: 20, decimals: 0, when_blank: 'default', empty_value: 0 },
    goal: { measure: 'total', direction: 'at_most', target: 14, period: 'week' },
  },
  {
    key: 'screen',
    category: 'body',
    metric: { name: 'Screen time', summary: 'average' },
    version: { type: 'number', unit: 'h', time_format: 'hm', min: 0, max: 24 },
  },
  {
    key: 'happy',
    category: 'mood',
    metric: { name: 'Happiness' },
    version: { type: 'scale', min: 0, max: 10, step: 0.25 },
  },
  {
    key: 'energy',
    category: 'mood',
    metric: { name: 'Energy' },
    version: { type: 'scale', min: 1, max: 10 },
  },
  {
    key: 'anger',
    category: 'mood',
    metric: { name: 'Anger' },
    version: { type: 'level', when_blank: 'default' },
    levels: [
      ['None', 'Not at all'],
      ['Low', 'Brief'],
      ['Moderate', 'A while'],
      ['High', 'Most of the day'],
    ],
  },
  {
    key: 'read',
    category: 'mood',
    metric: { name: 'Reading', better: 'lower' },
    version: { type: 'bool', yes_label: 'Read today' },
  },
];

export const TEST_DEFS: TestDefs = {
  start: TEST_START,
  categories: [
    ['body', 'Body'],
    ['mood', 'Mood'],
  ],
  metrics: TEST_METRICS,
};

/** TEST_DEFS with only these metrics, by key. */
export const onlyMetrics = (...keys: string[]): TestDefs => ({
  ...TEST_DEFS,
  metrics: TEST_METRICS.filter((m) => keys.includes(m.key)),
});
