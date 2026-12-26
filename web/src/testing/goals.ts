// Every goal the creator can make, built by its own form and the repository's planner rather than by hand, so a kind of
// goal, a period or a rule for which days added there is in these tests too (redesign, step R.3c): each answer in the
// forms a user gives it, with every goal it offers, every period, every "which days", at least and at most, with and
// without an ideal, from the smallest target it takes to the largest. The store must hold the tests' metrics
// (seedStore), as the planner reads it.
import {
  ANSWERS,
  draftOfForm,
  GOALS_OF,
  liveLevels,
  newForm,
  withChange,
  type AnswerKind,
  type Form,
  type GoalKind,
} from '../editor/form';
import { previewOf } from '../editor/preview';
import type { MetricDef } from '../metrics/defs';
import { readDays, type DayLog } from '../metrics/reading';
import { ringOf, type Ring } from '../metrics/ring';
import { judgeSlips } from '../metrics/slips';
import type { Day } from '../model/types';

export interface GoalCase {
  name: string;
  answer: AnswerKind;
  kind: GoalKind;
  def: MetricDef;
}

/** Each answer in the forms a user gives it: the name of each, and what the form says. */
const FORMS: Record<AnswerKind, [string, Partial<Form>][]> = {
  bool: [
    ['optional', {}],
    ['blank', { blankPicked: 'blank' }],
    ['required', { blankPicked: 'required' }],
  ],
  number: [
    ['cups, +1', { plusOne: true, unit: 'cups' }],
    ['litres, blank', { unit: 'L', decimals: 2, amountStep: '0.25', blankPicked: 'blank' }],
    ['minutes, required, at most 90 a day', { unit: 'min', max: '90', blankPicked: 'required' }],
    ['a balance, from −20', { unit: '€', min: '-20', decimals: null, blankPicked: 'blank' }],
  ],
  scale: [
    ['0 to 10', {}],
    ['−5 to 5, required', { low: '-5', high: '5', step: '1', blankPicked: 'required' }],
  ],
  level: [
    ['optional', { blankPicked: 'default' }],
    ['blank', { blankPicked: 'blank' }],
  ],
};

/** The targets to try, from the smallest to the largest: the validator refuses the ones an answer can't have. */
const TARGETS = ['-5', '0', '1', '2.5', '7', '60', '100000'];
/** A number of days says two numbers: fewer of each day's own. */
const DAY_TARGETS = ['-5', '0', '7'];
const patch = <T>(...all: T[]) => all;

/** What each kind of goal can choose besides its numbers. */
function choices(answer: AnswerKind, kind: GoalKind): Partial<Form>[] {
  const which = patch<Partial<Form>>(
    { which: 'every' },
    { which: 'weekdays', weekdays: 1 },
    { which: 'weekdays', weekdays: 21 },
    { which: 'weekdays', weekdays: 64 },
    { which: 'every_n', everyDays: '2' },
    { which: 'every_n', everyDays: '10' },
    { which: 'every_n', everyDays: '365' },
  );
  const limits = patch<Partial<Form>>({ limit: 'at_least' }, { limit: 'at_most' });
  switch (kind) {
    case 'reach':
    case 'under':
    case 'between':
      return which;
    case 'total':
    case 'average':
      return limits.flatMap((l) => (['week', 'month', 'year'] as const).map((period) => ({ ...l, period })));
    case 'days': {
      const counts = limits.flatMap((l) =>
        patch<Partial<Form>>(
          { period: 'week', daysCount: '1' },
          { period: 'week', daysCount: '3' },
          { period: 'week', daysCount: '6' },
          { period: 'week', daysCount: '7' },
          { period: 'month', daysCount: '1' },
          { period: 'month', daysCount: '12' },
          { period: 'month', daysCount: '31' },
        ).map((c) => ({ ...c, ...l, ...(answer === 'bool' ? { which: 'count' as const } : {}) })),
      );
      if (answer === 'bool') return [...counts, ...which];
      return counts.flatMap((c) => [
        { ...c, condition: 'at_least' as const },
        { ...c, condition: 'at_most' as const },
      ]);
    }
    case 'none':
      return [{ strict: false }, { strict: true, blankPicked: 'default' }, { strict: true, blankPicked: 'blank' }];
  }
}

/** The numbers of a kind, with and without an ideal: some are refused, and left out. */
function numbers(answer: AnswerKind, kind: GoalKind, f: Form): Partial<Form>[] {
  const target = (t: string): Partial<Form> =>
    answer === 'level'
      ? { level: liveLevels(f)[Math.min(3, Math.max(0, Math.trunc(+t)))]!.id }
      : { target: t, targetHigh: String(+t + 5) };
  const targets =
    answer === 'bool'
      ? [{}]
      : answer === 'level'
        ? ['0', '1', '3'].map(target)
        : (kind === 'days' ? DAY_TARGETS : TARGETS).map(target);
  if (kind === 'none') return [{}];
  if (kind === 'between') return targets;
  const beyond = (t: Partial<Form>): Partial<Form>[] => {
    if (kind === 'days') return [t, { ...t, ideal: '7' }, { ...t, ideal: '0' }];
    if (answer === 'level') return [t, { ...t, idealLevel: liveLevels(f)[0]!.id }];
    return [t, { ...t, ideal: String(+t.target! * 1.5 + 0.5) }, { ...t, ideal: String(+t.target! / 2 - 0.5) }];
  };
  return targets.flatMap(beyond);
}

/** Every goal the creator accepts, on a metric whose first day is `from`. */
export function everyGoal(from: Day): GoalCase[] {
  const out: GoalCase[] = [];
  for (const answer of ANSWERS) {
    for (const [form, given] of FORMS[answer]) {
      const start = withChange(withChange(newForm('Test', from), { answer, answerPicked: true }), given);
      for (const kind of GOALS_OF[answer]) {
        for (const choice of choices(answer, kind)) {
          const chosen = withChange(withChange(start, { goal: kind }), choice);
          for (const n of numbers(answer, kind, chosen)) {
            const { draft, problems } = draftOfForm({ ...chosen, ...n });
            if (problems.length || !draft) continue;
            const { def } = previewOf(draft, from);
            if (!def) continue;
            out.push({ name: [answer, form, kind, ...words(choice), ...words(n)].join(' · '), answer, kind, def });
          }
        }
      }
    }
  }
  return out;
}

/** The ring of `day` as `today` sees it, from everything logged since `from`. */
export function ringAt(def: MetricDef, log: ReadonlyMap<Day, DayLog>, day: Day, today: Day, from: Day): Ring | null {
  const readings = readDays(def, from, today, log, today);
  return ringOf(def, day, today, { readings, slips: judgeSlips(def, readings, today).slips });
}

const words = (f: Partial<Form>): string[] => Object.entries(f).map(([k, v]) => `${k} ${String(v)}`);

/** The same metric with another first day: its first version, goal and levels begin there. */
export const startingOn = (def: MetricDef, day: Day): MetricDef => ({
  ...def,
  versions: def.versions.map((v) => ({ ...v, valid_from: day })),
  goals: def.goals.map((g) => ({ ...g, valid_from: day })),
  levels: def.levels.map((l) => (l.from_day === null ? l : { ...l, from_day: day })),
});
