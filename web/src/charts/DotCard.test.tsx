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

/** How high what is inside a kind of glass goes, as a share of its ring. */
const filled = (c: HTMLElement, ring: string, inside: string) => {
  const at = (kind: string) => c.querySelector(`[data-dot="${kind}"]`)!.getAttribute('d')!;
  const [, x, y, r] = /^M([\d.]+) ([\d.]+)a([\d.]+)/.exec(at(ring))!.map(Number) as [number, number, number, number];
  const top = Number(/^M[\d.]+ ([\d.]+)/.exec(at(inside))![1]);
  expect(x).toBeGreaterThan(0);
  return (y + r - top) / (2 * r);
};

test('a level is a glass: empty at the first, filled up to its place, whole at the last; a slip is one in amber', () => {
  for (const layout of ['week', 'calendar', 'weeks'] as const) {
    for (const narrow of [false, true]) {
      // The smallest of all is half a year on a phone.
      const at = { layout, columns: layout === 'weeks' ? 27 : 7, rows: layout === 'week' ? 1 : 7 };
      const draw = (dots: PlacedDot[]) => render(<DotCard drawing={drawing({ ...at, dots })} narrow={narrow} />);
      expect(kinds(draw([day('level', 0, 0)]).container)).toEqual(['level']);
      expect(kinds(draw([day('clean', 0)]).container)).toEqual(['clean']);
      const some = draw([day('level', 0, 0.41), day('slip', 1, 0.41)]).container;
      expect(kinds(some)).toEqual(['level', 'full', 'slip', 'slipped']);
      expect(filled(some, 'level', 'full')).toBeCloseTo(0.41, 1);
      expect(filled(some, 'slip', 'slipped')).toBeCloseTo(0.41, 1);
      const whole = draw([day('level', 0, 1)])
        .container.querySelector('[data-dot="full"]')!
        .getAttribute('d')!;
      expect(whole.match(/a/g)).toHaveLength(2); // a circle, not a part of one
    }
  }
});

test('a week with slips fills by them, and one without is empty: the same marks as a day', () => {
  const week = (dot: PlacedDot['dot'], column: number, size: number) => ({ ...day(dot, column, size), tone: 0 });
  const dots = [week('clean', 0, 0), week('slip', 1, 2 / 7), week('tiny', 2, 0)];
  const c = render(<DotCard drawing={drawing({ layout: 'months', columns: 12, rows: 5, dots })} narrow={false} />);
  expect(kinds(c.container)).toEqual(['clean', 'slip', 'slipped', 'tiny']);
  expect(filled(c.container, 'slip', 'slipped')).toBeCloseTo(2 / 7, 1);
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
