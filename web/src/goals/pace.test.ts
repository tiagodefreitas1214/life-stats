// Whether a goal is going well: the answers worked out apart from the app (docs/specs/year-goals.md), and each rule on
// its own. plain.test.ts compares all of it with a second way to work it out, on thousands of made-up goals.
import { describe, expect, test } from 'vitest';
import { addDays, eachDay } from '../metrics/calendar';
import type { YearGoalRow } from '../model/types';
import { yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { paceOf } from './pace';
import { addMonths, partsOf, partStart } from './term';

const pace = (def: YearGoalDef, today: string) => paceOf(def, today)?.pace ?? null;
const asks = (def: YearGoalDef, today: string) => paceOf(def, today)?.asked ?? null;
const books = (target: number, over: Partial<YearGoalRow> = {}, read: [string, number][] = []) =>
  yearGoal('sum', { target, unit: 'books', ...over }, read);

describe('the answers worked out apart from the app', () => {
  test('6 books in 2027, none read: going well until 7 March, behind from 8 March, far behind from 8 July', () => {
    const def = books(6);
    const found = eachDay('2027-01-01', '2027-12-31').map((d) => [d, pace(def, d)] as const);
    const changes = found.filter(([, p], i) => p !== found[i - 1]?.[1]);
    expect(changes).toEqual([['2027-01-01', 'well'], ['2027-03-08', 'behind'], ['2027-07-08', 'far_behind']]); // prettier-ignore
  });

  test('12 books in 2027 ask for 1 from 8 February, 6 from 8 July and 11 from 8 December', () => {
    const def = books(12);
    const found = eachDay('2027-01-01', '2027-12-31').map((d) => [d, asks(def, d)] as const);
    const changes = found.filter(([, n], i) => n !== found[i - 1]?.[1]);
    expect(changes.map(([, n]) => n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(changes).toContainEqual(['2027-02-08', 1]);
    expect(changes).toContainEqual(['2027-07-08', 6]);
    expect(changes).toContainEqual(['2027-12-08', 11]);
  });

  test('1 June to 31 August is judged by weeks, and a day more by months', () => {
    expect(partsOf('2027-06-01', '2027-08-31')).toMatchObject({ unit: 'week', whole: 13 });
    expect(partsOf('2027-06-01', '2027-09-01')).toMatchObject({ unit: 'month', whole: 3 });
  });

  test('31 January to 30 May 2027 is 4 months, from 31 January, 28 February, 31 March and 30 April', () => {
    const parts = partsOf('2027-01-31', '2027-05-30');
    expect(parts).toMatchObject({ unit: 'month', whole: 4 });
    expect(parts.all / parts.of).toBe(4);
    expect([0, 1, 2, 3].map((n) => partStart('2027-01-31', 'month', n))).toEqual(
      ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'], // prettier-ignore
    );
  });

  test('6 books in 2027, 4 read, given until 31 March 2028: asks for 4 from 8 January and 5 from 8 February', () => {
    const def = books(6, { last_day: '2028-03-31' }, [['2027-02-01', 1], ['2027-05-01', 1], ['2027-08-01', 1], ['2027-11-01', 1]]); // prettier-ignore
    expect([asks(def, '2028-01-07'), asks(def, '2028-01-08'), pace(def, '2028-01-08')]).toEqual([4, 4, 'well']);
    // Two books left with 2 of 15 months to go: more than twice the first pace.
    expect([asks(def, '2028-02-07'), asks(def, '2028-02-08'), pace(def, '2028-02-08')]).toEqual([4, 5, 'far_behind']);
  });

  test('1 January to 15 September is 8.5 parts', () => {
    const parts = partsOf('2027-01-01', '2027-09-15');
    expect(parts.all / parts.of).toBe(8.5);
  });
});

test('months are counted from the first day itself, so they never drift, and a leap year has its 29 February', () => {
  expect(Array.from({ length: 5 }, (_, n) => addMonths('2028-01-31', n))).toEqual(
    ['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30', '2028-05-31'], // prettier-ignore
  );
  expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  expect(addMonths('2028-02-29', 48)).toBe('2032-02-29');
  expect(addMonths('2027-12-31', 2)).toBe('2028-02-29');
});

test('what is asked rounds down to the decimals the number has', () => {
  expect(asks(books(5000), '2027-02-08')).toBe(416);
  expect(asks(books(5000, { decimals: 2 }), '2027-02-08')).toBe(416.66);
  expect(asks(yearGoal('sum', { target: 3661, time_format: 'ms' }), '2027-02-08'), 'a time, to the second').toBe(305);
});

test('nothing is judged before the first day, with no last day, or once it is not active', () => {
  expect(pace(books(6, { first_day: '2027-02-01' }), '2027-01-31')).toBeNull();
  expect(pace(books(6, { last_day: null }), '2027-09-01')).toBeNull();
  expect(pace(books(6, { abandoned_on: '2027-03-01' }), '2027-09-01')).toBeNull();
  expect(pace(books(6), '2028-01-01'), 'out of time').toBeNull();
  expect(pace(books(6, {}, [['2027-02-01', 6]]), '2027-09-01'), 'reached').toBeNull();
  expect(pace(yearGoal('once'), '2027-09-01')).toBeNull();
});

test('a term of a day, or of a week, is never behind: no part of it is judged before it ends', () => {
  for (const last of ['2027-01-01', '2027-01-07'])
    for (const day of eachDay('2027-01-01', last)) expect(pace(books(6, { last_day: last }), day)).toBe('well');
});

test('money taken out before anything is asked is not behind; then it is', () => {
  const def = books(5000, {}, [['2027-01-10', -200]]);
  expect(pace(def, '2027-02-07')).toBe('well');
  expect(pace(def, '2027-02-08')).toBe('behind');
});

describe('a checklist', () => {
  const list = (over: Partial<YearGoalRow>, done: number) =>
    yearGoal(
      'checklist',
      over,
      Array.from({ length: 8 }, (_, i) => [`Dish ${i}`, i < done ? '2027-01-05' : null]),
    );
  test('asks for its items as a sum does, of the ones the user asked for', () => {
    expect([asks(list({}, 3), '2027-07-08'), pace(list({}, 3), '2027-07-08')]).toEqual([4, 'behind']);
    expect([asks(list({ target: 5 }, 3), '2027-07-08'), pace(list({ target: 5 }, 3), '2027-07-08')]).toEqual([
      2,
      'well',
    ]);
  });
});

describe('a value at the end', () => {
  const weight = (values: [string, number][]) =>
    yearGoal('value', { counts: 'end', direction: 'down', start_value: 82, target: 70 }, values);

  test('is judged on the day it was written, by its share of the way', () => {
    // 12 kg in 12 months: one a month. On 8 July six months are judged: 76 is well, 77 is behind.
    expect(pace(weight([['2027-07-08', 76]]), '2027-07-08')).toBe('well');
    expect(pace(weight([['2027-07-08', 77]]), '2027-07-08')).toBe('behind');
    expect(
      paceOf(weight([['2027-07-07', 77]]), '2027-12-01'),
      'five judged then, whatever the day is now',
    ).toMatchObject({
      pace: 'well',
      on: '2027-07-07',
      judged: 5,
      asked: null,
    });
    expect(pace(weight([['2027-07-08', 82]]), '2027-07-08'), 'half the term left, all the way to go').toBe(
      'far_behind',
    );
  });

  test('goes by the last day written, not by the last one typed; before the first value nothing is judged', () => {
    expect(pace(weight([]), '2027-11-01')).toBeNull();
    expect(pace(weight([['2027-07-08', 76], ['2027-03-01', 82]]), '2027-07-20')).toBe('well'); // prettier-ignore
  });
});

test('a value at some point is not judged', () => {
  const run = yearGoal('value', { counts: 'any', direction: 'down', start_value: 1700, target: 1470 }, [
    ['2027-02-01', 1690],
  ]);
  expect(pace(run, '2027-11-01')).toBeNull();
});

test('an average goes well when it meets the number now, else it is behind and never far behind', () => {
  const marks = (list: number[], direction: 'up' | 'down' = 'up') =>
    yearGoal(
      'average',
      { target: 8, direction, decimals: 2 },
      list.map((n, i) => [addDays('2027-01-05', i), n]),
    );
  expect(pace(marks([]), '2027-06-01')).toBeNull();
  expect(pace(marks([7, 9]), '2027-01-20'), 'from the first day on').toBe('well');
  expect(pace(marks([7, 8.99]), '2027-06-01'), '7.995 is no 8').toBe('behind');
  expect(pace(marks([1]), '2027-12-30')).toBe('behind');
  expect(pace(marks([9], 'down'), '2027-06-01')).toBe('behind');
  expect(pace(marks([1], 'down'), '2027-06-01')).toBe('well');
});
