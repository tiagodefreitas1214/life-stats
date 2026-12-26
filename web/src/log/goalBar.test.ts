// What an open row draws of its goal: the mark under the bar, only where the bar and the goal are on one scale, with
// room for the number at each end; and the slim bar under a typed amount, over every goal the creator can make.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { everyGoal, ringAt } from '../testing/goals';
import { logOf, TestMetric, typed } from '../testing/metric';
import { versionOn } from '../metrics/defs';
import { goalKind } from '../metrics/goals';
import type { Ring } from '../metrics/ring';
import { barGoal, goalBarOf } from './goalBar';

const START: Day = '2026-08-03'; // a Monday, long before
const THU: Day = '2026-10-15';

beforeEach(() => {
  fakeToday(THU);
  seedStore();
});
afterEach(() => setLanguage('en'));

/** A metric with one goal, its ring on a day, and the version in force then. */
function made(v: Partial<MetricVersionRow>, g: Partial<MetricGoalRow>, log: Record<Day, number> = {}, day = THU) {
  const m = new TestMetric();
  const version = m.version(START, { when_blank: 'blank', ...v });
  m.goal(START, g);
  const entries = Object.fromEntries(Object.entries(log).map(([d, n]) => [d, typed(version, n)]));
  return { m, version, ring: ringAt(m.def, logOf(entries), day, THU, START) as Ring };
}
const RATING = { type: 'scale', min: 0, max: 10, step: 0.25 } as const;
const markOf = (v: Partial<MetricVersionRow>, g: Partial<MetricGoalRow>) => {
  const { version, ring } = made(v, g);
  return barGoal(version, ring);
};

describe('the goal under a bar', () => {
  test('on the value itself it has its mark and its words: each day’s, an average, the days that reach it, a limit', () => {
    const day = { measure: 'day', direction: 'at_least', target: 7 } as const;
    expect(markOf(RATING, day)).toMatchObject({ marks: [7], words: 'goal 7' });
    expect(markOf(RATING, { ...day, measure: 'average', period: 'week' })).toMatchObject({ words: 'goal 7' });
    const days = { ...day, period: 'week', days_count: 5, days_limit: 'at_least' } as const;
    expect(markOf(RATING, days)).toMatchObject({ marks: [7], words: 'goal 7' });
    expect(markOf(RATING, { ...day, direction: 'at_most', target: 3 })).toMatchObject({ words: 'limit 3' });
    setLanguage('es');
    expect(markOf(RATING, { ...day, target: 7.5 })?.words).toBe('objetivo 7,5');
  });

  test('"stay between" has two marks and both numbers; a time is said as one', () => {
    const between = { measure: 'day', direction: 'between', target: 4, target_high: 6 } as const;
    expect(markOf(RATING, between)).toMatchObject({ marks: [4, 6], words: 'goal 4 to 6' });
    const hours = { type: 'number', unit: 'h', time_format: 'hm', min: 0, max: 12, step: 0.25 } as const;
    expect(markOf(hours, { measure: 'day', direction: 'at_least', target: 7.5 })?.words).toBe('goal 7 h 30');
  });

  test('none for a total, "none at all", "every N days", a goal off the bar, or a day it says nothing about', () => {
    const amount = { type: 'number', unit: 'L', min: 0, max: 4, step: 0.25 } as const;
    expect(markOf(amount, { measure: 'total', period: 'week', direction: 'at_least', target: 3 })).toBeNull();
    expect(markOf(amount, { measure: 'day', direction: 'none', target: null })).toBeNull();
    expect(markOf(amount, { measure: 'day', direction: 'at_least', target: 1, every_days: 3 })).toBeNull();
    expect(markOf(amount, { measure: 'day', direction: 'at_least', target: 60 })).toBeNull();
    // Only on Mondays: this Thursday asks nothing of it.
    expect(markOf(RATING, { measure: 'day', direction: 'at_least', target: 7, weekdays: 1 })).toBeNull();
    const { m, version, ring } = made(RATING, { measure: 'day', direction: 'at_least', target: 7 });
    expect(barGoal({ ...version, max: 5 }, ring), 'the range changed since').toBeNull();
    m.pause(START, null);
    expect(barGoal(version, ringAt(m.def, new Map(), THU, THU, START))).toBeNull();
  });

  test('the number at an end gives way to the words that reach it, first on a narrow bar', () => {
    const at = (target: number, v: Partial<MetricVersionRow> = RATING) => {
      const { low, high } = markOf(v, { measure: 'day', direction: 'at_least', target })!;
      return [low, high];
    };
    expect(at(5)).toEqual(['free', 'free']);
    expect(at(10)).toEqual(['free', 'taken']);
    expect(at(0)).toEqual(['taken', 'free']);
    expect(at(9)).toEqual(['free', 'taken']);
    expect(at(8.75)).toEqual(['free', 'tight']);
    const [low, high] = at(300_000, { type: 'number', min: 0, max: 1_000_000, step: 1 });
    expect([low, high]).toEqual(['free', 'free']);
  });
});

describe('the slim bar of a typed amount', () => {
  const bar = (v: Partial<MetricVersionRow>, g: Partial<MetricGoalRow>, log: Record<Day, number>) =>
    goalBarOf(made({ type: 'number', unit: 'h', ...v }, g, log).ring);
  const [MON, TUE]: Day[] = ['2026-10-12', '2026-10-13'];

  test('it fills with what is there, up to full, and a limit with what is used of it', () => {
    const week = { measure: 'total', period: 'week', direction: 'at_least', target: 5 } as const;
    expect(bar({}, week, {})).toEqual({ zone: false, at: 0 });
    expect(bar({}, week, { [MON!]: 1, [TUE!]: 1.5 })).toEqual({ zone: false, at: 0.5 });
    expect(bar({}, week, { [MON!]: 9 })).toEqual({ zone: false, at: 1 });
    expect(bar({}, { ...week, direction: 'at_most' }, { [MON!]: 1 })).toMatchObject({ at: expect.closeTo(0.2) });
    expect(bar({}, { ...week, direction: 'at_most' }, { [MON!]: 7 })).toMatchObject({ at: 1 });
  });

  test('"stay between" is a point along its zone, and none before there is a value', () => {
    const between = { measure: 'day', direction: 'between', target: 7, target_high: 9 } as const;
    expect(bar({}, between, {})).toEqual({ zone: true, at: null });
    expect(bar({}, between, { [THU]: 8 })).toMatchObject({ zone: true, at: expect.closeTo(0.5) });
  });

  test('none on a day the goal says nothing about', () => {
    expect(bar({}, { measure: 'day', direction: 'at_least', target: 7, weekdays: 1 }, {})).toBeNull();
  });
});

test('over every goal the creator can make: what is drawn is inside the bar, and never on another scale', () => {
  const kinds = new Set<string>();
  let marked = 0;
  for (const { name, def } of everyGoal(START)) {
    const v = versionOn(def, THU)!;
    const ring = ringAt(def, logOf({ [THU]: typed(v, v.max ?? 3) }), THU, THU, START);
    if (!ring) continue;
    const bar = goalBarOf(ring);
    if (bar?.at != null) {
      expect(bar.at, name).toBeGreaterThanOrEqual(0);
      expect(bar.at, name).toBeLessThanOrEqual(1);
    }
    if (v.type !== 'scale') continue;
    const mark = barGoal(v, ring);
    if (!mark) continue;
    marked++;
    kinds.add(goalKind(ring.goal));
    expect(mark.words, name).toMatch(/\d/);
    for (const m of mark.marks) expect(m >= v.min! && m <= v.max!, `${name}: ${m}`).toBe(true);
  }
  expect(marked).toBeGreaterThan(50);
  expect([...kinds].sort()).not.toContain('total');
  expect(kinds.size).toBeGreaterThan(2);
});
