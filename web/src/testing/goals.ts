// Every goal the model accepts, for the tests that must hold for all of them (redesign, steps R.3c and S3b.8a): goal
// rows made here directly, on each answer in the forms a user gives it, and kept when the validator's own two checks
// take them. Nothing comes from the editor: a goal its form lost would then be missing from the tests too, and they
// would pass. Every direction, measure, period and rule for which days, with and without an ideal, from the smallest
// target to the largest.
import { goalKind, type GoalKind } from '../metrics/goals';
import type { MetricDef } from '../metrics/defs';
import { readDays, type DayLog } from '../metrics/reading';
import { ringOf, type Ring } from '../metrics/ring';
import { judgeSlips } from '../metrics/slips';
import { goalFitProblems, goalShapeProblems } from '../metrics/validate';
import type { Better, Day, MetricGoalRow, MetricRow, MetricType, MetricVersionRow } from '../model/types';
import { TestMetric } from './metric';

export interface GoalCase {
  name: string;
  answer: MetricType;
  kind: GoalKind;
  def: MetricDef;
}

type Version = Partial<MetricVersionRow>;
type Goal = Partial<MetricGoalRow>;

/** Each answer in the forms a user gives it: the name of each, and its version's columns. */
const ANSWERS: [MetricType, string, Version][] = [
  ['bool', 'optional', { when_blank: 'default' }],
  ['bool', 'blank', { when_blank: 'blank' }],
  ['bool', 'required', { when_blank: 'default', required: 1 }],
  ['number', 'cups, +1', { input: 'increment', increment: 1, unit: 'cups', min: 0, decimals: 0 }],
  ['number', 'litres, blank', { unit: 'L', min: 0, step: 0.25, decimals: 2, when_blank: 'blank' }],
  ['number', 'minutes, required, at most 90 a day', { unit: 'min', min: 0, max: 90, decimals: 0, required: 1 }],
  ['number', 'a balance, from −20', { unit: '€', min: -20, when_blank: 'blank' }],
  ['scale', '0 to 10', { min: 0, max: 10, step: 0.25, when_blank: 'blank' }],
  ['scale', '−5 to 5, required', { min: -5, max: 5, step: 1, when_blank: 'blank', required: 1 }],
  ['level', 'optional', { when_blank: 'default' }],
  ['level', 'blank', { when_blank: 'blank' }],
];
const LEVELS = ['None', 'Low', 'Moderate', 'High'];

/** The targets to try, from the smallest to the largest: the validator refuses the ones an answer can't have. */
const TARGETS = [-5, 0, 1, 2.5, 7, 60, 100000];
/** A number of days says two numbers: fewer of each day's own. */
const DAY_TARGETS = [-5, 0, 7];
/** The two answers whose targets are places, not amounts: a yes, and a level. */
const PLACES: Partial<Record<MetricType, number[]>> = { bool: [1], level: [0, 1, 3] };

const WHICH_DAYS: Goal[] = [
  {},
  { weekdays: 1 },
  { weekdays: 21 },
  { weekdays: 64 },
  { every_days: 2 },
  { every_days: 10 },
  { every_days: 365 },
];
const DAYS_A_PERIOD: Goal[] = (['at_least', 'at_most'] as const).flatMap((days_limit) => [
  ...[1, 3, 6, 7].map((days_count) => ({ period: 'week' as const, days_count, days_limit })),
  ...[1, 12, 31].map((days_count) => ({ period: 'month' as const, days_count, days_limit })),
]);
const SUMMED: Goal[] = (['total', 'average'] as const).flatMap((measure) =>
  (['week', 'month', 'year'] as const).map((period) => ({ measure, period })),
);

/** Every goal's columns with an answer's numbers, the ones it doesn't accept too: the checks say which are kept. */
function* everyRow(answer: MetricType): Generator<Goal> {
  for (const over of [...WHICH_DAYS, ...DAYS_A_PERIOD, ...SUMMED]) {
    const days = over.days_count !== undefined;
    for (const target of PLACES[answer] ?? (days ? DAY_TARGETS : TARGETS)) {
      const ideals = days ? [null, 7, 0] : [null, target * 1.5 + 0.5, target / 2 - 0.5, ...(PLACES[answer] ? [0] : [])];
      for (const direction of ['at_least', 'at_most'] as const) {
        for (const ideal of new Set(ideals)) yield { ...over, direction, target, ideal };
      }
      yield { ...over, direction: 'between', target, target_high: target + 5 };
    }
  }
  yield { direction: 'none', target: null };
  yield { direction: 'none', target: null, strict: 1 };
}

/** Which way a goal says is good: more of what it asks for, less of it, or neither. */
function betterOf(g: MetricGoalRow): Better {
  if (g.direction === 'between') return 'neither';
  if (g.direction === 'none') return 'lower';
  const more = (g.direction === 'at_least') === (g.days_limit !== 'at_most');
  return more ? 'higher' : 'lower';
}

/**
 * True for a goal only an imported file can bring: the model takes a range counted in total, on average or by days, an
 * ideal beside a yes, and one that is no level's place, and no screen ever offered them. Said here in the model's own
 * words, never the editor's.
 */
export const onlyImported = (g: MetricGoalRow, answer: MetricType): boolean =>
  (g.direction === 'between' && (g.measure !== 'day' || g.days_count !== null)) ||
  (g.ideal !== null && g.days_count === null && (answer === 'bool' || (answer === 'level' && !(g.ideal in LEVELS))));

const words = (goal: Goal): string[] => Object.entries(goal).flatMap(([k, v]) => (v === null ? [] : [`${k} ${v}`]));

/** Every goal the model accepts, on a metric whose first day is `from`; those only a file can bring when asked for. */
export function everyGoal(from: Day, { imported = false } = {}): GoalCase[] {
  const out: GoalCase[] = [];
  for (const [answer, form, version] of ANSWERS) {
    for (const goal of everyRow(answer)) {
      const m = new TestMetric();
      const v = m.version(from, { type: answer, ...version });
      if (answer === 'level') LEVELS.forEach((name) => m.level(name));
      const g = m.goal(from, goal);
      if (goalShapeProblems(g).length || goalFitProblems(g, v, m.levels).length) continue;
      if (onlyImported(g, answer) !== imported) continue;
      const summary = g.measure === 'day' ? (v.input === 'increment' ? 'total' : 'average') : g.measure;
      const says: Partial<MetricRow> = { better: betterOf(g), summary: answer === 'number' ? summary : null };
      Object.assign(m.metric, says);
      out.push({ name: [answer, form, ...words(goal)].join(' · '), answer, kind: goalKind(g), def: m.def });
    }
  }
  return out;
}

/** The ring of `day` as `today` sees it, from everything logged since `from`. */
export function ringAt(def: MetricDef, log: ReadonlyMap<Day, DayLog>, day: Day, today: Day, from: Day): Ring | null {
  const readings = readDays(def, from, today, log, today);
  return ringOf(def, day, today, { readings, slips: judgeSlips(def, readings, today).slips });
}

/** The same metric with another first day: its first version, goal and levels begin there. */
export const startingOn = (def: MetricDef, day: Day): MetricDef => ({
  ...def,
  versions: def.versions.map((v) => ({ ...v, valid_from: day })),
  goals: def.goals.map((g) => ({ ...g, valid_from: day })),
  levels: def.levels.map((l) => (l.from_day === null ? l : { ...l, from_day: day })),
});
