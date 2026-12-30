// What the box and the messages of a goal say, on what the repository's planner answers: each sentence of "Writing in a goal"
// (docs/specs/design/goals.md), in both languages.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Piece } from '../../editor/entries';
import type { YearGoalDef } from '../../goals/defs';
import { readYearGoal } from '../../goals/reading';
import { setLanguage } from '../../i18n';
import type { YearGoalStep } from '../../repository/types';
import { effectOfStep } from '../../repository/yearGoalWriting';
import { fakeToday } from '../../testing/clock';
import { goalRows, goalWorld, yearGoal } from '../../testing/yearGoals';
import { effectSaid, itemSaid, lastSaid, lostSaid, progressSaid } from './boxSay';
import type { Box } from './session';

const NOW = '2027-07-17';
beforeEach(() => fakeToday(NOW));
afterEach(() => void setLanguage('en'));

const plain = (pieces: readonly Piece[] | null) => pieces && pieces.map((p) => p.text).join('');
const does = (def: YearGoalDef, step: YearGoalStep) =>
  effectSaid(def, step, effectOfStep(def.goal.id, step, goalWorld([def], NOW)), NOW).map(plain);
const add = (def: YearGoalDef, amount: number, day = NOW) => does(def, { do: 'addEntry', entry: { day, amount } });
const total = (def: YearGoalDef, n: number) => does(def, { do: 'setTotal', total: { total: n, day: NOW } });

const saved = yearGoal('sum', { target: 5000, unit: '€' }, [['2027-02-01', 2150]]);
const weight = (...written: [string, number][]) =>
  yearGoal(
    'value',
    { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 },
    written,
  );
const marks = (...written: number[]) =>
  yearGoal(
    'average',
    { target: 8, direction: 'up', decimals: 1 },
    written.map((n) => ['2027-02-01', n] as const),
  );

/** A sum with a note in some of what was written. */
function noted(...written: [string, number, string?][]): YearGoalDef {
  const def = yearGoal(
    'sum',
    { target: 5, unit: 'countries' },
    written.map(([day, n]) => [day, n] as const),
    goalRows(),
  );
  return { ...def, entries: def.entries.map((e, i) => ({ ...e, note: written[i]![2] ?? '' })) };
}

describe('what "Done" will do', () => {
  test('a sum says what there will be, and that it is reached with it', () => {
    expect(add(saved, 200)).toEqual(['You will have 2,350 €']);
    expect(add(saved, -200)).toEqual(['You will have 1,950 €']);
    expect(add(saved, 2850)).toEqual(['You will have 5,000 €', 'With this you reach it.']);
    // Counted one by one, with what it is out of: never "1 countries".
    expect(total(noted(), 1)).toEqual(['You will have 1 of 5 countries']);
  });

  test('a value says what is left', () => {
    expect(add(weight(['2027-06-01', 77.6]), 77.1)).toEqual(['2.1 kg to go']);
    expect(add(weight(), 74.8)).toEqual(['With this you get to 75 kg']);
    // Written before the last one, it changes nothing of where the goal is.
    expect(add(weight(['2027-06-01', 77.6]), 80, '2027-05-01')).toEqual(['2.6 kg to go']);
  });

  test('an average, from where to where', () => {
    expect(add(marks(8.2, 8.4, 7.8, 8.4), 7.5)).toEqual(['The average will go from 8.2 to 8.06']);
    expect(add(marks(8), 8)).toEqual(['The average stays at 8']);
    expect(add(marks(), 7.5)).toEqual(['The average will be 7.5']);
    // One that isn't enough is never said as if it were.
    expect(add(marks(8, 8), 7.9)).toEqual(['The average will go from 8 to 7.97']);
  });

  test('a lower total says what it takes back: by its note or its day, how many more, and what is left of the last', () => {
    const trips = noted(['2027-03-02', 1, 'Malta'], ['2027-05-08', 1], ['2027-06-14', 1, 'Norway']);
    expect(total(trips, 2)).toEqual(['Norway, 14 Jun, goes']);
    expect(total(trips, 0)).toEqual(['Norway, 14 Jun, and 2 more go']);
    expect(total(noted(['2027-03-02', 1], ['2027-05-08', 1]), 1)).toEqual(['The one from 8 May goes']);
    expect(total(noted(['2027-03-02', 1], ['2027-05-08', 1]), 0)).toEqual(['The one from 8 May and 1 more go']);
    expect(total(noted(['2027-03-02', 3, 'Two at once']), 2)).toEqual(['Two at once, 2 Mar, stays at 2']);
    expect(total(noted(['2027-03-02', 3], ['2027-05-08', 1]), 2)).toEqual([
      'The one from 8 May goes',
      'The one from 2 Mar stays at 2',
    ]);
  });

  test('and that the goal stops being reached', () => {
    const reached = noted(['2027-03-02', 4], ['2027-06-14', 1, 'Norway']);
    expect(total(reached, 4)).toEqual(['Norway, 14 Jun, goes', 'It stops being reached.']);
  });

  test('done or not says nothing more: its button does', () => {
    expect(does(yearGoal('once'), { do: 'finish', done: { day: NOW } })).toEqual(['With this you reach it.']);
  });

  test('a total nobody touched says what was written last', () => {
    expect(plain(lastSaid(noted(['2027-06-14', 1, 'Norway'], ['2027-03-02', 1, 'Malta']), NOW))).toBe('Latest: Malta, 2 Mar'); // prettier-ignore
    expect(plain(lastSaid(noted(['2027-06-14', 1]), NOW))).toBe('Latest: 14 Jun');
    expect(lastSaid(noted(), NOW)).toBeNull();
    // The note is the user's: it is never translated.
    expect(lastSaid(noted(['2027-06-14', 1, 'Norway']), NOW)!.find((p) => p.user)?.text).toBe('Norway');
  });

  test('in Spanish', async () => {
    await setLanguage('es');
    expect(add(saved, 200)).toEqual(['Llevarás 2.350 €']);
    expect(add(marks(8.2, 8.4, 7.8, 8.4), 7.5)).toEqual(['La media pasará de 8,2 a 8,06']);
    expect(add(weight(['2027-06-01', 77.6]), 77.1)).toEqual(['Faltarán 2,1 kg']);
    expect(add(weight(['2027-06-01', 77.6]), 76)).toEqual(['Faltará 1 kg']);
    const trips = noted(['2027-03-02', 1], ['2027-05-08', 1], ['2027-06-14', 1, 'Noruega']);
    expect(total(trips, 2)).toEqual(['Se quita Noruega, 14 jun']);
    expect(total(trips, 1)).toEqual(['Se quitan Noruega, 14 jun, y 1 más']);
    expect(total(trips, 5)).toEqual(['Llevarás 5 de 5 countries', 'Con esto la logras.']);
    expect(plain(lastSaid(trips, NOW))).toBe('Lo último: Noruega, 14 jun');
  });
});

describe('what was done', () => {
  const said = (def: YearGoalDef) => progressSaid(def, readYearGoal(def, NOW), NOW);

  test('is the number of the goal, whole', () => {
    expect(said(yearGoal('sum', { target: 12, unit: 'books' }, [['2027-02-01', 8]]))).toBe('8 of 12 books');
    expect(said(saved)).toBe('2,150 € of 5,000 €');
    expect(said(weight(['2027-06-01', 77.1]))).toBe('77.1 kg, 2.1 kg to go');
    expect(said(weight(['2027-06-01', 75]))).toBe('75 kg, goal 75 kg');
    expect(said(marks(8.2, 8.4, 7.8, 8.4, 7.5))).toBe('8.06 on average, 5 results');
    // All of it taken back, and no number to start from.
    expect(said(yearGoal('value', { target: 75, direction: 'down', counts: 'any', unit: 'kg' }))).toBe('75 kg is the goal'); // prettier-ignore
  });

  test('an item says the day it was done, with its year when it isn’t this one', () => {
    expect(plain(itemSaid('Dublin', NOW, NOW))).toBe('Dublin, done today');
    expect(plain(itemSaid('Dublin', '2027-07-10', NOW))).toBe('Dublin, done on 10 July');
    expect(plain(itemSaid('Dublin', '2026-07-10', NOW))).toBe('Dublin, done on 10 July 2026');
  });
});

describe('what closing a box would lose', () => {
  const amount = (over: Partial<Extract<Box, { kind: 'amount' }>> = {}): Box => ({ kind: 'amount', way: 1, n: null, day: NOW, note: '', ...over }); // prettier-ignore
  const whole = (n: number | null, note = ''): Box => ({ kind: 'total', n, day: NOW, note });

  test('its number, else its note; and nothing for a day or a way alone', () => {
    expect(lostSaid(saved, amount(), amount({ n: 200 }))).toBe('200 €');
    expect(lostSaid(saved, amount(), amount({ n: 200, way: -1 }))).toBe('-200 €');
    expect(lostSaid(saved, amount(), amount({ note: 'June' }))).toBe('your note');
    expect(lostSaid(saved, amount(), amount({ note: '  ' }))).toBeNull();
    expect(lostSaid(saved, amount(), amount({ way: -1, day: '2027-07-01' }))).toBeNull();
    expect(lostSaid(noted(), whole(3), whole(3))).toBeNull();
    expect(lostSaid(noted(), whole(3), whole(2))).toBe('2');
  });

  test('the words of "I did it", once they are others', () => {
    const done = (words: string): Box => ({ kind: 'done', day: NOW, words });
    const goal = yearGoal('once');
    expect(lostSaid(goal, done('A goal'), done('A goal'))).toBeNull();
    expect(lostSaid(goal, done('A goal'), done('I did it at last'))).toBe('what you wrote');
  });
});
