// The Goal step's form loses no goal (redesign, step S3b.8a). The goals come from the model (testing/goals.ts), never
// from the form: row → cards and sentence → draft → the same row, for every goal the validator accepts; one that only a
// file can bring stays as it came; and every goal the creator of session 3a could make (testing/goals-session-3a.json,
// written by that creator) can still be made. Then what is typed stays with what it means, for every pair of changes.
import { beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { MetricDef } from '../metrics/defs';
import type { MetricGoalRow, MetricType } from '../model/types';
import { draftOf as storedDraft } from '../repository/edit';
import type { GoalFields, MetricDraft } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { everyGoal, onlyImported } from '../testing/goals';
import before from '../testing/goals-session-3a.json';
import { TestMetric } from '../testing/metric';
import { draftOfForm, formOfDraft, formOfNew, newForm, withChange, type Form } from './form';
import { cardsOf, countingOf, countingsOf, unsaidGoal, type Counting, type GoalCard } from './goalForm';
import { previewOf } from './preview';

const TODAY = '2026-12-08';
beforeEach(() => {
  fakeToday(TODAY);
  seedStore();
});

const COLUMNS = [
  'measure',
  'direction',
  'target',
  'target_high',
  'ideal',
  'period',
  'days_count',
  'days_limit',
  'weekdays',
  'every_days',
  'strict',
] as const satisfies readonly (keyof GoalFields)[];
type Row = Pick<MetricGoalRow, (typeof COLUMNS)[number]>;
const columnsOf = (g: Row): Row => Object.fromEntries(COLUMNS.map((c) => [c, g[c]])) as unknown as Row;

const drafted = (f: Form): MetricDraft => {
  const { draft, problems } = draftOfForm(f);
  expect(problems).toEqual([]);
  return draft!;
};
/** The goal row the planner writes for a form's metric. */
const rowOf = (f: Form): Row => {
  const { def, issues } = previewOf(drafted(f), TODAY);
  expect(issues).toEqual([]);
  return columnsOf(def!.goals[0]!);
};

describe('every goal the model accepts', () => {
  test('goes to a card and a sentence, and back to the same row', () => {
    const cases = everyGoal(TODAY);
    const seen = new Set<string>();
    for (const { name, def } of cases) {
      const stored = storedDraft(def);
      // As a new metric's: nothing of the stored goal to lean on, only the card and its sentence.
      const f = formOfNew(stored, TODAY, null);
      expect([f.goal, f.unsaid], name).toEqual([expect.any(String), null]);
      expect(cardsOf(f.answer), name).toContain(f.goal);
      expect(countingsOf(f), name).toContain(countingOf(f));
      expect(rowOf(f), name).toEqual(columnsOf(def.goals[0]!));
      // Editing, and touching nothing or something else.
      const edited = formOfDraft(stored, TODAY);
      expect(drafted(edited), name).toEqual(stored);
      expect(drafted(withChange(edited, { shortName: 'T' })).goal, name).toEqual(stored.goal);
      seen.add([f.answer, f.goal, countingOf(f)].join(' '));
    }
    // Every card and every way of counting is one of those goals: none offers what the model hasn't.
    const offered = (['bool', 'number', 'scale', 'level'] as const).flatMap((answer) =>
      cardsOf(answer).flatMap((goal) => countingsOf({ answer, goal }).map((c) => [answer, goal, c].join(' '))),
    );
    expect([...seen].sort()).toEqual(offered.sort());
    expect(cases.length).toBeGreaterThan(3000);
  });

  test('one that only a file can bring is said by no card, and stays as it came until one is chosen', () => {
    const cases = everyGoal(TODAY, { imported: true });
    expect(new Set(cases.map((c) => c.answer))).toEqual(new Set(['bool', 'number', 'scale', 'level']));
    for (const { name, def } of cases) {
      const stored = storedDraft(def);
      const f = formOfDraft(stored, TODAY);
      expect(f.goal, name).toBeNull();
      expect(unsaidGoal(f), name).toEqual(stored.goal);
      const renamed = drafted(withChange(f, { name: 'Another', important: true }));
      expect(renamed.goal, name).toEqual(stored.goal);
      // Another answer has no such goal; back to its own, it is there.
      const other = withChange(f, { answer: f.answer === 'bool' ? 'number' : 'bool' });
      expect(draftOfForm(other).draft?.goal, name).toBeNull();
      expect(drafted(withChange(other, { answer: f.answer })).goal, name).toEqual(stored.goal);
      // A card replaces it, and so does "No goal".
      expect(drafted(withChange(f, { goal: 'reach', target: '3' })).goal, name).not.toEqual(stored.goal);
      expect(drafted(withChange(f, { goal: null })).goal, name).toBeNull();
    }
  });

  test('a range no card can say follows a rating’s new range, as any goal does', () => {
    const m = new TestMetric();
    m.version(TODAY, { type: 'scale', min: 0, max: 10, step: 1 });
    m.goal(TODAY, { measure: 'average', direction: 'between', target: 4, target_high: 6, period: 'week' });
    const f = formOfDraft(storedDraft(m.def), TODAY);
    expect(drafted(withChange(f, { high: '20' })).goal).toMatchObject({ target: 8, target_high: 12, period: 'week' });
  });

  test('random numbers go back exactly as they were, however many decimals they have', () => {
    const random = seeded(1207);
    const pick = <T>(list: readonly T[]) => list[Math.floor(random.next() * list.length)]!;
    const cases = everyGoal(TODAY).filter((c) => c.def.goals[0]!.target !== null && c.answer === 'number');
    for (let run = 0; run < 400; run++) {
      const { def, name } = pick(cases);
      const goal = { ...def.goals[0]! };
      if (goal.target_high !== null) goal.target_high = goal.target! + random.next() * 5;
      goal.target = goal.target! + random.next() / 7;
      const stored = storedDraft({ ...def, goals: [goal] });
      const f = formOfDraft(stored, TODAY);
      expect(f.goal, name).not.toBeNull();
      expect(drafted(withChange(f, { name: 'Renamed' })).goal, name).toEqual(stored.goal);
    }
  });

  test('a goal on a level that isn’t offered any more stays on it while something else changes', () => {
    const m = new TestMetric();
    m.version(TODAY, { type: 'level', when_blank: 'blank' });
    ['None', 'Low', 'Some', 'High'].forEach((name) => m.level(name, name === 'Some' ? { retired_from: TODAY } : {}));
    m.goal(TODAY, { direction: 'at_most', target: 2, ideal: 0 });
    const stored = storedDraft(m.def);
    const f = withChange(formOfDraft(stored, TODAY), { name: 'Renamed' });
    expect(drafted(f).goal).toEqual(stored.goal);
  });
});

// ------------------------------------------------------------ what the creator of session 3a could make

type Saved = Row & { answer: MetricType; kind: string };
const SAVED = before.rows.map((r) => Object.fromEntries(before.columns.map((c, i) => [c, r[i]])) as unknown as Saved);

/** The choices a person makes on the Goal step for a goal: one card, one way of counting, then the sentence's boxes. */
function choicesFor(g: Saved, f: Form): Partial<Form>[] {
  const level = (score: number | null) => (score === null ? null : f.levels[score]!.id);
  const text = (n: number | null) => (n === null ? '' : String(n));
  const amount =
    g.answer === 'level' ? { level: level(g.target) } : g.answer === 'bool' ? {} : { target: text(g.target) };
  const which: Partial<Form> =
    g.weekdays !== null
      ? { which: 'weekdays', weekdays: g.weekdays }
      : g.every_days !== null
        ? { which: 'every_n', everyDays: String(g.every_days) }
        : { which: 'every' };
  const card = (goal: GoalCard, counting: Counting): Partial<Form>[] =>
    countingsOf({ answer: g.answer, goal }).length > 1 ? [{ goal }, { counting }] : [{ goal }];
  switch (g.kind) {
    case 'none':
      return [{ goal: 'none' }, { strict: g.strict === 1 }];
    case 'between':
      return [{ goal: 'between' }, amount, { targetHigh: text(g.target_high) }, which];
    case 'total':
    case 'average':
      return [
        ...card(g.direction === 'at_least' ? 'reach' : 'under', g.kind),
        { period: g.period as 'week' },
        amount,
        { ideal: text(g.ideal) },
      ];
    case 'days': {
      if (g.days_count === null) return [{ goal: 'reach' }, which];
      return [
        ...card(g.days_limit === 'at_least' ? 'reach' : 'under', 'days'),
        ...(g.answer === 'bool' && g.days_limit === 'at_least' ? [{ which: 'count' as const }] : []),
        { period: g.period as 'week' },
        { daysCount: String(g.days_count) },
        ...(g.answer === 'bool' ? [] : [{ condition: g.direction as 'at_least' }, amount]),
        { ideal: text(g.ideal) },
      ];
    }
    default:
      return [
        ...card(g.kind as GoalCard, 'day'),
        amount,
        which,
        g.answer === 'level' ? { idealLevel: level(g.ideal) } : { ideal: text(g.ideal) },
      ];
  }
}

test('every goal the creator of session 3a could make is still made, choice by choice', () => {
  expect(SAVED.length).toBe(1202);
  for (const g of SAVED) {
    const start = withChange(newForm('Test', TODAY), { answer: g.answer, answerPicked: true });
    // Limits wide enough for every number of the list, as each was made on an answer that took it.
    const wide = withChange(start, g.answer === 'scale' ? { low: '-5', high: '10' } : { min: '-20', decimals: null });
    const f = choicesFor(g, wide).reduce(withChange, wide);
    expect(rowOf(f), JSON.stringify(g)).toEqual(columnsOf(g));
  }
});

// ------------------------------------------------------------ there and back

interface Stop {
  want: Partial<Form>;
  /** What is typed there. */
  typed: Partial<Form>;
}
/** Each goal an answer can have, with something typed in every box of its sentence; `n` makes each stop's its own. */
function stopsOf(answer: MetricType): Stop[] {
  let n = 0;
  const periods = (counting: Counting) =>
    counting === 'day' ? [{}] : counting === 'days' ? ['week', 'month'] : ['week', 'month', 'year'];
  return cardsOf(answer).flatMap((goal) =>
    countingsOf({ answer, goal }).flatMap((counting) =>
      periods(counting).map((period) => {
        n += 1;
        const want = { goal, counting, ...(typeof period === 'string' ? { period: period as 'week' } : {}) };
        const typed: Partial<Form> = {
          target: String(n),
          targetHigh: String(n + 100),
          ideal: String(n + 200),
          daysCount: String((n % 6) + 1),
          condition: n % 2 ? 'at_least' : 'at_most',
        };
        return { want, typed };
      }),
    ),
  );
}

/** What each box of a sentence counts, in words: the rule of the prompt, written apart from the form's own. */
function counts(answer: MetricType, w: Partial<Form>): Partial<Record<keyof Form, string>> {
  if (w.goal === 'none') return {};
  const amounts = answer === 'number' || answer === 'scale';
  const amount = w.counting === 'total' ? 'in total a ' + w.period : 'a day';
  if (w.goal === 'between') return { target: amount, targetHigh: amount };
  if (w.counting === 'days') {
    const days = 'days a ' + w.period;
    const each = { ...(amounts ? { target: amount } : {}), ...(answer === 'bool' ? {} : { condition: w.goal! }) };
    return { ...each, daysCount: days, ideal: days + w.goal };
  }
  return amounts ? { target: amount, ideal: amount + w.goal } : {};
}

describe('changing the card, the way it is counted or the period', () => {
  const start = (answer: MetricType) => withChange(newForm('Test', TODAY), { answer, answerPicked: true });

  test.each(['bool', 'number', 'scale', 'level'] as const)('%s: there and back finds what was typed', (answer) => {
    const stops = stopsOf(answer);
    for (const a of stops) {
      const at = withChange(withChange(start(answer), a.want), a.typed);
      for (const b of stops) {
        // Only looking: back there, the metric is the same one, which way is good and how it sums up too.
        const looked = withChange(at, b.want);
        const back = withChange(looked, a.want);
        const where = JSON.stringify([a.want, b.want]);
        expect(drafted(back), where).toEqual(drafted(at));
        // Typing there too: only a box that counts the same thing in both has the new number.
        const [here, there] = [counts(answer, a.want), counts(answer, b.want)];
        const boxes = Object.fromEntries(Object.entries(b.typed).filter(([box]) => box in there));
        const typed = withChange(withChange(looked, boxes), a.want);
        for (const [box, meaning] of Object.entries(here) as [keyof Form, string][]) {
          const shared = there[box] === meaning;
          expect([box, typed[box]], where).toEqual([box, (shared ? b : a).typed[box]]);
          // And what is there on arriving is the same number, only where it counts the same.
          if (there[box] && box !== 'condition') {
            const untyped = box === 'daysCount' ? '3' : '';
            expect([box, looked[box]], where).toEqual([box, shared ? a.typed[box] : untyped]);
          }
        }
      }
    }
  });

  test('a day’s amount stays, a week’s never becomes a day’s, and an ideal stays on its side', () => {
    const study = [
      { goal: 'reach', counting: 'total' },
      { target: '5', ideal: '8' },
    ] as const;
    const f = study.reduce<Form>(withChange, start('number'));
    expect(withChange(f, { counting: 'average' })).toMatchObject({ target: '', ideal: '' });
    expect(withChange(f, { period: 'month' })).toMatchObject({ target: '', ideal: '' });
    const daily = withChange(withChange(f, { counting: 'day' }), { target: '7', ideal: '8' });
    expect(withChange(daily, { counting: 'average' })).toMatchObject({ target: '7', ideal: '8' });
    expect(withChange(daily, { goal: 'under' })).toMatchObject({ target: '7', ideal: '' });
    expect(withChange(daily, { goal: 'between' })).toMatchObject({ target: '7', targetHigh: '' });
    expect(withChange(withChange(daily, { goal: null }), { goal: 'reach' })).toMatchObject({ target: '7', ideal: '8' });
    expect(withChange(withChange(daily, { counting: 'days' }), { counting: 'total' })).toMatchObject({ target: '5' });
  });

  test('a year isn’t a period for a number of days: a week is, and the year waits', () => {
    const year = withChange(start('number'), { goal: 'reach', counting: 'average', period: 'year' });
    const days = withChange(year, { counting: 'days' });
    expect(days.period).toBe('week');
    expect(withChange(days, { counting: 'average' }).period).toBe('year');
  });

  test('a yes or no: "Stay under" counts days, and "Get to" finds its weekdays again', () => {
    const days = withChange(start('bool'), { goal: 'reach' });
    expect(days).toMatchObject({ which: 'count', daysCount: '3', period: 'week' });
    const set = withChange(days, { which: 'weekdays', weekdays: 21 });
    const few = withChange(set, { goal: 'under' });
    expect(rowOf(few)).toMatchObject({ days_count: 3, days_limit: 'at_most', weekdays: null });
    expect(rowOf(withChange(few, { goal: 'reach' }))).toMatchObject({ days_count: null, weekdays: 21 });
  });

  test('a metric that says neither way is good still does when its goal is as it was', () => {
    const m = new TestMetric({ better: 'neither' });
    m.version(TODAY, { type: 'number', min: 0 });
    m.goal(TODAY, { target: 5 });
    const stored = storedDraft(m.def);
    const f = formOfDraft(stored, TODAY);
    const under = withChange(f, { goal: 'under' });
    expect(under.better).toBe('lower');
    expect(drafted(withChange(under, { goal: 'reach' }))).toEqual(stored);
  });
});

/** The list says what a goal is without the form: a kind of goal the model gains must be put in one of the two. */
test('every goal of session 3a is one the screens offer, not one only a file brings', () => {
  for (const g of SAVED) expect(onlyImported(g as unknown as MetricGoalRow, g.answer)).toBe(false);
  const def: MetricDef = everyGoal(TODAY)[0]!.def;
  expect(onlyImported({ ...def.goals[0]!, direction: 'between', measure: 'total' }, 'number')).toBe(true);
});
