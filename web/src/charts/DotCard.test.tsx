// @vitest-environment jsdom
// The dots of a card as they are drawn: one path for each kind of mark, whatever the number of days, words that stay
// words, and nothing that isn't a number in the picture.
import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import type { DotDrawing, PlacedDot } from '../stats/dots';
import { DotCard } from './DotCard';

const day = (dot: PlacedDot['dot'], column: number, size = 0): PlacedDot => ({
  dot,
  size,
  tone: null,
  column,
  row: 0,
  from: `2026-12-${String(7 + column).padStart(2, '0')}`,
  to: `2026-12-${String(7 + column).padStart(2, '0')}`,
  done: 0,
  counted: 1,
});
const drawing = (p: Partial<DotDrawing>): DotDrawing => ({
  layout: 'week',
  columns: 7,
  rows: 1,
  dots: [],
  across: [],
  down: [],
  ...p,
});
const kinds = (c: HTMLElement) => [...c.querySelectorAll('path')].map((p) => p.dataset.dot);

test('a week: a yes, a no, today and the days to come each have their own mark', () => {
  const dots = [day('full', 0, 1), day('tiny', 1), day('full', 2, 1), day('today', 3), day('coming', 4)];
  const c = render(<DotCard drawing={drawing({ dots })} narrow={false} />).container;
  expect(kinds(c)).toEqual(['full', 'no', 'today', 'coming']);
  // Two days done are two circles of one path.
  expect(c.querySelector('[data-dot="full"]')!.getAttribute('d')!.match(/M/g)).toHaveLength(2);
  expect(c.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
});

test('a slip is a ring with something in it, so its colour isn’t its only sign; a full level is a whole dot', () => {
  const dots = [day('slip', 0, 1), day('level', 1, 0.5), day('level', 2, 1)];
  const c = render(<DotCard drawing={drawing({ layout: 'calendar', dots })} narrow={false} />).container;
  expect(kinds(c)).toEqual(['slip', 'slipped', 'level', 'full']);
});

test('in a very small dot a ring has nothing inside: a slip is still a ring, a level a larger dot', () => {
  const dots = [day('slip', 0, 1), day('level', 1, 0.5), day('full', 2, 1)];
  const c = render(<DotCard drawing={drawing({ layout: 'weeks', columns: 27, rows: 7, dots })} narrow />).container;
  expect(kinds(c)).toEqual(['slip', 'full']);
});

test('a week or a month in one dot has its own size and tone', () => {
  const dots = [0.2, 1].map((size, i): PlacedDot => ({ ...day('full', i, size), tone: size }));
  const c = render(<DotCard drawing={drawing({ layout: 'months', columns: 12, rows: 5, dots })} narrow />).container;
  const [small, large] = [...c.querySelectorAll('circle')];
  expect(+large!.getAttribute('r')!).toBeGreaterThan(+small!.getAttribute('r')!);
  expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
});

test('a phone’s card has a letter for a month, and every other weekday', () => {
  const across = [{ at: 0, text: 'Oct', short: 'O' }];
  const down = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((text, at) => ({ at, text, short: at % 2 ? '' : text }));
  const words = (narrow: boolean) => {
    const c = render(
      <DotCard drawing={drawing({ layout: 'weeks', columns: 14, rows: 7, across, down })} narrow={narrow} />,
    ).container;
    return [c.querySelector('.dc-across')!.textContent, c.querySelector('.dc-down')!.textContent];
  };
  expect(words(false)).toEqual(['Oct', 'MTWTFSS']);
  expect(words(true)).toEqual(['O', 'MWFS']);
});
