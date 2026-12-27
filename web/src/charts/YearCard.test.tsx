// @vitest-environment jsdom
// The twelve circles of a year on a card: two rows of six, or three of four beside a taller card whenever that makes
// them larger, and never smaller than two rows of six are.
import { render } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import type { DotDrawing } from '../stats/dots';
import { fakeRoom, measured } from '../testing/room';
import { DotCard } from './DotCard';
import { shapeIn } from './YearCard';

beforeEach(fakeRoom);

/** As high as its own CSS makes the place for two rows of six, or three of four on a phone (.yearcard). */
const least = (width: number, narrow: boolean, text = 1) => {
  const [columns, rows, gap] = narrow ? [4, 3, 5] : [6, 2, 8];
  return (rows * width) / columns + rows * (3 + 12.1 * text) + (rows - 1) * gap;
};

test('three rows of four when that makes the circles larger, as large as the room lets them', () => {
  const room = (height: number, width = 300) => ({ width, height, text: 1 });
  expect(shapeIn(12, false, room(least(300, false)))).toMatchObject({ columns: 6, side: 50 });
  expect(shapeIn(12, false, room(200))).toMatchObject({ columns: 6, side: 50 }); // three rows would be as low as 46
  const taller = shapeIn(12, false, room(260));
  expect(taller.columns).toBe(4);
  expect(taller.side).toBeCloseTo((260 - 3 * 15.1 - 16) / 3, 5);
  expect(shapeIn(12, false, room(400))).toMatchObject({ columns: 4, side: 75 }); // as wide as they can be
  expect(shapeIn(12, true, room(400, 140))).toMatchObject({ columns: 4, side: 35 });
  expect(shapeIn(12, false, null)).toEqual({ columns: 6, width: 276, side: 46 });
});

test('in any room they are never smaller than before, and they fit in it', () => {
  for (const narrow of [false, true])
    for (const text of [0.9, 1, 1.15])
      for (let width = 110; width <= 420; width += 7)
        for (const more of [0, 3, 20, 60, 150]) {
          const height = least(width, narrow, text) + more;
          const { columns, side } = shapeIn(12, narrow, { width, height, text });
          const at = JSON.stringify({ narrow, text, width, more });
          expect(side, at).toBeGreaterThanOrEqual(width / (narrow ? 4 : 6) - 1e-9);
          expect(columns * side, at).toBeLessThanOrEqual(width + 1e-9);
          const rows = 12 / columns;
          const words = rows * (3 + 12.1 * text) + (rows - 1) * (narrow ? 5 : 8);
          expect(rows * side + words, at).toBeLessThanOrEqual(height + 1e-6);
        }
});

test('each month keeps its own number and letter, and its circle, in two rows and in three', () => {
  const dots = Array.from({ length: 12 }, (_, i) => {
    const day = `2026-${String(i + 1).padStart(2, '0')}-01`;
    return {
      dot: 'full',
      size: i / 12,
      tone: null,
      column: i,
      row: 0,
      from: day,
      to: day,
      done: i,
      counted: 30,
    } as const;
  });
  const across = dots.map((_, at) => ({ at, text: 'JFMAMJJASOND'[at]!, short: 'JFMAMJJASOND'[at]! }));
  const drawing: DotDrawing = { layout: 'year', columns: 12, rows: 1, dots, across, down: [] };
  const { container } = render(<DotCard drawing={drawing} narrow={false} />);
  const rows = () => [...container.querySelectorAll('.yc-row')].map((r) => r.textContent);
  expect(rows()).toEqual(['012345JFMAMJ', '67891011JASOND']);
  measured(container.querySelector('.yc-rows')!, { width: 300, height: 300 });
  expect(rows()).toEqual(['0123JFMA', '4567MJJA', '891011SOND']);
  for (const svg of container.querySelectorAll('svg')) {
    expect(svg.getAttribute('viewBox')).toBe('0 0 300 75');
    expect(svg.innerHTML).not.toContain('NaN');
    expect(svg.querySelector('[data-dot="level"]')!.getAttribute('d')!.match(/M/g)).toHaveLength(4);
  }
});
