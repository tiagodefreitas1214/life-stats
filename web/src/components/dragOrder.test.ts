// The rules of ordering by dragging (step 5.9d): where a drop lands, between rows, in another group, on a group's head
// or past its end, on an empty group, and between groups; a drop that changes nothing; the scroll near the edges.
import { expect, test } from 'vitest';
import { dropAt, edgeScroll, isSamePlace, type Group, type Slot } from './dragOrder';

// Two categories: Body (rows a, b, c, each 40 px tall under a 30 px head) and Mood (d, e), then an empty one.
const groups: Group[] = [
  { id: 'body', top: 0, bottom: 150 },
  { id: 'mood', top: 170, bottom: 280 },
  { id: 'empty', top: 300, bottom: 340 },
];
const slots: Slot[] = [
  { id: 'a', group: 'body', top: 30, bottom: 70 },
  { id: 'b', group: 'body', top: 70, bottom: 110 },
  { id: 'c', group: 'body', top: 110, bottom: 150 },
  { id: 'd', group: 'mood', top: 200, bottom: 240 },
  { id: 'e', group: 'mood', top: 240, bottom: 280 },
];

test('a drop lands before the first other row whose middle is below the pointer, or at the end', () => {
  expect(dropAt(60, slots, groups, 'c')).toEqual({ group: 'body', before: 'b' });
  expect(dropAt(45, slots, groups, 'c')).toEqual({ group: 'body', before: 'a' });
  expect(dropAt(140, slots, groups, 'a')).toEqual({ group: 'body', before: null });
  // The dragged row itself is not a place: held over its own lower half, it goes before the row after it.
  expect(dropAt(95, slots, groups, 'b')).toEqual({ group: 'body', before: 'c' });
});

test('in another group: between its rows, on its head (its start), past its end, or in an empty one', () => {
  expect(dropAt(250, slots, groups, 'a')).toEqual({ group: 'mood', before: 'e' });
  expect(dropAt(175, slots, groups, 'a')).toEqual({ group: 'mood', before: 'd' });
  expect(dropAt(275, slots, groups, 'a')).toEqual({ group: 'mood', before: null });
  expect(dropAt(320, slots, groups, 'a')).toEqual({ group: 'empty', before: null });
});

test('between groups, and past the first or the last, the nearest group takes it', () => {
  expect(dropAt(155, slots, groups, 'd')).toEqual({ group: 'body', before: null });
  expect(dropAt(168, slots, groups, 'a')).toEqual({ group: 'mood', before: 'd' });
  expect(dropAt(-40, slots, groups, 'c')).toEqual({ group: 'body', before: 'a' });
  expect(dropAt(900, slots, groups, 'a')).toEqual({ group: 'empty', before: null });
  expect(dropAt(10, [], [], 'a')).toBeNull();
});

test('a drop where the row already is changes nothing; anywhere else, in another group above all, it does', () => {
  expect(isSamePlace({ group: 'body', before: 'c' }, slots, 'b')).toBe(true);
  expect(isSamePlace({ group: 'body', before: null }, slots, 'c')).toBe(true);
  expect(isSamePlace({ group: 'body', before: 'b' }, slots, 'b')).toBe(false); // can't be before itself: dropAt never says so
  expect(isSamePlace({ group: 'body', before: 'a' }, slots, 'b')).toBe(false);
  expect(isSamePlace({ group: 'mood', before: null }, slots, 'c')).toBe(false);
});

test('the page scrolls near the top and the bottom, faster nearer the edge, and not in between', () => {
  expect(edgeScroll(400, 800)).toBe(0);
  expect(edgeScroll(56, 800)).toBe(0);
  expect(edgeScroll(28, 800)).toBe(-9);
  expect(edgeScroll(0, 800)).toBe(-18);
  expect(edgeScroll(-30, 800)).toBe(-18);
  expect(edgeScroll(772, 800)).toBe(9);
  expect(edgeScroll(800, 800)).toBe(18);
  expect(edgeScroll(50, 100)).toBe(0); // a window too short to have edges
});
