// @vitest-environment jsdom
// A year in circles on its card: in rows of six, or of four on a phone, each with its number; a month to come and one
// with nothing logged have none; and what each one is filled with.
import { fireEvent, render } from '@testing-library/react';
import { expect, test } from 'vitest';
import type { DotDrawing, PlacedDot } from '../stats/dots';
import { DotCard } from './DotCard';

/** A year: each month's days done and counted, null for one to come, 0 of 0 for one with nothing logged. */
function yearOf(months: ([number, number] | null)[], slips = false): DotDrawing {
  const dots = months.map((m, column): PlacedDot => {
    const [first, at] = [`2026-${String(column + 1).padStart(2, '0')}-01`, { column, row: 0, tone: 0 }];
    const place = { ...at, from: first, to: first.replace(/01$/, '28') };
    if (!m || !m[1]) return { ...place, dot: m ? 'blank' : 'coming', size: 0, done: 0, counted: 0 };
    const [done, counted] = m;
    if (!slips) return { ...place, dot: 'level', size: done / counted, done, counted };
    return { ...place, dot: done < counted ? 'slip' : 'clean', size: (counted - done) / counted, done, counted };
  });
  const across = [...'JFMAMJJASOND'].slice(0, months.length).map((text, at) => ({ at, text, short: text }));
  return { layout: 'year', columns: months.length, rows: 1, dots, across, down: [] };
}
const draw = (drawing: DotDrawing, narrow = false) =>
  render(
    <div className="sc-face">
      <DotCard
        drawing={drawing}
        narrow={narrow}
        words={(d) => ({ title: d.from, value: { text: '' }, lines: [], goal: null })}
      />
    </div>,
  ).container;
const numbers = (c: HTMLElement) => [...c.querySelectorAll('.yc-row b')].map((b) => b.textContent);
const circles = (c: HTMLElement, kind: string) =>
  [...c.querySelectorAll(`[data-dot="${kind}"]`)].flatMap((p) => p.getAttribute('d')!.match(/M/g) ?? []).length;

const HALF: ([number, number] | null)[] = [[0, 0], [5, 31], [0, 30], [30, 30], ...Array<null>(8).fill(null)];

test('two rows of six, or three of four on a phone, with the letter of each month under its number', () => {
  for (const [narrow, rows, each] of [
    [false, 2, 6],
    [true, 3, 4],
  ] as const) {
    // prettier-ignore
    const c = draw(yearOf(HALF), narrow);
    const found = [...c.querySelectorAll('.yc-row')];
    expect(found.map((r) => r.querySelectorAll('b').length)).toEqual(Array(rows).fill(each));
    expect(found.map((r) => [...r.querySelectorAll('span')].map((s) => s.textContent).join('')).join('')).toBe(
      'JFMAMJJASOND',
    );
    expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(c.querySelector('.yearcard')!.getAttribute('aria-hidden')).toBe('true');
  }
});

test('its days inside, a 0 when there were none, and no number for a month to come or with nothing logged', () => {
  const c = draw(yearOf(HALF));
  expect(numbers(c)).toEqual(['', '5', '0', '30', ...Array<string>(8).fill('')]);
  expect([circles(c, 'level'), circles(c, 'faint')]).toEqual([3, 9]);
  expect(circles(c, 'filled')).toBe(2); // a 0 is empty
  expect(c.querySelector('[data-dot^="slip"]')).toBeNull();
});

test('“none at all” says its slips, in amber, and is empty in the main colour without one', () => {
  const c = draw(yearOf([[31, 31], [26, 28], [0, 31]], true)); // prettier-ignore
  expect(numbers(c)).toEqual(['0', '2', '31']);
  expect([circles(c, 'level'), circles(c, 'filled')]).toEqual([1, 0]);
  expect([circles(c, 'slip'), circles(c, 'slipped')]).toEqual([2, 2]);
});

test('the mouse reads each month, in any row, but one to come', () => {
  const months = Array.from({ length: 12 }, (_, i): [number, number] | null => (i < 11 ? [i, 28] : null));
  const c = draw(yearOf(months));
  const rows = [...c.querySelectorAll('svg')];
  rows.forEach((svg, r) => {
    svg.getBoundingClientRect = () => ({ left: 0, top: r * 100, width: 600, height: 50 }) as DOMRect;
  });
  const at = (x: number, y: number) => {
    fireEvent.pointerMove(c.querySelector('.sc-face')!, { clientX: x, clientY: y });
    return c.querySelector('.read-title')?.textContent ?? null;
  };
  expect([at(50, 10), at(550, 20), at(50, 120)]).toEqual(['2026-01-01', '2026-06-01', '2026-07-01']);
  expect(c.querySelectorAll('[data-pointed]')).toHaveLength(1);
  expect([at(550, 120), at(50, 70)]).toEqual([null, null]); // December, and between the rows
});
