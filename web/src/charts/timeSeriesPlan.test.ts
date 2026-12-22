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
  goal: [],
  high: [],
  ideal: [],
  goalLabel: '',
  idealLabel: '',
  changes: [],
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

const dashedPaths = (plan: ReturnType<typeof timeSeriesPlan>) =>
  plan.shapes.filter((s) => s.tag === 'path' && s.attrs.strokeDasharray === '6 4');

test('the goal and the ideal are dashed lines that step where the goal changed, with their words at the end', () => {
  const plan = timeSeriesPlan(
    input({
      kind: 'columns',
      points: [point(2), point(3), point(2.5), point(3)],
      goal: [2, 2, 2.5, 2.5],
      ideal: [2.5, 2.5, 3, 3],
      goalLabel: 'goal 2.5',
      idealLabel: 'ideal 3',
    }),
  );
  const [goal, ideal] = dashedPaths(plan);
  expect(goal?.attrs.stroke).toBe('var(--ok-mark)');
  expect(ideal?.attrs.stroke).toBe('var(--good-mark)');
  // One run each, with one step up where the goal changed.
  expect(String(goal?.attrs.d).match(/M/g)).toHaveLength(1);
  expect(String(goal?.attrs.d).match(/V/g)).toHaveLength(1);
  expect(texts(plan)).toEqual(expect.arrayContaining(['goal 2.5', 'ideal 3']));
});

test('a goal line is broken where a bucket has no goal, and left out where it falls outside the scale', () => {
  const plan = timeSeriesPlan(
    input({ kind: 'columns', points: [point(2), point(3), point(2)], goal: [-5, null, 2], goalLabel: 'goal 2' }),
  );
  const [goal] = dashedPaths(plan);
  expect(String(goal?.attrs.d).match(/M/g)).toHaveLength(1); // only the last bucket's
  expect(texts(plan)).toContain('goal 2');
});

test('the day the measurement changed is a dashed line where its bucket starts, with what changed', () => {
  const plan = timeSeriesPlan(
    input({ points: [point(2), point(3), point(6), point(7)], changes: [{ i: 2, label: '0–10 from here' }] }),
  );
  const mark = plan.shapes.find((s) => s.tag === 'line' && s.attrs.strokeDasharray === '3 3');
  expect(mark?.attrs.x1).toBe(plan.L + 2 * plan.bw);
  expect(texts(plan)).toContain('0–10 from here');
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
