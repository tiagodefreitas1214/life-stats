// @vitest-environment jsdom
// A jump to an element, whose place can move on the way there: it goes the rest once the page stops, but never against
// what the user does.
import { beforeEach, expect, test, vi } from 'vitest';
import { scrollToView } from './util';

const scrolled = vi.fn();
const stops = () => document.dispatchEvent(new Event('scrollend'));
let node: HTMLElement;

beforeEach(() => {
  scrolled.mockClear();
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
  node = document.createElement('div');
  node.scrollIntoView = scrolled;
});

test('it goes the rest of the way each time the page stops, for a few seconds', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  scrollToView(node);
  expect(scrolled).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' });
  stops();
  stops();
  expect(scrolled).toHaveBeenCalledTimes(3);
  now.mockReturnValue(9000);
  stops();
  now.mockReturnValue(1000);
  stops(); // over for good, not only late
  expect(scrolled).toHaveBeenCalledTimes(3);
  now.mockRestore();
});

test('once in its place the jump is over: a later scroll is never taken back', () => {
  vi.useFakeTimers();
  scrollToView(node);
  stops(); // it wasn't there yet: it moves again
  document.dispatchEvent(new Event('scroll'));
  vi.advanceTimersByTime(1000);
  stops(); // and now nothing moves
  vi.advanceTimersByTime(1000);
  expect(scrolled).toHaveBeenCalledTimes(3);
  stops();
  expect(scrolled).toHaveBeenCalledTimes(3);
  vi.useRealTimers();
});

test.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])('not once the user does something (%s)', (what) => {
  scrollToView(node, 'center');
  document.dispatchEvent(new Event(what));
  stops();
  expect(scrolled).toHaveBeenCalledTimes(1);
});

test('a new jump takes the place of the one before', () => {
  scrollToView(node);
  const other = document.createElement('div');
  other.scrollIntoView = vi.fn();
  scrollToView(other, 'nearest');
  stops();
  expect(scrolled).toHaveBeenCalledTimes(1);
  expect(other.scrollIntoView).toHaveBeenCalledTimes(2);
});
