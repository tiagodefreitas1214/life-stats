// A chart's numbers on its height: the steps, what fits, and a curve that never leaves its points.
import { expect, test } from 'vitest';
import { niceStep, scaleOf, smooth, ticksOf } from './scale';

test('axis steps are 1, 2 or 5 times a power of ten', () => {
  expect([0.3, 1, 1.4, 3, 7, 240].map(niceStep)).toEqual([0.5, 1, 2, 5, 10, 500]);
});

const free = { zero: false, min: null, max: null };

test('what adds up starts at 0; anything else has room around its values, inside a rating’s own ends', () => {
  expect(ticksOf(scaleOf([2, 9, 4], { ...free, zero: true, min: 0 }))).toEqual([0, 5, 10]);
  expect(ticksOf(scaleOf([4, 6, 8], free))).toEqual([3, 4, 5, 6, 7, 8, 9]);
  expect(ticksOf(scaleOf([1, 5, 10], { zero: false, min: 1, max: 10 }))).toEqual([5, 10]);
  // Days in a week never go to 8.
  expect(scaleOf([7, 6], { zero: true, min: 0, max: 7 }).hi).toBe(7);
  // A rating from −5 to 5: below 0 too, and its round numbers with it.
  expect(ticksOf(scaleOf([-5, 5], { zero: false, min: -5, max: 5 }))).toEqual([-5, 0, 5]);
});

test('an axis never goes past an amount’s limits, unless a value does', () => {
  const hours = { zero: false, min: 0, max: null };
  expect(ticksOf(scaleOf([0, 1.2, 3], hours))[0]).toBe(0); // no "-1:00"
  expect(scaleOf([7, 8], hours).lo).toBeGreaterThan(6); // and still close to its values
  // Logged under other limits, or a balance below 0: all of it is on the chart.
  expect(scaleOf([-2, 3], hours).lo).toBeLessThanOrEqual(-2);
  expect(scaleOf([-40, 20], { zero: true, min: 0, max: null }).lo).toBeLessThanOrEqual(-40);
  expect(scaleOf([5, 12], { zero: false, min: 0, max: 10 }).hi).toBeGreaterThanOrEqual(12);
});

test('one value, the same value, 0 alone and the largest numbers all give an axis', () => {
  for (const values of [[5], [0], [0, 0], [-3], [999_999_999], [0.001], [1e-9]]) {
    for (const zero of [true, false]) {
      const s = scaleOf(values, { ...free, zero });
      const ticks = ticksOf(s);
      expect(s.hi).toBeGreaterThan(s.lo);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(s.lo);
      expect(Math.max(...values)).toBeLessThanOrEqual(s.hi);
      expect(ticks.length).toBeGreaterThanOrEqual(1);
      expect(ticks.length).toBeLessThan(20);
    }
  }
});

test('the curve is level at each point, so between two it never goes past either', () => {
  expect(smooth([])).toBe('');
  expect(smooth([[1, 2]])).toBe('M1 2');
  // Both handles of each piece are at the height of one of its ends.
  expect(
    smooth([
      [0, 10],
      [10, 0],
      [20, 5],
    ]),
  ).toBe('M0 10C5 10 5 0 10 0C15 0 15 5 20 5');
});
