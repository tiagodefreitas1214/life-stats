// The goal bar: it runs to 125% of the target (or the floor), with a tick and a label at each.
import { expect, test } from 'vitest';
import type { Stat } from '../stats';
import { meterOf } from './meter';

const stat = (value: number | null, goal: Stat['goal'], unitWord = 'h'): Stat => ({
  value,
  main: '',
  sub: '',
  goal,
  status: 'ok',
  n: 7,
  logged: 7,
  unitWord,
});

test('the fill and the ticks as shares of 125% of the target', () => {
  expect(meterOf(stat(6, { floor: 6, target: 8, lower: false }))).toEqual({
    fill: '60.0%',
    marks: [
      { cls: 'ok', at: '60.0%', label: '6' },
      { cls: 'good', at: '80.0%', label: '8' },
    ],
  });
});

test('without a target the floor sets the scale; past the end the fill stops at 100%; nothing logged is empty', () => {
  expect(meterOf(stat(9, { floor: 4, target: null, lower: false }))?.fill).toBe('100.0%');
  expect(meterOf(stat(null, { floor: 4, target: null, lower: false }))?.fill).toBe('0.0%');
});

test('day counts are labelled in whole days, amounts to one decimal', () => {
  expect(meterOf(stat(1, { floor: 1.43, target: 2.57, lower: false }, 'day'))?.marks.map((m) => m.label)).toEqual([
    '1',
    '3',
  ]);
  expect(meterOf(stat(1, { floor: null, target: 2.57, lower: false }, 'L'))?.marks.map((m) => m.label)).toEqual([
    '2.6',
  ]);
});

test('no goal, or a goal of 0, draws no bar', () => {
  expect(meterOf(stat(3, null))).toBeNull();
  expect(meterOf(stat(3, { floor: null, target: 0, lower: false }))).toBeNull();
});
