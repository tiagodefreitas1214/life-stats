// How a rating or an amount is answered on the Log: the automatic way by the number of values, the ways its maker can
// choose from, and a stored choice that doesn't fit the version it is drawn with (design.md, "In the creator").
import { describe, expect, test } from 'vitest';
import { makeRows } from '../model/rows';
import type { LogControl, MetricVersionRow } from '../model/types';
import { automaticControl, controlChoices, controlOf } from './control';

const version = (p: Partial<MetricVersionRow>) => makeRows('', '').version('m', '2026-01-01', p);
const rating = (min: number, max: number, step: number | null, log_control: LogControl | null = null) =>
  version({ type: 'scale', min, max, step, log_control });

test.each([
  [1, 5, null, 'buttons'],
  [1, 5, 1, 'buttons'],
  [0, 3, 0.5, 'buttons'], // 7 values
  [-3, 3, 1, 'buttons'],
  [0, 7, 1, 'bar'], // 8
  [0, 4, 0.5, 'bar'],
  [0, 10, 1, 'bar'],
  [1, 10, null, 'bar'],
  [0, 10, 0.25, 'bar'], // 41
  [-5, 5, 0.25, 'bar'],
  [0, 10.25, 0.25, 'number'], // 42
  [0, 100, 1, 'number'],
] as const)('a rating from %s to %s in steps of %s starts as %s', (min, max, step, control) => {
  const v = rating(min, max, step);
  expect(automaticControl(v)).toBe(control);
  expect(controlOf(v)).toBe(control);
  // The one it starts with is always among the ones its maker can choose.
  expect(controlChoices(v)).toContain(control);
});

describe('what its maker can choose', () => {
  test('a rating: a bar or a number, and buttons up to 7 values', () => {
    expect(controlChoices(rating(0, 6, 1))).toEqual(['bar', 'number', 'buttons']);
    expect(controlChoices(rating(0, 7, 1))).toEqual(['bar', 'number']);
  });

  test('an amount: a bar or a number between two limits, and the number is the one picked; nothing with fewer', () => {
    const both = version({ type: 'number', min: 0, max: 6, step: 0.25 });
    expect(controlChoices(both)).toEqual(['bar', 'number']);
    expect(controlOf(both)).toBe('number');
    expect(controlOf({ ...both, log_control: 'bar' })).toBe('bar');
    for (const open of [version({ min: 0 }), version({ max: 6 }), version({})]) {
      expect(controlChoices(open)).toEqual([]);
      expect(controlOf({ ...open, log_control: 'bar' })).toBe('number');
    }
  });

  test('a +1, a yes/no and levels: nothing to choose', () => {
    expect(controlChoices(version({ input: 'increment', min: 0, max: 20 }))).toEqual([]);
    expect(controlChoices(version({ type: 'bool' }))).toEqual([]);
    expect(controlChoices(version({ type: 'level' }))).toEqual([]);
  });
});

test('a choice that doesn’t fit a version gives way to the automatic one: each version of a metric is drawn by its own range', () => {
  expect(controlOf(rating(1, 5, 1, 'number'))).toBe('number');
  expect(controlOf(rating(1, 5, 1, 'bar'))).toBe('bar');
  expect(controlOf(rating(1, 5, 1, 'buttons'))).toBe('buttons');
  expect(controlOf(rating(0, 10, 0.25, 'buttons'))).toBe('bar');
  expect(controlOf(rating(0, 100, 1, 'buttons'))).toBe('number');
});
