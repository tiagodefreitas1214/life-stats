// A goal's number typed in its box, as the page's language writes it; how one is written is tested in say.test.ts.
import { afterEach, describe, expect, test } from 'vitest';
import { setLanguage } from '../../i18n';
import { yearGoal } from '../../testing/yearGoals';
import { amountText, amountTyped, readAmount } from './amounts';

const plain = yearGoal('sum', { target: 5000, unit: '€', decimals: 2 }).goal;
const run = yearGoal('value', { target: 1500, time_format: 'ms' }).goal;
const hours = yearGoal('sum', { target: 6000, time_format: 'hm' }).goal;

afterEach(() => void setLanguage('en'));

describe('an amount', () => {
  test.each<[string, number | null]>([
    ['200', 200],
    ['  7.5 ', 7.5],
    ['7,5', 7.5],
    ['-3', -3],
    ['−3', -3],
    ['2,350', 2350],
    ['2,350.5', 2350.5],
    ['2.350,5', 2350.5],
    ['2 350', 2350],
    ['1,234,567', 1234567],
    ['7.555', 7.555], // more decimals than it has are refused with their reason, never cut
    ['', null],
    ['   ', null],
    ['abc', null],
    ['-', null],
    ['1e999', null],
  ])('%j in English is %s', (typed, n) => {
    expect(readAmount(typed, plain)).toBe(n);
  });

  test('in Spanish the dot is of the thousands, as every card writes it', async () => {
    await setLanguage('es');
    expect(readAmount('2.350', plain)).toBe(2350);
    expect(readAmount('2.350,5', plain)).toBe(2350.5);
    expect(readAmount('2350.5', plain)).toBe(2350.5);
    expect(readAmount('7,55', plain)).toBe(7.55);
  });

  test.each(['en', 'es'] as const)(
    'what a card and the box write in %s is read back as the same number',
    async (language) => {
      await setLanguage(language);
      for (const n of [0, 1, 999, 1000, 2350, 2350.5, 0.01, 1e9, 123456.78, -2150.25]) {
        expect(readAmount(amountTyped(plain, n), plain)).toBe(n);
        expect(readAmount(amountText(plain, n, { bare: true }), plain)).toBe(n);
      }
    },
  );
});

describe('a time', () => {
  test.each<[string, number | null]>([
    ['24:30', 1470],
    ['1:02:30', 3750],
    ['25', 1500], // of the larger unit: 25:00
    ['25,5', 1530],
    ['25 min 30 s', 1530],
    ['1h 2min', 3720],
    ['45 s', 45],
    ['', null],
    ['abc', null],
    ['1:2:3:4', null],
  ])('%j in minutes and seconds is %s', (typed, n) => {
    expect(readAmount(typed, run)).toBe(n);
  });

  test.each<[string, number | null]>([
    ['3:45', 225],
    ['3h45', 225],
    ['3 h 45 min', 225],
    ['3', 180],
    ['45 min', 45],
    ['1:02:30', null],
  ])('%j in hours and minutes is %s', (typed, n) => {
    expect(readAmount(typed, hours)).toBe(n);
  });

  test('what the box writes is read back as the same time', () => {
    for (const n of [0, 5, 59, 60, 61, 1470, 3600, 3750, 86399]) expect(readAmount(amountTyped(run, n), run)).toBe(n);
    for (const n of [0, 5, 59, 60, 225, 6000]) expect(readAmount(amountTyped(hours, n), hours)).toBe(n);
  });
});
