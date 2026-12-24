// "Extremes": a second made-up profile for the tests, beside the demo, with what a person may do and the demo doesn't:
// the longest names (one with no space to break at) and units, the largest and the smallest numbers, 10 levels with long
// names, a rating from −5 to 5, three decimals, a goal of once a month, a goal of 100,000,000, one weekday alone, 365
// days between two times, and one of each kind of goal. What works for the demo's metrics only breaks here.
import { logOf, TestMetric, typed, picked } from './metric';
import type { DayLog } from '../metrics/reading';
import type { Day, MetricGoalRow, MetricRow, MetricVersionRow } from '../model/types';
import { addDays, eachDay } from '../metrics/calendar';

export interface Extreme {
  m: TestMetric;
  log: ReadonlyMap<Day, DayLog>;
}

/** 60 characters, the most a name may have. */
const long = (start: string) => (start + ' and everything that goes with it, every day of the whole year').slice(0, 60);
const UNBROKEN = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte';
const UNIT = 'kilocalories'; // 12 characters, the most a unit may have

interface Shape {
  metric: Partial<MetricRow>;
  version: Partial<MetricVersionRow>;
  goal?: Partial<MetricGoalRow>;
  /** Its value on a day, the newest being 0; null for nothing logged. For levels, the level's place. */
  value: (ago: number) => number | null;
  levels?: number;
}

const SHAPES: Shape[] = [
  {
    metric: { name: UNBROKEN, icon: 'dumbbell' },
    version: { type: 'bool', yes_label: 'I went and I trained the whole hour', no_label: 'Not today, I was too tired' },
    goal: { target: 1, days_count: 1, days_limit: 'at_least', period: 'month', ideal: 31 },
    value: (ago) => (ago === 9 ? 1 : null),
  },
  {
    metric: { name: long('Energy burned in training'), icon: 'zap', summary: 'total' },
    version: { unit: UNIT, decimals: 3, max: 999_999_999.999, step: 0.001 },
    goal: { measure: 'total', period: 'week', target: 100_000_000.5, ideal: 999_999_999.999 },
    value: (ago) => (ago % 3 ? 999_999.999 : 0.001),
  },
  {
    metric: { name: long('Steps'), icon: 'footprints', summary: 'total' },
    version: { unit: UNIT, decimals: 0, input: 'increment', increment: 1_000_000 },
    goal: { direction: 'at_most', measure: 'total', period: 'year', target: 1 },
    value: (ago) => (ago % 5 ? null : 3_000_000),
  },
  {
    metric: { name: long('Balance'), summary: 'total' },
    version: { unit: '€', decimals: 2, min: -999_999_999 },
    goal: { measure: 'total', period: 'month', target: -1_000_000 },
    value: (ago) => (ago % 2 ? -999_999.99 : 0.01),
  },
  {
    metric: { name: long('Mood'), icon: 'face-slightly-smiling' },
    version: {
      type: 'scale',
      min: -5,
      max: 5,
      step: 0.25,
      min_label: 'The worst I can remember',
      max_label: 'The best',
    },
    goal: { measure: 'average', period: 'month', target: 0, ideal: 4.75 },
    value: (ago) => ((ago * 7) % 41) / 4 - 5,
  },
  {
    metric: { name: long('Tiredness') },
    version: { type: 'scale', min: 0, max: 1000, step: 1 },
    goal: { direction: 'at_most', measure: 'average', period: 'week', target: 0 },
    value: (ago) => (ago % 4 ? 0 : 1000),
  },
  {
    metric: { name: long('Screen time'), icon: 'smartphone' },
    version: { unit: 'h', time_format: 'hm', max: 24 },
    goal: { direction: 'at_most', target: 0.25, ideal: 0 },
    value: (ago) => (ago % 2 ? 23.75 : 0),
  },
  {
    metric: { name: long('Trace of iron'), icon: 'droplet' },
    version: { unit: 'mg', decimals: 3, when_blank: 'last' },
    goal: { direction: 'between', target: 0.001, target_high: 0.002 },
    value: (ago) => (ago % 6 === 2 ? 0.0015 : ago % 6 === 5 ? 9 : null),
  },
  {
    metric: { name: long('Changed the filter'), icon: 'spray-can' },
    version: { type: 'bool' },
    goal: { target: 1, every_days: 365 },
    value: (ago) => (ago === 30 ? 1 : null),
  },
  {
    metric: { name: long('Cigarettes'), icon: 'cigarette' },
    version: { type: 'bool', required: 1 },
    goal: { direction: 'none', strict: 1 },
    value: () => 0,
  },
  {
    metric: { name: long('Read on Sundays'), icon: 'book-open' },
    version: { unit: 'pages', decimals: 0 },
    goal: { target: 1, ideal: 1_000_000, weekdays: 64 },
    value: (ago) => (ago % 2 ? 1_000_000 : null),
  },
  {
    metric: { name: long('How I slept'), icon: 'moon' },
    version: { type: 'level' },
    goal: { direction: 'at_most', target: 0 },
    levels: 10,
    value: (ago) => ago % 10,
  },
  // Without a goal: one of each small drawing.
  { metric: { name: 'X' }, version: { type: 'bool' }, value: (ago) => (ago % 3 ? null : 1) },
  {
    metric: { name: long('Stars I counted'), icon: 'sprout', summary: 'total' },
    version: { unit: UNIT, decimals: 0, input: 'increment', increment: 1 },
    value: (ago) => (ago % 2 ? 999_999_999 : 1),
  },
  {
    metric: { name: long('Weight'), icon: 'weight' },
    version: { unit: 'kg', decimals: 3, when_blank: 'last' },
    value: (ago) => 500.125 - ago * 0.001,
  },
  {
    metric: { name: long('Pain'), icon: 'heart-pulse' },
    version: { type: 'scale', min: -5, max: 5, step: 1, required: 1 },
    value: (ago) => (ago % 2 ? -5 : 5),
  },
  {
    metric: { name: long('How the day went') },
    version: { type: 'level', required: 1 },
    levels: 10,
    value: (ago) => 9 - (ago % 10),
  },
];

/** The metrics, begun `days` before `today`, with what was logged on each day up to and including today. */
export function extremes(today: Day, days = 60): Extreme[] {
  const from = addDays(today, -days);
  return SHAPES.map((s, position) => {
    const m = new TestMetric({ position, ...s.metric });
    const v = m.version(from, s.version);
    const levels = Array.from({ length: s.levels ?? 0 }, (_, i) =>
      m.level(`${i + 1}. A level whose name takes all it may`.slice(0, 40)),
    );
    if (s.goal) m.goal(from, s.goal);
    const entries = eachDay(from, today).flatMap((day, i): [Day, DayLog][] => {
      const n = s.value(days - i);
      if (n === null) return [];
      return [[day, { value: levels.length ? picked(v, levels[n]!) : typed(v, n) }]];
    });
    return { m, log: logOf(Object.fromEntries(entries)) };
  });
}
