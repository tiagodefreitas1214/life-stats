// What a goal still takes from today, and how long is left: rounded up, so whoever does what it says gets there.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { addDays } from '../metrics/calendar';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import { eachPart, leftFrom, leftOf, timeLeft } from './ahead';
import { partsIn, partsOf } from './term';

describe('what is left', () => {
  test('of a sum, a checklist and a value, whichever way it goes, and never below 0', () => {
    expect(leftOf(yearGoal('sum', { target: 12 }, [['2027-02-01', 7]]))).toBe(5);
    expect(leftOf(yearGoal('sum', { target: 12 }, [['2027-02-01', 14]]))).toBe(0);
    expect(leftOf(yearGoal('checklist', { target: 2 }, [['A', '2027-02-01'], ['B', null], ['C', null]]))).toBe(1); // prettier-ignore
    const weight = { target: 75, start_value: 82, direction: 'down', counts: 'end', decimals: 1 } as const;
    expect(leftOf(yearGoal('value', weight, [['2027-02-01', 77.6]]))).toBe(2.6);
    expect(leftOf(yearGoal('value', weight))).toBe(7); // from where it starts, with nothing written
    expect(leftOf(yearGoal('value', { ...weight, direction: 'up', start_value: 70 }, [['2027-02-01', 76]]))).toBe(0);
    // From a value that isn't written yet, as the box says it.
    expect(leftFrom(yearGoal('value', weight, [['2027-02-01', 77.6]]), 77.1)).toBe(2.1);
    expect(leftFrom(yearGoal('value', weight), 74)).toBe(0);
  });

  test('nothing to count in an average, in done or not, nor in a value with neither a start nor a number written', () => {
    expect(leftOf(yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', 7]]))).toBeNull();
    expect(leftOf(yearGoal('once'))).toBeNull();
    expect(leftOf(yearGoal('value', { target: 75, direction: 'down', counts: 'any' }))).toBeNull();
  });
});

describe('what it takes each month or week', () => {
  const saved = (done: number, over = {}) => yearGoal('sum', { target: 5000, ...over }, [['2027-01-02', done]]);

  test('what is left over the months that are left, up to a whole number', () => {
    // 17 July to 31 December is 5 months and 15 of 31 days: 2,850 ÷ 5.48.
    expect(eachPart(saved(2150), '2027-07-17')).toEqual({ amount: 520, unit: 'month' });
    expect(eachPart(saved(2150, { decimals: 2 }), '2027-07-17')).toEqual({ amount: 520, unit: 'month' });
    // Five to go, and five whole months.
    expect(eachPart(yearGoal('sum', { target: 12 }, [['2027-02-01', 7]]), '2027-07-17')?.amount).toBe(1);
  });

  test('by the week when the term is of three months or less, and from its first day when it hasn’t begun', () => {
    const short = yearGoal('sum', { target: 20, last_day: '2027-02-28' });
    expect(eachPart(short, '2027-02-15')).toEqual({ amount: 10, unit: 'week' });
    expect(eachPart(yearGoal('sum', { target: 24 }), '2026-11-05')).toEqual({ amount: 2, unit: 'month' });
  });

  test('with fewer to go than whole months, with less than a part left, with no last day or once it is over, it says nothing', () => {
    expect(eachPart(yearGoal('sum', { target: 3 }), '2027-05-01')).toBeNull();
    expect(eachPart(saved(4900), '2027-12-10')).toBeNull();
    expect(eachPart(saved(0, { last_day: null }), '2027-07-17')).toBeNull();
    expect(eachPart(saved(0), '2028-01-01')).toBeNull();
    expect(eachPart(saved(6000), '2027-07-17')).toBeNull();
  });

  test('whoever does it gets there, for every goal made up, and one less wouldn’t be enough', () => {
    const { next: random } = seeded(2741);
    let said = 0;
    for (let n = 0; n < 3000; n++) {
      const def = randomYearGoal(random);
      const { first_day, last_day } = def.goal;
      const today = addDays(first_day, Math.floor(random() * 400) - 20);
      const each = eachPart(def, today);
      if (!each) continue;
      said++;
      expect(each.unit).toBe(partsOf(first_day, last_day!).unit);
      const parts = partsIn(today > first_day ? today : first_day, last_day!, each.unit);
      const count = parts.all / parts.of;
      expect(each.amount * count).toBeGreaterThanOrEqual(leftOf(def)! - 1e-9);
      expect((each.amount - 1) * count).toBeLessThan(leftOf(def)!);
      expect(Number.isInteger(each.amount) && each.amount >= 1).toBe(true);
    }
    expect(said).toBeGreaterThan(60);
  });
});

test('how long is left: months and halves, then weeks, then days', () => {
  const at = (today: string, last = '2027-12-31') => {
    const { n, unit } = timeLeft(today, last);
    return `${n} ${unit}`;
  };
  expect(at('2027-07-17')).toBe('5.5 month');
  expect(at('2027-10-01')).toBe('3 month');
  expect(at('2027-12-01')).toBe('1 month');
  expect(at('2027-12-02')).toBe('4 week');
  expect(at('2027-12-18')).toBe('2 week');
  expect(at('2027-12-19')).toBe('13 day');
  expect(at('2027-12-31')).toBe('1 day');
  expect(at('2027-01-01', '2036-12-31')).toBe('120 month');
});
