import { expect, test } from 'vitest';
import { convert, onRange, percent } from './scale';

test('a rating is read by its percentage of its own range', () => {
  expect(percent(4, { min: 0, max: 5 })).toBeCloseTo(0.8);
  expect(percent(4, { min: 0, max: 10 })).toBeCloseTo(0.4);
  expect(percent(4, { min: 1, max: 5 })).toBeCloseTo(0.75); // 1 is the bottom
  expect(percent(4, { min: null, max: 5 })).toBeNull();
  expect(percent(4, { min: 5, max: 5 })).toBeNull();
});

test('and shown on another range: 80% is 8 of 10', () => {
  expect(onRange(0.8, { min: 0, max: 10 })).toBeCloseTo(8);
  expect(convert(4, { min: 0, max: 5 }, { min: 0, max: 10 })).toBeCloseTo(8);
  expect(convert(4, { min: 1, max: 5 }, { min: 0, max: 10 })).toBeCloseTo(7.5);
  expect(convert(7, { min: 0, max: 10 }, { min: 0, max: 10 })).toBe(7);
  expect(convert(7, { min: 0, max: 10 }, { min: null, max: null })).toBeNull();
});
