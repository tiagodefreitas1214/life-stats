// Which year goals are refused, each problem at its field and with the key of its words, in both languages. Every kind
// passes as the rules describe it (docs/specs/year-goals.md), and so does every made-up one of testing/yearGoals.ts,
// which the other tests of this folder count on.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import en from '../locales/en.json';
import es from '../locales/es.json';
import type { YearGoalKind, YearGoalRow } from '../model/types';
import { goalExtremes } from '../testing/goalExtremes';
import { goalRows, randomYearGoal, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { fitsDecimals, validateYearGoal } from './validate';

/** A goal of each kind, as the rules' own examples. */
const GOOD: Record<string, () => YearGoalDef> = {
  sum: () =>
    yearGoal('sum', { target: 5000, unit: '€', reminders: 'thirds' }, [
      ['2027-02-03', 150],
      ['2027-02-04', -200],
    ]),
  'value at the end': () =>
    yearGoal('value', { counts: 'end', direction: 'down', start_value: 82, target: 75, unit: 'kg', decimals: 1 }, [
      ['2027-02-03', 80.5],
    ]),
  'value at some point, a time': () =>
    yearGoal('value', { counts: 'any', direction: 'down', target: 1470, time_format: 'ms', last_day: null }, [
      ['2027-02-03', 1500],
    ]),
  average: () => yearGoal('average', { direction: 'up', target: 8, decimals: 2 }, [['2027-02-03', 7.25]]),
  checklist: () =>
    yearGoal('checklist', { target: 1, last_day: null }, [
      ['Paella', '2027-02-03'],
      ['Ramen', null],
    ]),
  once: () => yearGoal('once', { done_on: '2027-04-25', done_words: 'I ran a marathon' }),
};

const words = (locale: typeof en | typeof es, code: string) =>
  (locale.issue as Record<string, string>)[code.replace('issue.', '')];

/** The fields and the codes of a goal's problems, each with its words in both languages. */
function problems(def: YearGoalDef): string[] {
  return validateYearGoal(def).map((i) => {
    for (const locale of [en, es]) {
      expect(words(locale, i.code), i.code).toBeTruthy();
      for (const [, name] of words(locale, i.code)!.matchAll(/\{\{(\w+)\}\}/g))
        expect(i.values, i.code).toHaveProperty(name!);
    }
    expect(i.reason).not.toBe('');
    return `${i.table}.${i.field} ${i.code.replace('issue.', '')}`;
  });
}

test.each(Object.keys(GOOD))('%s is accepted', (name) => {
  expect(problems(GOOD[name]!())).toEqual([]);
});

test('thousands of made-up goals are accepted', () => {
  const { next } = seeded(2027);
  const rows = goalRows();
  const kinds = new Set<string>();
  for (let i = 0; i < 4000; i++) {
    const def = randomYearGoal(next, rows);
    kinds.add(def.goal.kind + (def.goal.counts ?? '') + (def.goal.last_day === null ? ' open' : ''));
    const found = validateYearGoal(def);
    expect(found, JSON.stringify(def.goal)).toEqual([]);
  }
  expect([...kinds].sort()).toEqual(
    ['average', 'checklist', 'checklist open', 'once', 'once open', 'sum', 'sum open', 'valueany', 'valueany open', 'valueend'], // prettier-ignore
  );
});

test('the ones at the limits, which the browser tests draw, are accepted too', () => {
  for (const day of ['2026-12-26', '2028-02-29'])
    for (const def of goalExtremes(day)) expect(validateYearGoal(def), JSON.stringify(def.goal)).toEqual([]);
});

describe('what is refused', () => {
  type Case = [what: string, kind: keyof typeof GOOD, change: Partial<YearGoalRow>, problem: string];
  const CASES: Case[] = [
    ['a name of spaces', 'sum', { name: '  ' }, 'name nameLength'],
    ['a name too long', 'sum', { name: 'x'.repeat(61) }, 'name nameLength'],
    ['a "why" too long', 'sum', { why: 'x'.repeat(5001) }, 'why textLength'],
    ['an icon that is no name', 'sum', { icon: 'A book' }, 'icon iconFormat'],
    ['a colour that is no name', 'sum', { color: '#fff' }, 'color colorFormat'],
    ['a first day the calendar has not', 'sum', { first_day: '2027-02-29' }, 'first_day yearGoalDay'],
    ['a last day before the first', 'once', { last_day: '2026-12-31', done_on: null, done_words: null }, 'last_day yearGoalEndsFirst'], // prettier-ignore
    ['an average with no last day', 'average', { last_day: null }, 'last_day yearGoalNeedsEnd'],
    ['a value at the end with no last day', 'value at the end', { last_day: null }, 'last_day yearGoalNeedsEnd'],
    ['reminders with no last day', 'checklist', { reminders: 'half' }, 'reminders yearGoalReminders'],
    ['reminders of something done once', 'once', { reminders: 'half' }, 'reminders yearGoalReminders'],
    ['reminders spread from after the end', 'sum', { reminders_from: '2028-01-01' }, 'reminders_from yearGoalOutside'],
    ['a sum with no number', 'sum', { target: null }, 'target yearGoalNumber'],
    ['a sum up to 0', 'sum', { target: 0 }, 'target yearGoalAboveZero'],
    ['a number that is no number', 'sum', { target: Number.NaN }, 'target yearGoalLimit'],
    ['a number past the limit', 'sum', { target: 1e9 + 1 }, 'target yearGoalLimit'],
    ['more decimals than the goal has', 'sum', { target: 12.5 }, 'target yearGoalDecimals'],
    ['four decimals', 'average', { decimals: 4 }, 'decimals decimals'],
    ['no decimals said', 'average', { decimals: null }, 'decimals decimals'],
    ['a unit too long', 'sum', { unit: 'x'.repeat(13) }, 'unit unitLength'],
    ['an empty unit', 'sum', { unit: '' }, 'unit unitLength'],
    ['a sum that says which way is good', 'sum', { direction: 'up' }, 'direction yearGoalNotForKind'],
    ['an average that doesn’t', 'average', { direction: null }, 'direction yearGoalWay'],
    ['a value that doesn’t say when it counts', 'value at the end', { counts: null }, 'counts yearGoalCounts'],
    ['a sum that says when it counts', 'sum', { counts: 'end' }, 'counts yearGoalNotForKind'],
    ['a value at the end with no start', 'value at the end', { start_value: null }, 'start_value yearGoalStart'],
    ['a value that starts at its number', 'value at the end', { start_value: 75 }, 'start_value yearGoalStartPast'],
    ['a value that starts past it', 'value at the end', { start_value: 70 }, 'start_value yearGoalStartPast'],
    ['an average with a start', 'average', { start_value: 5 }, 'start_value yearGoalNotForKind'],
    ['a time with a unit', 'value at some point, a time', { unit: 'min' }, 'unit yearGoalTimeUnit'],
    ['a time with decimals', 'value at some point, a time', { decimals: 1 }, 'decimals yearGoalTimeWhole'],
    ['half a second', 'value at some point, a time', { target: 1470.5 }, 'target yearGoalTimeWhole'],
    ['a time below 0', 'value at some point, a time', { target: -1 }, 'target yearGoalTimeBelow'],
    ['a checklist with a unit', 'checklist', { unit: 'km' }, 'unit yearGoalNotForKind'],
    ['a checklist that asks for more than it has', 'checklist', { target: 3 }, 'target yearGoalAsked'],
    ['a checklist that asks for none', 'checklist', { target: 0 }, 'target yearGoalAsked'],
    ['a checklist that asks for one and a half', 'checklist', { target: 1.5 }, 'target yearGoalAsked'],
    ['something done once with a number', 'once', { target: 1 }, 'target yearGoalNotForKind'],
    ['a sum with the day of "I did it"', 'sum', { done_on: '2027-02-01' }, 'done_on yearGoalNotForKind'],
    ['done outside the term', 'once', { done_on: '2028-01-01' }, 'done_on yearGoalOutside'],
    ['words with no day', 'once', { done_on: null }, 'done_words yearGoalWords'],
    ['words of spaces', 'once', { done_words: ' ' }, 'done_words yearGoalEmpty'],
    ['words too long', 'once', { done_words: 'x'.repeat(121) }, 'done_words textLength'],
    ['abandoned on no day', 'sum', { abandoned_on: '2027-02-30' }, 'abandoned_on yearGoalDay'],
  ];
  test.each(CASES)('%s', (_, kind, change, problem) => {
    const def = GOOD[kind]!();
    expect(problems({ ...def, goal: { ...def.goal, ...change } })).toContain('year_goals.' + problem);
  });

  const written = (kind: YearGoalKind, over: Partial<YearGoalRow>, what: [string, number][]) =>
    problems(yearGoal(kind, over, what));

  test('an entry outside the term, the first and the last day being in it', () => {
    expect(written('sum', { target: 5 }, [['2027-01-01', 1], ['2027-12-31', 1]])).toEqual([]); // prettier-ignore
    expect(written('sum', { target: 5 }, [['2026-12-31', 1]])).toEqual(['goal_entries.day yearGoalOutside']);
    expect(written('sum', { target: 5 }, [['2028-01-01', 1]])).toEqual(['goal_entries.day yearGoalOutside']);
    expect(written('sum', { target: 5, last_day: null }, [['2031-01-01', 1]])).toEqual([]);
    expect(written('sum', { target: 5 }, [['2027-02-30', 1]])).toEqual(['goal_entries.day yearGoalDay']);
  });

  test('an entry with a number the goal can’t hold', () => {
    expect(written('sum', { target: 5 }, [['2027-02-01', 0]])).toEqual(['goal_entries.amount yearGoalZero']);
    expect(written('sum', { target: 5 }, [['2027-02-01', 1.5]])).toEqual(['goal_entries.amount yearGoalDecimals']);
    expect(written('sum', { target: 5 }, [['2027-02-01', 2e9]])).toEqual(['goal_entries.amount yearGoalLimit']);
    const time = { target: 60, time_format: 'hm' } as const;
    expect(written('sum', time, [['2027-02-01', -30]]), 'time taken back from a sum').toEqual([]);
    expect(written('average', { ...time, direction: 'up' }, [['2027-02-01', -30]])).toEqual([
      'goal_entries.amount yearGoalTimeBelow',
    ]);
    const balance = { target: 0, start_value: -2000, counts: 'end', direction: 'up' } as const;
    expect(written('value', balance, [['2027-02-01', -500]]), 'a value below 0').toEqual([]);
  });

  test('what another kind holds: entries in a checklist, items in a sum', () => {
    const list = GOOD.checklist!();
    const sum = GOOD.sum!();
    expect(problems({ ...list, entries: sum.entries.slice(0, 1) })).toEqual(['goal_entries.amount yearGoalNotForKind']);
    expect(problems({ ...sum, items: list.items.slice(0, 1) })).toEqual(['goal_items.name yearGoalNotForKind']);
  });

  test('a checklist has 1 to 100 items, each with a name, done within the term', () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => [`Item ${i}`, null] as [string, null]);
    expect(problems(yearGoal('checklist', {}, items(100)))).toEqual([]);
    expect(problems(yearGoal('checklist', {}, items(101)))).toEqual(['year_goals.items yearGoalItems']);
    expect(problems(yearGoal('checklist', {}, []))).toEqual(['year_goals.items yearGoalItems']);
    expect(problems(yearGoal('checklist', {}, [['', null]]))).toEqual(['goal_items.name nameLength']);
    expect(problems(yearGoal('checklist', {}, [['A', '2028-01-01']]))).toEqual(['goal_items.done_on yearGoalOutside']);
  });

  test('deleted entries and items are not looked at, nor counted', () => {
    const gone = { deleted_at: '2027-02-02T10:00:00.000Z' };
    const sum = yearGoal('sum', { target: 5 }, [['2020-01-01', 0]]);
    expect(problems({ ...sum, entries: sum.entries.map((e) => ({ ...e, ...gone })) })).toEqual([]);
    const list = yearGoal('checklist', { target: 1 }, [['A', null]]);
    expect(problems({ ...list, items: list.items.map((i) => ({ ...i, ...gone })) })).toEqual([
      'year_goals.items yearGoalItems',
      'year_goals.target yearGoalAsked',
    ]);
  });

  test('a file that brings something else in a text is refused, never an error of the program', () => {
    const def = GOOD.once!();
    const odd = { name: 5, why: 5, icon: 5, unit: 5, done_words: 5 } as unknown as Partial<YearGoalRow>;
    expect(() => validateYearGoal({ ...def, goal: { ...def.goal, ...odd } })).not.toThrow();
    const sum = GOOD.sum!();
    const texts = { target: '5000', first_day: 5, decimals: '0', unit: 5 } as unknown as Partial<YearGoalRow>;
    expect(validateYearGoal({ ...sum, goal: { ...sum.goal, ...texts } }).length).toBeGreaterThan(0);
  });
});

test('a number has as many decimals as it is written with', () => {
  for (const [n, d] of [
    [0.1, 1],
    [8.06, 2],
    [999999999.999, 3],
    [-0.25, 2],
    [5, 0],
  ] as const)
    // prettier-ignore
    expect([n, d, fitsDecimals(n, d)]).toEqual([n, d, true]);
  for (const [n, d] of [
    [0.1, 0],
    [8.06, 1],
    [0.0001, 3],
    [0.1 + 0.2, 1],
  ] as const)
    // prettier-ignore
    expect([n, d, fitsDecimals(n, d)]).toEqual([n, d, false]);
});
