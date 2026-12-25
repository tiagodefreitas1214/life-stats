// @vitest-environment jsdom
// The small drawing of a card: only a shape. A gap stays a gap, a day alone is still seen, nothing is drawn from one
// value, and no number that isn't one reaches the picture.
import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import type { Spark } from '../stats/cards';
import { Sparkline } from './Sparkline';

const draw = (spark: Spark) => render(<Sparkline spark={spark} />).container;
const lines = (c: HTMLElement) => [...c.querySelectorAll('.spark-line')].map((p) => p.classList.contains('is-dot'));

test('a line breaks at a gap, and a day between two gaps is a dot; joined, it is one line', () => {
  const values = [1, 2, null, 5, null, 3, 4, 2];
  const broken = draw({ kind: 'line', values, joined: false });
  expect(lines(broken)).toEqual([false, true, false]);
  expect(broken.querySelectorAll('path[fill]')).toHaveLength(2); // the shade under each line
  expect(lines(draw({ kind: 'line', values, joined: true }))).toEqual([false]);
});

test('columns stand on 0, below it too, and a 0 or a gap has none', () => {
  const c = draw({ kind: 'cols', values: [2, 0, null, -2] });
  const cols = [...c.querySelectorAll('rect')].map((r) => [+r.getAttribute('y')!, +r.getAttribute('height')!]);
  expect(cols).toEqual([
    [2, 18],
    [20, 18],
  ]);
});

test('a dot for each day, as large as it was', () => {
  const dots = [
    { dot: 'full', size: 1, text: '' },
    { dot: 'tiny', size: 0, text: '' },
    { dot: 'none', size: 0, text: '' },
  ] as const;
  const c = draw({ kind: 'dots', dots: [...dots] });
  expect([...c.querySelectorAll('i')].map((i) => i.dataset.dot)).toEqual(['full', 'tiny', 'none']);
});

test('one value alone draws nothing, and equal values are a level line', () => {
  expect(draw({ kind: 'line', values: [null, 5, null], joined: false }).innerHTML).toBe('');
  const level = draw({ kind: 'line', values: [5, 5, 5], joined: false });
  expect(level.innerHTML).not.toMatch(/NaN|Infinity/);
  expect(lines(level)).toEqual([false]);
  expect(draw({ kind: 'cols', values: [0, 0, 0] }).querySelector('rect')).toBeNull();
});

test('it is not there for a screen reader: the card says its numbers', () => {
  expect(draw({ kind: 'line', values: [1, 2], joined: false }).firstElementChild!.getAttribute('aria-hidden')).toBe(
    'true',
  );
});
