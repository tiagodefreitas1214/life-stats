// The small drawing of a metric without a goal: a curve, dots or levels by how it is measured, only the days since it
// began, and no mark for a day with nothing to say.
import { describe, expect, test } from 'vitest';
import type { Day, MetricRow, MetricVersionRow } from '../model/types';
import { logOf, picked, TestMetric, typed } from '../testing/metric';
import { lastDaysOf } from './lastDays';
import { readDays, type DayLog, type LoggedValue } from './reading';

const TODAY = '2026-10-18';
const day = (i: number): Day => `2026-10-${12 + i}`; // 0 is the oldest of the seven, 6 is today

function drawn(m: TestMetric, entries: Record<Day, LoggedValue | DayLog>, from = '2026-10-01') {
  return lastDaysOf(m.def, TODAY, readDays(m.def, from, TODAY, logOf(entries), TODAY));
}
function metric(version: Partial<MetricVersionRow>, metric: Partial<MetricRow> = {}, from = '2026-09-01') {
  const m = new TestMetric(metric);
  return { m, v: m.version(from, version) };
}

test('what rises and falls is a curve: a rating, and an amount read as an average', () => {
  const { m, v } = metric({ type: 'scale', min: 0, max: 10 });
  const days = drawn(m, { [day(1)]: typed(v, 4), [day(3)]: typed(v, 8), [day(6)]: typed(v, 5) });
  expect(days).toEqual({
    kind: 'curve',
    marks: [
      { at: 1, size: 0 },
      { at: 3, size: 1 },
      { at: 6, size: 0.25 },
    ],
  });
  expect(drawn(metric({}, { summary: 'average' }).m, {}).kind).toBe('curve');
});

test('the same value every day is a level line, in the middle', () => {
  const { m, v } = metric({});
  const marks = drawn(m, { [day(4)]: typed(v, 70), [day(5)]: typed(v, 70) }).marks;
  expect(marks.map((x) => x.size)).toEqual([0.5, 0.5]);
});

test('an amount summed up is dots, bigger with it; never a number that isn’t one, not even below 0', () => {
  const { m, v } = metric({ min: null }, { summary: 'total' });
  expect(drawn(m, { [day(0)]: typed(v, 5), [day(2)]: typed(v, 10), [day(3)]: typed(v, -10) })).toEqual({
    kind: 'dots',
    marks: [
      { at: 0, size: 0.5 },
      { at: 2, size: 1 },
      { at: 3, size: 0 },
    ],
  });
  expect(drawn(m, { [day(0)]: typed(v, -5) }).marks).toEqual([{ at: 0, size: 0 }]);
});

describe('yes or no', () => {
  test('a yes is a big dot and a day that is over without one a tiny one; today waits', () => {
    const { m, v } = metric({ type: 'bool' });
    const { kind, marks } = drawn(m, { [day(2)]: typed(v, 1) });
    expect(kind).toBe('dots');
    expect(marks.map((x) => [x.at, x.size])).toEqual([
      [0, 0],
      [1, 0],
      [2, 1],
      [3, 0],
      [4, 0],
      [5, 0],
    ]);
  });
  test('begun three days ago, it has those days alone; on its first day, none', () => {
    expect(drawn(metric({ type: 'bool' }, {}, day(3)).m, {}).marks.map((x) => x.at)).toEqual([3, 4, 5]);
    expect(drawn(metric({ type: 'bool' }, {}, TODAY).m, {}, TODAY).marks).toEqual([]);
  });
});

test('levels are fuller the higher they are, whatever their scores', () => {
  const { m, v } = metric({ type: 'level' });
  const [low, mid, high] = [m.level('Bad'), m.level('OK', { score: 7 }), m.level('Good', { score: 40 })];
  const entries = { [day(0)]: picked(v, low), [day(1)]: picked(v, mid), [day(2)]: picked(v, high) };
  expect(drawn(m, entries)).toEqual({
    kind: 'levels',
    marks: [
      { at: 0, size: 0 },
      { at: 1, size: 0.5 },
      { at: 2, size: 1 },
    ],
  });
});

test('no readings, no marks', () => {
  expect(lastDaysOf(metric({}).m.def, TODAY, [])).toEqual({ kind: 'curve', marks: [] });
});
