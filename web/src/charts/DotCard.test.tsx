// @vitest-environment jsdom
// The dots of a card as they are drawn: one path for each kind of mark, whatever the number of days, words that stay
// words, and nothing that isn't a number in the picture.
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { DotDrawing, PlacedDot } from '../stats/dots';
import { fakeRoom, measured } from '../testing/room';
import { DotCard } from './DotCard';

beforeEach(fakeRoom);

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

test('a month in one dot has its own size and tone, and under “none at all” it fills by its slips, as a day does', () => {
  const dots = [0.2, 1].map((size, i): PlacedDot => ({ ...day('full', i, size), tone: size }));
  const years = { layout: 'years', columns: 12, rows: 5 } as const;
  const c = render(<DotCard drawing={drawing({ ...years, dots })} narrow />).container;
  const [small, large] = [...c.querySelectorAll('circle')];
  expect(+large!.getAttribute('r')!).toBeGreaterThan(+small!.getAttribute('r')!);
  expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
  const month = (dot: PlacedDot['dot'], column: number, size: number) => ({ ...day(dot, column, size), tone: 0 });
  const slips = [month('clean', 0, 0), month('slip', 1, 2 / 7), month('tiny', 2, 0)];
  const none = render(<DotCard drawing={drawing({ ...years, dots: slips })} narrow={false} />).container;
  expect(kinds(none)).toEqual(['clean', 'slip', 'slipped', 'tiny']);
  expect(filled(none, 'slip', 'slipped')).toBeCloseTo(2 / 7, 1);
});

describe('beside a taller card', () => {
  /** The dots in a room so high for its width, once the page has measured it. */
  function drawnIn(at: Partial<DotDrawing>, narrow: boolean, room: { width: number; height: number } | null) {
    const c = render(<DotCard drawing={drawing({ dots: [day('full', 0, 1)], ...at })} narrow={narrow} />).container;
    if (room) measured(c.querySelector('.dc-plot')!, room);
    const [, top, width, height] = c.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number) as number[];
    const r = /a([\d.]+)/.exec(c.querySelector('path')!.getAttribute('d')!)![1];
    const left = parseFloat(c.querySelector<HTMLElement>('.dotcard')!.style.getPropertyValue('--left'));
    return { r: Number(r), top: top!, width: width!, height: height!, left };
  }
  const month = { layout: 'calendar', columns: 7, rows: 5 } as const;

  test('the dots of a month grow with the room, until they are as far apart as the columns', () => {
    const least = drawnIn(month, false, null);
    const more = drawnIn(month, false, { width: 319, height: 180 });
    const most = drawnIn(month, false, { width: 319, height: 228 });
    expect([least.r, more.r, most.r]).toEqual([least.r, more.r, most.r].sort((a, b) => a - b));
    expect(most.r).toBeGreaterThan(1.7 * least.r);
    // They never touch, and the picture is the very shape of its room, so nothing in it is stretched.
    expect(2 * most.r).toBeLessThan(most.width / 7);
    expect(more.height / more.width).toBeCloseTo(180 / 319, 2);
  });

  test('what they can’t fill is left as much over them as under, and their words close in by it', () => {
    const high = drawnIn(month, false, { width: 319, height: 328 });
    expect(high.r).toBeCloseTo(drawnIn(month, false, { width: 319, height: 228 }).r, 1);
    expect(high.top).toBeCloseTo(-50, 0);
    expect(high.left).toBeCloseTo(50, 0);
    // A week is as wide as the card from the start, so all of it is around it. On a card half as wide, half as much.
    const week = drawnIn({}, true, { width: 280, height: 140 });
    expect(week.r).toBe(drawnIn({}, true, null).r);
    expect([week.top, week.left]).toEqual([-25, 50]);
  });

  test('in no room at all, or a hidden tab, they are drawn as they start', () => {
    expect(drawnIn(month, false, { width: 0, height: 0 })).toEqual(drawnIn(month, false, null));
  });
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
