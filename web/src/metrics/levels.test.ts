// How far each level stands from the first, on any set of levels the creator allows and on days when it was another set.
import { describe, expect, test } from 'vitest';
import { TestMetric } from '../testing/metric';
import { levelFill, levelPlace } from './levels';

const DAY = '2026-06-15';
const fills = (m: TestMetric, day = DAY) => m.levels.map((l) => Math.round(levelFill(m.def, day, l.score) * 100) / 100);
const withLevels = (count: number) => {
  const m = new TestMetric();
  for (let i = 0; i < count; i++) m.level(`Level ${i}`);
  return m;
};

describe('how full a level is', () => {
  test('the first is empty, the last is full and the ones between stay low: 2 to 5 levels', () => {
    expect(fills(withLevels(2))).toEqual([0, 1]);
    expect(fills(withLevels(3))).toEqual([0, 0.41, 1]);
    expect(fills(withLevels(4))).toEqual([0, 0.24, 0.59, 1]);
    expect(fills(withLevels(5))).toEqual([0, 0.16, 0.41, 0.69, 1]);
  });

  test('up to 10 levels each one is fuller than the one before', () => {
    for (let count = 2; count <= 10; count++) {
      const all = withLevels(count).levels.map((_, i, { length }) => {
        const m = withLevels(length);
        return levelFill(m.def, DAY, i);
      });
      expect([all[0], all.at(-1)]).toEqual([0, 1]);
      for (let i = 1; i < all.length; i++) expect(all[i]).toBeGreaterThan(all[i - 1]!);
    }
  });

  test('it is by score, not by the order on screen, and the size of the scores says nothing', () => {
    const m = new TestMetric();
    m.level('Lots', { score: 40 });
    m.level('None', { score: -3 });
    m.level('Some', { score: 1 });
    expect(fills(m)).toEqual([1, 0, 0.41]);
  });

  test('one level alone is the first', () => {
    expect(fills(withLevels(1))).toEqual([0]);
  });
});

describe('when the levels changed on the way', () => {
  test('a level added later moves the others only from its day', () => {
    const m = withLevels(3);
    m.level('Extreme', { score: 3, from_day: '2026-06-01' });
    const before = m.levels.slice(0, 3).map((l) => levelPlace(m.def, '2026-05-31', l.score));
    expect(before).toEqual([
      { at: 0, of: 3 },
      { at: 1, of: 3 },
      { at: 2, of: 3 },
    ]);
    expect(fills(m, '2026-06-01')).toEqual([0, 0.24, 0.59, 1]);
  });

  test('a retired one a day was logged with keeps its place between its neighbours', () => {
    const m = new TestMetric();
    m.level('None');
    const low = m.level('Low', { retired_from: '2026-06-01' });
    m.level('Moderate');
    m.level('High');
    expect(levelPlace(m.def, '2026-05-31', low.score)).toEqual({ at: 1, of: 4 });
    // Retired by then: the three left share the circle, and the day it was still picked has the four.
    expect(levelPlace(m.def, DAY, 2)).toEqual({ at: 1, of: 3 });
    expect(levelPlace(m.def, DAY, low.score)).toEqual({ at: 1, of: 4 });
  });

  test('a retired first or last one is still the emptiest or the fullest', () => {
    const m = withLevels(3);
    const [first, , last] = m.levels as [{ score: number }, unknown, { score: number }];
    for (const l of m.levels) if (l.name !== 'Level 1') l.retired_from = '2026-06-01';
    expect([levelFill(m.def, DAY, first.score), levelFill(m.def, DAY, last.score)]).toEqual([0, 1]);
  });
});
