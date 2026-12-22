// The scatter's axes and dots.
import { expect, test } from 'vitest';
import { shownOf } from '../stats';
import { TEST_START } from '../testing/definitions';
import { defOf, seedStore } from '../testing/fixtures';
import { axisFor, groupPoints } from './scatterPlan';

const metric = (key: string) => shownOf(defOf(key), TEST_START)!;

test('axes: a rating’s full range, otherwise rounded around the data; same values share a dot', () => {
  seedStore();
  const rating = axisFor(metric('happy'), [4, 6]);
  expect([rating.lo, rating.hi]).toEqual([0, 10]);
  expect(rating.ticks.map(String)).toEqual(['0', '2', '4', '6', '8', '10']); // the first is -0, drawn as 0
  expect(axisFor(metric('sleep'), [5.5, 8.2])).toEqual({ lo: 5, hi: 9, ticks: [5, 6, 7, 8, 9] });
  expect(axisFor(metric('coffee'), [2, 2])).toEqual({ lo: 2, hi: 2.2, ticks: [2, 2.2] }); // one step wide
  expect(groupPoints([1, 1, 2], [3, 3, 3])).toEqual([
    { x: 1, y: 3, n: 2 },
    { x: 2, y: 3, n: 1 },
  ]);
});
