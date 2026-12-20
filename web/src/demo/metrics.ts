// What the demo tracks: its groups, metrics and tags, and the life events its days follow. Written as the model's rows
// (ADR 0013), so the demo needs no config file. Coffee is a +1 metric: each cup is its own row.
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
  | 'water'
  | 'diet'
  | 'coffee'
  | 'alcohol'
  | 'tidy'
  | 'satisfaction'
  | 'happiness'
  | 'stress'
  | 'energy'
  | 'anger'
  | 'sadness';

export type DemoCategory = 'mind' | 'body' | 'home' | 'mood';

export const CATEGORIES: [DemoCategory, string][] = [
  ['mind', 'Mind & learning'],
  ['body', 'Body & health'],
  ['home', 'Home'],
  ['mood', 'Mood'],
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
  version: Partial<MetricVersionRow> & Pick<MetricVersionRow, 'type' | 'stat'>;
  goal?: Partial<MetricGoalRow>;
  /** A level metric's levels, from the lowest: [name, hint]. */
  levels?: [string, string | null][];
}

const perWeek = (floor: number | null, target: number | null): Partial<MetricGoalRow> => ({
  floor,
  target,
  period: 'week',
});
const daily = (floor: number | null, target: number | null): Partial<MetricGoalRow> => ({ floor, target });
const NONE_TO_HIGH = (hints: (string | null)[] = []): [string, string | null][] =>
  ['None', 'Low', 'Moderate', 'High'].map((name, i) => [name, hints[i] ?? null]);

export const METRICS: DemoMetric[] = [
  {
    key: 'study',
    category: 'mind',
    metric: { name: 'Focused study', short_name: 'Study', hint: 'Floor 5 h · target 8 h per week' },
    version: { type: 'number', stat: 'sum', unit: 'h', step: 0.5, min: 0, max: 16 },
    goal: perWeek(5, 8),
  },
  {
    key: 'reading',
    category: 'mind',
    metric: { name: 'Reading session', short_name: 'Reading', hint: 'Floor 3 · target 5 per week' },
    version: { type: 'bool', stat: 'count' },
    goal: perWeek(3, 5),
  },
  {
    key: 'journal',
    category: 'mind',
    metric: { name: 'Journal entry', short_name: 'Journal', hint: 'Floor 2 · target 4 per week' },
    version: { type: 'bool', stat: 'count' },
    goal: perWeek(2, 4),
  },
  {
    key: 'screenTime',
    category: 'mind',
    metric: {
      name: 'Phone screen time',
      short_name: 'Screen',
      required: 1,
      hint: "From your phone's screen-time page · type 3:45 or 3.75 · limit 4 h a day",
    },
    version: { type: 'number', stat: 'avg', unit: 'h', time_format: 'hm', step: 0.25, min: 0, max: 24 },
    goal: { target: 4, direction: 'at_most' },
  },
  {
    key: 'exercise',
    category: 'body',
    metric: { name: 'Exercise', short_name: 'Exercise', hint: 'Floor 3 · target 5 sessions per week' },
    version: { type: 'bool', stat: 'count' },
    goal: perWeek(3, 5),
  },
  {
    key: 'steps',
    category: 'body',
    metric: { name: 'Steps', short_name: 'Steps', hint: 'From your phone or watch · goal 4,500 a day on average' },
    version: { type: 'number', stat: 'avg', step: 500, min: 0, max: 100000, decimals: 0 },
    goal: daily(null, 4500),
  },
  {
    key: 'sleep',
    category: 'body',
    metric: {
      name: 'Sleep',
      short_name: 'Sleep',
      required: 1,
      hint: 'Hours slept last night · goal: 7.5 h or more on 5–7 nights a week',
    },
    version: { type: 'number', stat: 'countAtLeast', threshold: 7.5, unit: 'h', step: 0.5, min: 0, max: 14 },
    goal: perWeek(5, 7),
  },
  {
    key: 'water',
    category: 'body',
    metric: { name: 'Water', short_name: 'Water', hint: 'Litres today · floor 2, target 2.5 on average' },
    version: { type: 'number', stat: 'avg', unit: 'L', step: 0.25, min: 0, max: 6 },
    goal: daily(2, 2.5),
  },
  {
    key: 'diet',
    category: 'body',
    metric: {
      name: 'Diet',
      short_name: 'Diet',
      required: 1,
      hint: 'Rate today from 1 to 10 · floor 7, target 8 on average',
    },
    version: { type: 'scale', stat: 'avg', min: 1, max: 10, step: 0.25 },
    goal: daily(7, 8),
  },
  {
    key: 'coffee',
    category: 'body',
    metric: { name: 'Coffee', short_name: 'Coffee', hint: 'Cups today' },
    version: {
      type: 'number',
      stat: 'sum',
      input: 'increment',
      increment: 1,
      step: 1,
      min: 0,
      max: 20,
      decimals: 0,
      empty_value: 0,
    },
  },
  {
    key: 'alcohol',
    category: 'body',
    metric: {
      name: 'Alcohol',
      short_name: 'Alcohol',
      hint: 'Low: a drink or two · Moderate: a few beers, not drunk · High: more than that',
    },
    version: { type: 'level', stat: 'count', empty_value: 0, plain_count: 1, counts_as_done: 0 },
    levels: NONE_TO_HIGH([
      'No alcohol today',
      'A small amount: a drink or two',
      'A few beers or similar, without getting drunk',
      'A larger amount',
    ]),
  },
  {
    key: 'tidy',
    category: 'home',
    metric: { name: 'Tidied up', short_name: 'Tidy', hint: 'At least once per week' },
    version: { type: 'bool', stat: 'count' },
    goal: perWeek(1, null),
  },
  {
    key: 'satisfaction',
    category: 'mood',
    metric: {
      name: 'Satisfaction & peace',
      short_name: 'Satisf.',
      required: 1,
      hint: 'How calm and content did you feel today? · 0 = the worst possible day',
    },
    version: { type: 'scale', stat: 'avg', min: 0, max: 10, step: 0.25 },
  },
  {
    key: 'happiness',
    category: 'mood',
    metric: {
      name: 'Happiness & enjoyment',
      short_name: 'Happy',
      required: 1,
      hint: 'How much did you enjoy today? · 0 = the worst possible day',
    },
    version: { type: 'scale', stat: 'avg', min: 0, max: 10, step: 0.25 },
  },
  {
    key: 'stress',
    category: 'mood',
    metric: {
      name: 'Stress',
      short_name: 'Stress',
      required: 1,
      hint: 'How stressed did you feel today? · 0 = none at all',
    },
    version: { type: 'scale', stat: 'avg', min: 0, max: 10, step: 0.25 },
  },
  {
    key: 'energy',
    category: 'mood',
    metric: {
      name: 'Energy',
      short_name: 'Energy',
      hint: 'How much energy did you have today? · 0 = the worst possible day',
    },
    version: { type: 'scale', stat: 'avg', min: 0, max: 10 },
  },
  {
    key: 'anger',
    category: 'mood',
    metric: { name: 'Anger', short_name: 'Anger', required: 1, hint: 'How angry did you feel today?' },
    version: { type: 'level', stat: 'count', empty_value: 0, plain_count: 1, counts_as_done: 0 },
    levels: NONE_TO_HIGH(),
  },
  {
    key: 'sadness',
    category: 'mood',
    metric: {
      name: 'Sadness',
      short_name: 'Sadness',
      required: 1,
      hint: 'How sad did you feel today? · 0 = none at all',
    },
    version: { type: 'scale', stat: 'avg', min: 0, max: 10, step: 0.25 },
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
