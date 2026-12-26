// What the demo tracks: its groups, metrics and tags, and the life events its days follow. Written as the model's rows
// (schema version 4, ADR 0015, 0021), so the demo needs no config file. Between them its metrics show every kind of goal,
// every "which days" rule and every rule for a day with nothing logged; coffee is a +1 metric, each cup its own row.
// Halfway through its days Energy's range goes from 0–5 to 0–10 and Water's goal goes up.
import type { ColorName } from '../colors';
import type { MetricGoalRow, MetricRow, MetricVersionRow } from '../model/types';

/** The demo's own names for its metrics: how days.ts gives a day's values. They are never stored. */
export type DemoKey =
  | 'study'
  | 'reading'
  | 'journal'
  | 'screenTime'
  | 'exercise'
  | 'steps'
  | 'sleep'
  | 'sleepQuality'
  | 'water'
  | 'diet'
  | 'coffee'
  | 'outdoors'
  | 'weight'
  | 'alcohol'
  | 'sugaryDrinks'
  | 'tidy'
  | 'sheets'
  | 'satisfaction'
  | 'happiness'
  | 'stress'
  | 'energy'
  | 'anger'
  | 'sadness';

export type DemoCategory = 'mind' | 'body' | 'home' | 'mood';

/** The demo's categories in their order, each with its own colour; "Other" comes after them. */
export const CATEGORIES: [DemoCategory, string, ColorName][] = [
  ['mind', 'Mind & learning', 'blue'],
  ['body', 'Body & health', 'orange'],
  ['home', 'Home', 'green'],
  ['mood', 'Mood', 'violet'],
];

/** Built-in tags (with a key): the page translates them, and Phase 8's badges count per them. */
export const TAGS: [string, string][] = [
  ['milestone', 'Milestone'],
  ['change', 'Life change'],
  ['health', 'Health'],
  ['travel', 'Travel'],
  ['work', 'Work & study'],
  ['social', 'Social'],
];

/** The categories whose Stats charts mark timeline events. */
export const MARKED_CATEGORIES: DemoCategory[] = ['mood'];

export interface DemoMetric {
  key: DemoKey;
  category: DemoCategory;
  metric: Partial<MetricRow>;
  version: Partial<MetricVersionRow> & Pick<MetricVersionRow, 'type'>;
  goal?: Partial<MetricGoalRow>;
  /** A level metric's levels, from the lowest score: [name, hint]. */
  levels?: [string, string | null][];
  /**
   * What changes halfway through the demo's days: a new version (these fields over `version`) and a new goal (over
   * `goal`), both from that day, as the metric creator writes them.
   */
  change?: { version?: Partial<MetricVersionRow>; goal?: Partial<MetricGoalRow> };
}

/** Monday 1, Tuesday 2 … Sunday 64 (metric_goals.weekdays). */
const MONDAY = 1;
const WEDNESDAY = 4;
const FRIDAY = 16;

/** A yes/no done on `count` days of each week, or at most that many (its daily condition: a yes). */
const daysAWeek = (count: number, ideal: number | null = null): Partial<MetricGoalRow> => ({
  measure: 'day',
  direction: 'at_least',
  target: 1,
  days_count: count,
  days_limit: 'at_least',
  ideal,
  period: 'week',
});
/** An amount or a rating on average over a period. */
const average = (
  direction: 'at_least' | 'at_most',
  target: number,
  ideal: number | null = null,
  period: MetricGoalRow['period'] = 'week',
): Partial<MetricGoalRow> => ({ measure: 'average', direction, target, ideal, period });
/** Nothing at all, ever: quitting. */
const noneAtAll = (strict: 0 | 1 = 0): Partial<MetricGoalRow> => ({ direction: 'none', strict });
/** A yes/no or a +1 metric's default when nothing is logged: No, or 0. */
const ZERO_WHEN_BLANK: Partial<MetricVersionRow> = { when_blank: 'default', empty_value: 0 };
const NONE_TO_HIGH = (hints: (string | null)[] = []): [string, string | null][] =>
  ['None', 'Low', 'Moderate', 'High'].map((name, i) => [name, hints[i] ?? null]);

export const METRICS: DemoMetric[] = [
  {
    key: 'study',
    category: 'mind',
    metric: { icon: 'graduation-cap', name: 'Focused study', short_name: 'Study', summary: 'total', better: 'higher' },
    version: { type: 'number', unit: 'h', step: 0.5, min: 0, max: 16, ...ZERO_WHEN_BLANK },
    goal: { measure: 'total', direction: 'at_least', target: 5, ideal: 8, period: 'week' },
  },
  {
    key: 'reading',
    category: 'mind',
    metric: { icon: 'book-open', name: 'Reading session', short_name: 'Reading', better: 'higher' },
    version: { type: 'bool', ...ZERO_WHEN_BLANK },
    goal: daysAWeek(3, 5),
  },
  {
    key: 'journal',
    category: 'mind',
    metric: {
      icon: 'pencil',
      name: 'Journal entry',
      short_name: 'Journal',
      hint: 'Monday, Wednesday and Friday',
      better: 'higher',
    },
    version: { type: 'bool', yes_label: 'Written', no_label: 'Not today', when_blank: 'blank' },
    goal: { measure: 'day', direction: 'at_least', target: 1, period: 'day', weekdays: MONDAY + WEDNESDAY + FRIDAY },
  },
  {
    key: 'screenTime',
    category: 'mind',
    metric: {
      icon: 'smartphone',
      name: 'Phone screen time',
      short_name: 'Screen',
      hint: "From your phone's screen-time page · type 3:45 or 3.75",
      summary: 'average',
      better: 'lower',
    },
    version: { type: 'number', unit: 'h', time_format: 'hm', step: 0.25, min: 0, max: 24, required: 1 },
    goal: average('at_most', 4),
  },
  {
    key: 'exercise',
    category: 'body',
    metric: { icon: 'dumbbell', name: 'Exercise', short_name: 'Exercise', better: 'higher' },
    version: { type: 'bool', ...ZERO_WHEN_BLANK },
    goal: daysAWeek(3, 5),
  },
  {
    key: 'steps',
    category: 'body',
    metric: {
      icon: 'footprints',
      name: 'Steps',
      short_name: 'Steps',
      hint: 'From your phone or watch',
      summary: 'average',
      better: 'higher',
    },
    version: { type: 'number', step: 500, min: 0, max: 100000, decimals: 0 },
    goal: average('at_least', 4500, null, 'month'),
  },
  {
    key: 'sleep',
    category: 'body',
    metric: {
      icon: 'moon',
      name: 'Sleep',
      short_name: 'Sleep',
      hint: 'Hours slept last night',
      summary: 'average',
      better: 'higher',
    },
    version: { type: 'number', unit: 'h', step: 0.5, min: 0, max: 14, required: 1 },
    goal: {
      measure: 'day',
      direction: 'at_least',
      target: 7.5,
      days_count: 5,
      days_limit: 'at_least',
      ideal: 7,
      period: 'week',
    },
  },
  {
    key: 'sleepQuality',
    category: 'body',
    metric: { icon: 'bed', name: 'Sleep quality', short_name: 'Sleep q.', better: 'higher' },
    // Its lowest level isn't "none", so a day with nothing logged stays blank.
    version: { type: 'level', when_blank: 'blank' },
    levels: [
      ['Bad', 'Woke up tired'],
      ['OK', null],
      ['Good', 'Woke up rested'],
    ],
    // "Bad" (its lowest score, 0) on at most one day a week.
    goal: { measure: 'day', direction: 'at_most', target: 0, days_count: 1, days_limit: 'at_most', period: 'week' },
  },
  {
    key: 'water',
    category: 'body',
    metric: {
      icon: 'glass-water',
      name: 'Water',
      short_name: 'Water',
      hint: 'Litres today',
      summary: 'average',
      better: 'higher',
    },
    // An amount between two limits whose maker chose the bar; every other question looks as the app picks.
    version: { type: 'number', unit: 'L', step: 0.25, min: 0, max: 6, log_control: 'bar' },
    goal: average('at_least', 2, 2.5),
    // Raised halfway: each week is judged by the goal it had, so the goal line steps up.
    change: { goal: { target: 2.5, ideal: 3 } },
  },
  {
    key: 'diet',
    category: 'body',
    metric: { icon: 'salad', name: 'Diet', short_name: 'Diet', hint: 'Rate today from 1 to 10', better: 'higher' },
    version: { type: 'scale', min: 1, max: 10, step: 0.25, min_label: 'Poor', max_label: 'Excellent', required: 1 },
    goal: average('at_least', 7, 8),
  },
  {
    key: 'coffee',
    category: 'body',
    metric: {
      icon: 'coffee',
      name: 'Coffee',
      short_name: 'Coffee',
      hint: 'Cups today',
      summary: 'total',
      better: 'lower',
    },
    version: {
      type: 'number',
      input: 'increment',
      increment: 1,
      step: 1,
      min: 0,
      max: 20,
      decimals: 0,
      ...ZERO_WHEN_BLANK,
    },
    goal: { measure: 'day', direction: 'at_most', target: 2, period: 'day' },
  },
  {
    key: 'outdoors',
    category: 'body',
    metric: { icon: 'tree-pine', name: 'Time outdoors', short_name: 'Outdoors', summary: 'average', better: 'higher' },
    version: { type: 'number', unit: 'h', time_format: 'hm', step: 0.25, min: 0, max: 16, ...ZERO_WHEN_BLANK },
    goal: { measure: 'day', direction: 'at_least', target: 1, period: 'day' },
  },
  {
    key: 'weight',
    category: 'body',
    metric: { icon: 'weight', name: 'Weight', short_name: 'Weight', hint: 'Weighed now and then', summary: 'average' },
    // Weighed twice a week or so: the days between show the last weight, which is never counted.
    version: { type: 'number', unit: 'kg', step: 0.1, decimals: 1, min: 30, max: 250, when_blank: 'last' },
    goal: { measure: 'day', direction: 'between', target: 70, target_high: 75, period: 'day' },
  },
  {
    key: 'alcohol',
    category: 'body',
    metric: {
      icon: 'wine',
      name: 'Alcohol',
      short_name: 'Alcohol',
      hint: 'Low: a drink or two · Moderate: a few beers, not drunk · High: more than that',
      better: 'lower',
    },
    // Quitting starts as required: the day of a slip is the day most likely to go unlogged.
    version: { type: 'level', required: 1, when_blank: 'default' },
    levels: NONE_TO_HIGH([
      'No alcohol today',
      'A small amount: a drink or two',
      'A few beers or similar, without getting drunk',
      'A larger amount',
    ]),
    goal: noneAtAll(),
  },
  {
    key: 'sugaryDrinks',
    category: 'body',
    metric: {
      icon: 'candy',
      name: 'Sugary drinks',
      short_name: 'Sugary',
      hint: 'Soda, juice, energy drinks',
      better: 'lower',
    },
    version: { type: 'bool', yes_label: 'Had one', no_label: 'None', ...ZERO_WHEN_BLANK },
    goal: noneAtAll(1),
  },
  {
    key: 'tidy',
    category: 'home',
    metric: { icon: 'spray-can', name: 'Tidied up', short_name: 'Tidy', better: 'higher' },
    version: { type: 'bool', ...ZERO_WHEN_BLANK },
    goal: { measure: 'day', direction: 'at_least', target: 1, days_count: 4, days_limit: 'at_least', period: 'month' },
  },
  {
    key: 'sheets',
    category: 'home',
    metric: { icon: 'house', name: 'Changed the sheets', short_name: 'Sheets', better: 'higher' },
    version: { type: 'bool', ...ZERO_WHEN_BLANK },
    goal: { measure: 'day', direction: 'at_least', target: 1, period: 'day', every_days: 14 },
  },
  {
    key: 'satisfaction',
    category: 'mood',
    metric: {
      icon: 'leaf',
      name: 'Satisfaction & peace',
      short_name: 'Satisf.',
      hint: 'How calm and content did you feel today? · 0 = the worst possible day',
      better: 'higher',
    },
    version: { type: 'scale', min: 0, max: 10, step: 0.25, required: 1 },
  },
  {
    key: 'happiness',
    category: 'mood',
    metric: {
      icon: 'face-slightly-smiling',
      name: 'Happiness & enjoyment',
      short_name: 'Happy',
      hint: 'How much did you enjoy today? · 0 = the worst possible day',
      better: 'higher',
    },
    version: { type: 'scale', min: 0, max: 10, step: 0.25, required: 1 },
  },
  {
    key: 'stress',
    category: 'mood',
    metric: {
      icon: 'face-slightly-frowning',
      name: 'Stress',
      short_name: 'Stress',
      hint: 'How stressed did you feel today? · 0 = none at all',
      better: 'lower',
    },
    version: { type: 'scale', min: 0, max: 10, step: 0.25, required: 1 },
  },
  {
    key: 'energy',
    category: 'mood',
    metric: {
      icon: 'zap',
      name: 'Energy',
      short_name: 'Energy',
      hint: 'How much energy did you have today? · 0 = the worst possible day',
      better: 'higher',
    },
    // Rated from 0 to 5 until halfway, then from 0 to 10, its goal converted the same day: averages, charts and goals
    // read both ranges by percentage (ADR 0015). Whole steps on both: a step is the same on every version that
    // measures the same way, as the editor writes it.
    version: { type: 'scale', min: 0, max: 5, step: 1 },
    goal: average('at_least', 3),
    change: { version: { max: 10 }, goal: { target: 6 } },
  },
  {
    key: 'anger',
    category: 'mood',
    metric: {
      icon: 'heart-pulse',
      name: 'Anger',
      short_name: 'Anger',
      hint: 'How angry did you feel today?',
      better: 'lower',
    },
    // Optional: a day with nothing logged is "None", its lowest level.
    version: { type: 'level', when_blank: 'default' },
    levels: NONE_TO_HIGH(),
  },
  {
    key: 'sadness',
    category: 'mood',
    metric: {
      icon: 'face-neutral',
      name: 'Sadness',
      short_name: 'Sadness',
      hint: 'How sad did you feel today? · 0 = none at all',
      better: 'lower',
    },
    version: { type: 'scale', min: 0, max: 10, step: 0.25, required: 1 },
  },
];

/** Life events, by how many days before today they happened: [days ago, title, description, tags]. */
export const EVENTS: [number, string, string, string[]][] = [
  [
    140,
    'Started a new job',
    'First weeks at the new office. Long days while I learn how everything works.',
    ['work', 'change'],
  ],
  [118, 'Weekend in Lisbon', 'Two days of walking, good food and too little sleep.', ['travel', 'social']],
  [97, 'Caught the flu', 'Four days in bed, then a slow week back.', ['health']],
  [75, 'Moved to a new flat', 'Boxes everywhere for a week, but the commute is half as long.', ['change']],
  [52, 'Joined a running club', 'Tuesday and Saturday mornings.', ['health', 'social']],
  [31, 'Finished the online course', 'Certificate done after three months of evenings.', ['milestone', 'work']],
  [12, 'Parents came to stay', 'A full weekend of family.', ['social']],
];
