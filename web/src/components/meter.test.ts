// The goal bar: it runs to 125% of the goal or the ideal, whichever is further (or to its own end), with a tick at each.
import { expect, test } from 'vitest';
import { meterOf, type MeterInput } from './meter';

const bar = (o: Partial<MeterInput>): MeterInput => ({
  value: 0,
  goal: 0,
  ideal: null,
  lower: false,
  status: 'ok',
  ...o,
});

test('the fill and the ticks as shares of 125% of the ideal', () => {
  expect(meterOf(bar({ value: 6, goal: 6, ideal: 8 }))).toEqual({
    fill: '60.0%',
    status: 'ok',
    marks: [
      { cls: 'ok', at: '60.0%', label: '6' },
      { cls: 'good', at: '80.0%', label: '8' },
    ],
  });
});

test('without an ideal the goal sets the scale; past the end the fill stops at 100%', () => {
  expect(meterOf(bar({ value: 9, goal: 4 }))?.fill).toBe('100.0%');
  expect(meterOf(bar({ value: 0, goal: 4 }))?.fill).toBe('0.0%');
});

test('a share of periods: the bar ends at their number, with an unlabelled tick at half', () => {
  const m = meterOf(bar({ value: 3, goal: 2, max: 4, label: () => '' }));
  expect(m?.fill).toBe('75.0%');
  expect(m?.marks).toEqual([{ cls: 'ok', at: '50.0%', label: '' }]);
});

test('a goal of 0 to reach draws no bar', () => {
  expect(meterOf(bar({ value: 3, goal: 0 }))).toBeNull();
});
