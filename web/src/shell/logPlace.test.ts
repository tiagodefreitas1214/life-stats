// Where the Log was, kept in a history entry: read back whole, or not at all.
import { expect, test } from 'vitest';
import { placeIn, stateOf } from './logPlace';

const at = { day: '2026-12-08', y: 640, metric: 'm1' };
const fromGoal = { day: '2026-12-08', y: 0, goal: 'g1' };

test('a place comes back from the state it was kept in', () => {
  expect(placeIn(stateOf(at))).toEqual(at);
  expect(placeIn(stateOf(fromGoal))).toEqual(fromGoal);
  expect(placeIn(structuredClone(stateOf(at)))).toEqual(at); // as the browser keeps it
});

test('any other state is no place', () => {
  const wrong = [null, undefined, 'x', {}, { log: null }, { log: 3 }, { log: {} }];
  const broken = [{ day: 'yesterday' }, { y: '640' }, { metric: undefined }].map((b) => ({ log: { ...at, ...b } }));
  for (const state of [...wrong, ...broken]) expect(placeIn(state)).toBeNull();
});
