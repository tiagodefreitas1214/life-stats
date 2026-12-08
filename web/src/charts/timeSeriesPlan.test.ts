// The over-time chart's plan: its scale, which values get a label, the goal lines, the x labels and the marks.
import { expect, test } from 'vitest';
import { fmt } from '../util';
import { niceStep, timeSeriesPlan, type SeriesPoint, type TimeSeriesInput } from './timeSeriesPlan';

const point = (v: number | null, extra: Partial<SeriesPoint> = {}): SeriesPoint => ({
  v,
  lo: null,
  hi: null,
  status: v === null ? 'empty' : 'neutral',
  short: 'x',
  mark: false,
  weekend: false,
  major: false,
  ...extra,
});

const input = (o: Partial<TimeSeriesInput>): TimeSeriesInput => ({
  kind: 'line',
  points: [],
  refs: [],
  trend: null,
  color: 'red',
  yLabel: 'hours',
  width: 640,
  height: 290,
  right: 18,
  fmt,
  tickFmt: null,
  min: null,
  max: null,
  gradientId: 'g1',
  ...o,
});

const texts = (plan: ReturnType<typeof timeSeriesPlan>) =>
  plan.shapes.filter((s) => s.tag === 'text').map((s) => s.text);

test('axis steps are 1, 2 or 5 times a power of ten', () => {
  expect(niceStep(0.3)).toBe(0.5);
  expect(niceStep(1)).toBe(1);
  expect(niceStep(1.4)).toBe(2);
  expect(niceStep(3)).toBe(5);
  expect(niceStep(7)).toBe(10);
  expect(niceStep(240)).toBe(500);
});

test('columns start at zero and label the latest and the highest value', () => {
  const plan = timeSeriesPlan(input({ kind: 'columns', points: [point(2), point(9), point(4), point(1)] }));
  expect(plan.columns).toBe(true);
  expect(plan.y(0)).toBe(plan.T + plan.ph); // zero sits on the base line
  const labels = plan.shapes.filter((s) => s.tag === 'text' && s.attrs.paintOrder === 'stroke').map((s) => s.text);
  expect(labels).toEqual(['9', '1']); // drawn left to right
  expect(plan.last).toBe(3);
});

test('a line leaves room above and below its values, inside a rating’s own bounds', () => {
  const plan = timeSeriesPlan(input({ points: [point(4), point(6), point(8)] }));
  const ticks = plan.shapes.filter((s) => s.tag === 'text' && s.attrs.textAnchor === 'end').map((s) => s.text);
  expect(ticks).toEqual(['3', '4', '5', '6', '7', '8', '9']);
  const rated = timeSeriesPlan(input({ points: [point(1), point(5), point(10)], min: 1, max: 10 }));
  const rTicks = rated.shapes.filter((s) => s.tag === 'text' && s.attrs.textAnchor === 'end').map((s) => s.text);
  expect(rTicks).toEqual(['2', '4', '6', '8', '10']); // nothing below the rating's lowest or above its highest
});

test('a gap breaks the solid line and is bridged by a faint dashed one', () => {
  const plan = timeSeriesPlan(input({ points: [point(5), point(6), point(null), point(7)] }));
  const dashed = plan.shapes.find((s) => s.attrs.strokeDasharray === '3 4');
  const solid = plan.shapes.find((s) => s.attrs.className === 'ln');
  expect(String(dashed?.attrs.d).match(/M/g)).toHaveLength(1);
  expect(String(solid?.attrs.d).match(/M/g)).toHaveLength(2);
});

test('goal lines outside the scale are left out; the others carry their label', () => {
  const plan = timeSeriesPlan(
    input({
      kind: 'columns',
      points: [point(2), point(3)],
      refs: [
        { v: 3, cls: 'good', label: 'target 3', amount: '3' },
        { v: -5, cls: 'ok', label: 'floor −5', amount: '−5' },
      ],
    }),
  );
  expect(texts(plan)).toContain('target 3');
  expect(texts(plan)).not.toContain('floor −5');
});

test('weekends are shaded, events marked, and month starts always labelled', () => {
  const points = [
    point(1, { short: '30 Nov' }),
    point(2, { short: '1 Dec', major: true, weekend: true }),
    point(3, { short: '2 Dec', mark: true }),
  ];
  const plan = timeSeriesPlan(input({ points }));
  expect(plan.shapes.filter((s) => s.tag === 'rect' && s.attrs.opacity === '.045')).toHaveLength(1);
  expect(plan.shapes.filter((s) => s.tag === 'path' && String(s.attrs.d).includes('l5,5'))).toHaveLength(1);
  const monthStart = plan.shapes.find((s) => s.text === '1 Dec');
  expect(monthStart?.attrs.fontWeight).toBe('500');
});

test('a trend line draws over the values, broken where there were too few days to average', () => {
  const plan = timeSeriesPlan(
    input({ points: [point(5), point(6), point(7), point(8)], trend: [null, 5.5, null, 7.5] }),
  );
  const lines = plan.shapes.filter((s) => s.attrs.className === 'ln');
  const trend = lines.at(-1);
  expect(trend?.attrs.strokeWidth).toBe(2.5);
  expect(String(trend?.attrs.d).match(/M/g)).toHaveLength(2);
  expect(plan.shapes.filter((s) => s.attrs.className === 'pt' && s.attrs.r === 3)).toHaveLength(4);
});

test('the chart grows wider than its box when there are many buckets, so it scrolls', () => {
  const points = Array.from({ length: 60 }, (_, i) => point(i));
  expect(timeSeriesPlan(input({ points, width: 400 })).width).toBe(60 * 18 + 48 + 18);
  expect(timeSeriesPlan(input({ points: points.slice(0, 5), width: 400 })).width).toBe(400);
});
