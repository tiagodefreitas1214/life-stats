// The days of a pair in groups: how each kind is read, the two halves, and the groups along the first metric.
import { beforeEach, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Shown } from '../stats';
import { seedStore } from '../testing/fixtures';
import { KINDS, shownAt } from './fixtures';
import { answerAt, answersOf, groupsOf, halvesOf, measureOf } from './groups';
import { mean } from '../util';
import { pearson } from './maths';
import type { PairFacts } from './pairs';

beforeEach(() => seedStore({ defs: KINDS }));

/** A pair with these values, one per day. */
function facts(a: Shown, b: Shown, xs: number[], ys: number[]): PairFacts {
  const days = xs.map((_, i) => i);
  return { a, b, xs, ys, n: xs.length, r: pearson(xs, ys), lag: 0, ds: days.map(String), ts: days };
}

test('a yes or no is a share of the days; levels, the share at the level that splits them nearest to half', () => {
  expect(measureOf(shownAt('gym'), [0, 1])).toMatchObject({ kind: 'share', from: null });
  expect(measureOf(shownAt('sleep'), [7, 8]).kind).toBe('average');
  const stress = shownAt('stress');
  // Low on 5 days, Medium on 4, High on 1: "Medium or above" is half of them.
  const m = measureOf(stress, [0, 0, 0, 0, 0, 1, 1, 1, 1, 2]);
  expect(m).toMatchObject({ kind: 'share', from: 1 });
  expect([0, 1, 2].map(m.of)).toEqual([0, 1, 1]);
  // Mostly High: "at High" says more than "Medium or above", which would be nearly every day.
  expect(measureOf(stress, [0, 1, 2, 2, 2, 2]).from).toBe(2);
  expect(measureOf(stress, [1, 1, 1]).from).toBe(1); // never changed: nothing to tell apart, and nothing breaks
});

test('the two halves: over the median, or at it when nothing is over; a total’s other half can be none at all', () => {
  const [sleep, energy, coffee] = [shownAt('sleep'), shownAt('energy'), shownAt('coffee')];
  const half = (xs: number[], a = sleep) => {
    const f = facts(
      a,
      energy,
      xs,
      xs.map((_, i) => i),
    );
    return halvesOf(f, measureOf(energy, f.ys));
  };
  expect(half([6, 7, 8, 9])).toEqual({
    from: 8,
    none: false,
    more: { value: 2.5, n: 2 },
    less: { value: 0.5, n: 2 },
  });
  expect(half([5, 8, 8, 8])).toMatchObject({ from: 8, more: { n: 3 }, less: { n: 1 } });
  expect(half([7, 7, 7])).toBeNull();
  expect(half([0, 0, 0, 2, 3], coffee)).toMatchObject({ from: 2, none: true });
  expect(half([0, 0, 1, 2, 3], coffee)).toMatchObject({ from: 2, none: false });
  expect(half([0, 0, 0, 2, 3], energy)!.none).toBe(false); // a 0 of a rating is an answer, not none
});

test('few answers are a group each, also those with no day; a rating of many values and an amount are numbers', () => {
  expect(answersOf(shownAt('gym'), [])).toEqual([0, 1]);
  expect(answersOf(shownAt('stress'), [])).toEqual([0, 1, 2]);
  expect(answersOf(shownAt('stress'), [4])).toEqual([0, 1, 2, 4]); // a level retired since
  expect(answersOf(shownAt('focus'), [])).toEqual([0, 1, 2, 3]);
  expect(answersOf(shownAt('energy'), [])).toBeNull();
  expect(answersOf(shownAt('sleep'), [])).toBeNull();
  // One rated on another range has its place by percentage: the nearest answer.
  expect([0, 0.4, 1.6, 3, 9].map((v) => answerAt([0, 1, 2, 3], v))).toEqual([0, 0, 2, 3, 3]);
  const f = facts(shownAt('focus'), shownAt('sleep'), [0, 0, 1.6, 3], [6, 8, 7, 5]);
  const groups = groupsOf(f, measureOf(f.b, f.ys), answersOf(f.a, f.xs));
  expect(groups.map((g) => [g.at, g.n, g.value])).toEqual([
    [0, 2, 7],
    [2, 1, 7],
    [3, 1, 5],
  ]);
  expect(groups[0]!.half).toEqual({ lo: 6.5, hi: 7.5 });
});

test('along a number: up to five groups of about as many days, equal days together, and never one alone', () => {
  const [sleep, energy, gym] = [shownAt('sleep'), shownAt('energy'), shownAt('gym')];
  const { next: random } = seeded(7);
  for (let run = 0; run < 600; run++) {
    const n = 2 + Math.floor(random() * 90);
    // Few different values, many of the same one, or all of them different.
    const spread = [2, 4, 40][run % 3]!;
    const most = random() < 0.4;
    const xs = Array.from({ length: n }, () => (most && random() < 0.85 ? 3 : Math.floor(random() * spread)));
    if (new Set(xs).size < 2) continue;
    const b = run % 2 ? energy : gym;
    const ys = xs.map(() => Math.floor(random() * (run % 2 ? 11 : 2)));
    const f = facts(sleep, b, xs, ys);
    const m = measureOf(b, ys);
    const groups = groupsOf(f, m, null);
    expect(groups.length).toBeGreaterThan(1);
    expect(groups.length).toBeLessThanOrEqual(5);
    expect(groups.reduce((sum, g) => sum + g.n, 0)).toBe(n);
    groups.forEach((g, i) => {
      if (i) expect(g.lo).toBeGreaterThan(groups[i - 1]!.hi); // the same value is never in two groups
      expect(g.at).toBeGreaterThanOrEqual(g.lo);
      expect(g.at).toBeLessThanOrEqual(g.hi);
      if (g.half) expect(g.half.lo).toBeLessThanOrEqual(g.half.hi);
      else expect(g.value).toBeLessThanOrEqual(1);
    });
    // Put together again, the groups are the average of all the days.
    const all = groups.reduce((sum, g) => sum + g.value * g.n, 0) / n;
    expect(all).toBeCloseTo(mean(ys)!, 9);
  }
});
