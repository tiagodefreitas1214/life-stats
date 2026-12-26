// @vitest-environment jsdom
// The small drawing of a card. A gap stays a gap, a day alone is still seen, nothing is drawn from one value, a 0 is a
// dot and a day with nothing logged is not, and no number that isn't one reaches the picture.
import { render } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import type { Capsule } from '../stats/amounts';
import type { AmountDrawing, Spark, YearLine } from '../stats/cards';
import { fakeRoom, measured } from '../testing/room';
import { Sparkline } from './Sparkline';

beforeEach(fakeRoom);

const draw = (spark: Spark) => render(<Sparkline spark={spark} room="wide" words={{}} />).container;
const line = (values: (number | null)[], joined = false): Spark => ({
  kind: 'line',
  values,
  joined,
  gran: 'day',
  places: values.map((_, i) => ({ key: String(i), days: [String(i)] })),
  year: null,
});
const lines = (c: HTMLElement) => [...c.querySelectorAll('.spark-line')].map((p) => p.classList.contains('is-dot'));

const capsules = (values: (number | null)[], goal: number | null = null): Capsule[] =>
  values.map((value, i) => ({
    first: `2026-12-0${i + 1}`,
    last: `2026-12-0${i + 1}`,
    value,
    counted: value === null ? 0 : 1,
    line: goal === null ? null : { goal, high: null, ideal: null, lower: false },
    past: goal !== null && (value ?? 0) >= goal,
    tone: 0.5,
  }));
const amounts = (values: (number | null)[], more: Partial<AmountDrawing> = {}, goal: number | null = null): Spark => ({
  kind: 'amounts',
  drawing: {
    amounts: { gran: 'day', each: 'sum', capsules: capsules(values, goal), soFar: null, turn: null, parts: null },
    title: 'Each day',
    line: '',
    soFar: '',
    turn: '',
    over: null,
    under: [],
    ...more,
  },
});

test('a line breaks at a gap, and a day between two gaps is a dot; joined, it is one line', () => {
  const values = [1, 2, null, 5, null, 3, 4, 2];
  const broken = draw(line(values));
  expect(lines(broken)).toEqual([false, true, false]);
  expect(broken.querySelectorAll('path[fill]')).toHaveLength(2); // the shade under each line
  expect(lines(draw(line(values, true)))).toEqual([false]);
});

test('a year: the line stands where its weeks do, in a band from the lowest to the highest day, over its months', () => {
  const year = (averages: YearLine['averages']): Spark => ({
    ...(line([5, 6, null, 4]) as Extract<Spark, { kind: 'line' }>),
    year: {
      at: [0.1, 0.12, 0.14, 0.9],
      spread: [{ lo: 4, hi: 6 }, { lo: 5, hi: 8 }, null, { lo: 4, hi: 4 }], // prettier-ignore
      letters: [...'JFMAMJJASOND'],
      averages,
    },
  });
  const c = draw(year({ texts: ['5.5', ...Array<string>(10).fill(''), '4'], long: false }));
  const [first, alone] = [...c.querySelectorAll('.spark-line')].map((p) => p.getAttribute('d')!);
  expect(first).toMatch(/^M30 /);
  expect(alone).toMatch(/^M270 /);
  // The band goes round the line, never through it; a week alone has none, and there is no shade under the line.
  expect(c.querySelectorAll('.spark-spread')).toHaveLength(1);
  expect(c.querySelector('linearGradient')).toBeNull();
  const [high, low] = c.querySelector('.spark-spread')!.getAttribute('d')!.split('L').map((d) => Number(/^M?[\d.]+ ([\d.]+)/.exec(d)![1])) as [number, number]; // prettier-ignore
  const at = Number(/^M[\d.]+ ([\d.]+)/.exec(first!)![1]);
  expect(high).toBeLessThan(at);
  expect(low).toBeGreaterThan(at - 4);
  expect(c.innerHTML).not.toMatch(/NaN|Infinity/);
  const [letters, means] = [...c.querySelectorAll('.spark-months > div')].map((d) => [...d.children].map((x) => x.textContent)); // prettier-ignore
  expect(letters!.join('')).toBe('JFMAMJJASOND');
  expect(means!.filter(Boolean)).toEqual(['5.5', '4']);
  expect(draw(year(null)).querySelectorAll('.spark-months > div')).toHaveLength(1);
});

test('beside a taller card, the capsules and “So far” grow into the room, and nothing in them is stretched', () => {
  const c = draw(amounts([2, 1, 4]));
  const plot = c.querySelector('.am-plot')!;
  const tall = () => Number(c.querySelector('.am-capsule:last-of-type')!.getAttribute('height'));
  const before = tall();
  measured(plot, { width: 540, height: 400 });
  expect(plot.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 270 200');
  expect(tall()).toBeCloseTo((before * 199) / 91, 0);
});

test('a 0 is a small dot on the floor, and a day with nothing logged is nothing at all', () => {
  const c = draw(amounts([2, 0, null, 1]));
  expect(c.querySelectorAll('.am-capsule')).toHaveLength(2);
  expect(c.querySelectorAll('.am-zero')).toHaveLength(1);
  expect(c.querySelector('.am-line')).toBeNull(); // no goal, no line
  expect(draw(amounts([2, 1], {}, 1.5)).querySelectorAll('.am-line')).toHaveLength(1);
});

test('its words: the title, what the line is, what is left, and the value over each one but the empty', () => {
  const words = { line: 'limit 2 a day', turn: '3 left for 7 days', over: ['2', '0', '', '1'] };
  const c = draw(amounts([2, 0, null, 1], { ...words, under: [{ at: 0, text: 'M' }] }));
  expect(c.querySelector('.am-head')!.textContent).toBe('Each day · limit 2 a day3 left for 7 days');
  expect([...c.querySelectorAll('.am-over')].map((x) => x.textContent)).toEqual(['2', '0', '1']);
  expect(c.querySelector('.dc-across')!.textContent).toBe('M');
});

test('“So far” is pale up to its line and strong past it, with a dot where it got there', () => {
  const days = [2, 3, 1, 2, null, null, null, null, null];
  const total = (goal: number, crossed: number | null): Spark => {
    const points = [2, 5, 6, 8, null, null, null, null, null].map((n, i) => ({
      first: `2026-12-0${i + 1}`,
      last: `2026-12-0${i + 1}`,
      total: n,
    }));
    const spark = amounts(days, { soFar: `goal ${goal} h` }) as Extract<Spark, { kind: 'amounts' }>;
    spark.drawing.amounts.soFar = {
      gran: 'day',
      points,
      line: { goal, high: null, ideal: null, lower: false },
      crossed,
    };
    return spark;
  };
  const met = draw(total(2, 0));
  expect(met.querySelectorAll('.am-past')).toHaveLength(1);
  expect(met.querySelectorAll('.am-dot')).toHaveLength(1);
  // Met so soon that the total would run through the words: they go to the title.
  expect(met.querySelector('.am-goal')).toBeNull();
  expect(met.querySelector('.am-head')!.textContent).toBe('So far · goal 2 h');
  expect(draw(total(8, 3)).querySelector('.am-goal')!.textContent).toBe('goal 8 h');
  const running = draw(total(20, null));
  expect(running.querySelectorAll('.am-past, .am-dot')).toHaveLength(0);
  expect(running.querySelector('.am-goal')!.textContent).toBe('goal 20 h');
});

test('one value alone draws no line, and equal values are a level line', () => {
  expect(draw(line([null, 5, null])).innerHTML).toBe('');
  const level = draw(line([5, 5, 5]));
  expect(level.innerHTML).not.toMatch(/NaN|Infinity/);
  expect(lines(level)).toEqual([false]);
  const zeros = draw(amounts([0, 0, 0]));
  expect(zeros.innerHTML).not.toMatch(/NaN|Infinity/);
  expect(zeros.querySelectorAll('.am-zero')).toHaveLength(3);
});

test('the pictures are not there for a screen reader: the card says its numbers', () => {
  expect(draw(line([1, 2])).firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  const plots = draw(amounts([1, 2], { over: ['1', '2'] })).querySelectorAll('.am-plot, .dc-across');
  expect([...plots].map((p) => p.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
});
