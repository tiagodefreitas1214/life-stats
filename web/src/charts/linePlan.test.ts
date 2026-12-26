// The main chart's line as it is planned: its colours against the goal, the lines and their words, what is missing,
// the months, two metrics, and any width.
import { describe, expect, test } from 'vitest';
import type { GoalLine } from '../stats';
import { linePlan, type LineInput, type LinePlan, type PlanInput } from './linePlan';

const goal = (o: Partial<GoalLine> = {}): GoalLine => ({ goal: 5, high: null, ideal: null, lower: false, ...o });

const metric = (line: (number | null)[], o: Partial<LineInput> = {}): LineInput => ({
  line,
  days: null,
  spread: null,
  joined: false,
  goals: line.map(() => null),
  zoned: true,
  kept: null,
  zero: true,
  min: 0,
  max: null,
  tick: String,
  labels: { goal: 'goal 5', high: 'up to 8', ideal: 'ideal 7' },
  ...o,
});

const plan = (list: LineInput[], o: Partial<PlanInput> = {}): LinePlan =>
  linePlan({
    width: 800,
    height: 340,
    text: 1,
    list,
    slots: list[0]!.line.length,
    label: (i) => 'd' + i,
    weekends: () => false,
    events: [],
    changes: [],
    months: [],
    ...o,
  });

/** What colour the curve has at a value: "main", "ideal", and "pale" below its goal. */
function colorAt(p: LinePlan, v: number, i = 0): string {
  const x = p.x(i);
  const zone = p.curves[0]!.zones.find((z) => x >= z.x0 && x < z.x1)!;
  const at = p.y(0, v) / p.height;
  for (let k = 0; k < zone.stops.length; k += 2) {
    const [a, b] = [zone.stops[k]!, zone.stops[k + 1]!];
    if (at >= a.at && at <= b.at) return a.tone === 'low' ? 'pale' : a.tone;
  }
  throw new Error('no colour at ' + v);
}

describe('the line says how it goes by itself', () => {
  const values = [2, 4, 5, 6, 7, 9];

  test('to reach: pale below the goal, full at it, the ideal’s colour from the ideal up', () => {
    const p = plan([metric(values, { goals: values.map(() => goal({ ideal: 7 })) })]);
    expect(values.map((v) => colorAt(p, v))).toEqual(['pale', 'pale', 'main', 'main', 'ideal', 'ideal']);
  });

  test('a limit: full up to it, pale over it, the ideal’s colour from the ideal down', () => {
    const p = plan([metric(values, { goals: values.map(() => goal({ lower: true, ideal: 2 })) })]);
    expect(values.map((v) => colorAt(p, v))).toEqual(['ideal', 'main', 'main', 'pale', 'pale', 'pale']);
  });

  test('stay between: full inside, pale outside, with its band and both its numbers', () => {
    const p = plan([metric(values, { goals: values.map(() => goal({ goal: 4, high: 7 })) })]);
    expect(values.map((v) => colorAt(p, v))).toEqual(['pale', 'main', 'main', 'main', 'main', 'pale']);
    expect(p.between).toHaveLength(1);
    expect(p.between[0]!.y).toBeCloseTo(p.y(0, 7));
    expect(p.between[0]!.y + p.between[0]!.h).toBeCloseTo(p.y(0, 4));
    expect(p.shape).toBe(''); // its band is what is behind it
  });

  test('a goal that changed judges each day by its own, and its line steps there once', () => {
    const goals = [goal(), goal(), goal({ goal: 8 }), goal({ goal: 8 })];
    const p = plan([metric([6, 6, 6, 6], { goals })]);
    expect([0, 1, 2, 3].map((i) => colorAt(p, 6, i))).toEqual(['main', 'main', 'pale', 'pale']);
    const line = p.guides.find((g) => g.kind === 'goal')!;
    expect(line.d.match(/M/g)).toHaveLength(1);
    expect(line.d.match(/V/g)).toHaveLength(1);
  });

  test('a stretch with no goal has the main colour and no line over it; none at all, no colours to learn', () => {
    const p = plan([metric([1, 1, 1], { goals: [null, goal(), goal()] })]);
    expect([0, 1, 2].map((i) => colorAt(p, 1, i))).toEqual(['main', 'pale', 'pale']);
    expect(p.guides[0]!.d.startsWith(`M${p.x0 + p.slot} `)).toBe(true);
    expect(plan([metric([1, 1, 1])]).curves[0]!.zones).toEqual([]);
    // Not what the goal is judged by (a goal by month, day by day): one colour, and the line of the goal.
    const byMonth = plan([metric([1, 1], { zoned: false, goals: [goal(), goal()] })]);
    expect(byMonth.curves[0]!.zones).toEqual([]);
    expect(byMonth.guides).toHaveLength(1);
  });
});

test('days with nothing are a thin dashed line, or none where the last value stays; one day alone is a dot', () => {
  const values = [5, 6, null, 7, 8, null, 9];
  const p = plan([metric(values)]);
  expect(p.curves[0]!.d.match(/M/g)).toHaveLength(2);
  expect(p.curves[0]!.thin.match(/M/g)).toHaveLength(2);
  expect(p.curves[0]!.alone).toEqual([[p.x(6), p.y(0, 9)]]);
  const kept = plan([metric(values, { joined: true, kept: { from: 4, to: 6, v: 8 } })]);
  expect(kept.curves[0]!.d.match(/M/g)).toHaveLength(1);
  expect(kept.curves[0]!.thin).toBe('');
  expect(kept.curves[0]!.alone).toEqual([]);
  expect(kept.kept).toBe(`M${kept.x(4)} ${kept.y(0, 8)}H${kept.x(6)}`);
  expect(plan([metric([null, null])]).curves[0]!.d).toBe('');
});

test('the shape behind it is each day’s own value, and by week its lowest and highest day', () => {
  const byDay = plan([metric([5, 5, 5], { days: [3, 9, 4] })]);
  expect(byDay.shape).toContain(' ' + Math.round(byDay.y(0, 9) * 10) / 10);
  const byWeek = plan([
    metric([5, null, 6], {
      zero: false,
      min: null,
      spread: [
        { lo: 2, hi: 9 },
        { lo: 1, hi: 10 },
        { lo: 3, hi: 8 },
      ],
    }),
  ]);
  expect(byWeek.shape).toBe('');
  expect(byWeek.spread).toBe(''); // two weeks apart, neither beside the other
  // Everything drawn is on the axis, the highest day too.
  expect(byWeek.y(0, 10)).toBeGreaterThanOrEqual(byWeek.top);
});

test('the days to come of a week still running keep their room, with no line on them', () => {
  const p = plan([metric([5, 6], { goals: [goal(), goal()] })], { slots: 7 });
  expect(p.slot).toBeCloseTo((p.x1 - p.x0) / 7);
  expect(p.x(1)).toBeLessThan(p.x0 + 2 * p.slot);
  expect(p.guides[0]!.d.endsWith('H' + p.x1)).toBe(true); // the goal is there all week
});

test('the months of a goal by month: each with its own height, and no words for single days', () => {
  const p = plan([metric([5, 6, 7, 8])], {
    months: [
      { start: 0, end: 1.5, v: 5, under: { start: 0, end: 1.5 } },
      { start: 1.5, end: 4, v: null, under: { start: 1.5, end: 4 } },
    ],
  });
  expect(p.months.map((m) => m.y === null)).toEqual([false, true]);
  expect(p.months[1]!.x).toBeCloseTo(p.months[0]!.x + p.months[0]!.w);
  expect(p.labels).toEqual([]);
});

test('two metrics: one curve in the main colour and one in the text’s, each on its own scale, and no goal', () => {
  const goals = [goal(), goal()];
  const p = plan([metric([5, 6], { goals }), metric([5000, 9000], { goals })]);
  expect(p.curves.map((c) => c.tone)).toEqual(['main', 'compared']);
  expect([p.guides, p.between, p.shape, p.curves[0]!.zones]).toEqual([[], [], '', []]);
  expect(p.ticks2.length).toBeGreaterThan(1);
  for (const [k, v] of [
    [0, 5],
    [1, 9000],
  ] as const) {
    expect(p.y(k, v)).toBeGreaterThanOrEqual(p.top);
    expect(p.y(k, v)).toBeLessThanOrEqual(p.base);
  }
});

test('the words of the goal and the ideal never cover each other, however near their lines are', () => {
  const goals = [goal({ goal: 7.25, ideal: 7.5 }), goal({ goal: 7.25, ideal: 7.5 })];
  for (const width of [320, 800]) {
    for (const text of [1, 1.3]) {
      const p = plan([metric([2, 12], { goals })], { width, text });
      const [a, b] = p.guides.map((g) => g.label!.y).sort((x, y) => x - y);
      expect(b! - a!).toBeGreaterThanOrEqual(12 * text);
    }
  }
});

test('in a year the line has its own weeks, with room before and after, and each month its name in its own part', () => {
  const weeks = Array.from({ length: 12 }, (_, i) => ({
    start: i * 4.4 - 20,
    end: (i + 1) * 4.4 - 20,
    text: 'Sept',
    short: 'S',
  }));
  const goals = Array(3).fill(goal());
  const year = (width: number, text = 1) =>
    plan([metric([5, 6, 7], { goals })], { width, text, slots: 53, lead: 20, names: weeks });
  const p = year(1000);
  expect(p.x(0)).toBeCloseTo(p.x0 + 20.5 * p.slot);
  expect(p.start).toBeCloseTo(p.x0 + 20 * p.slot);
  expect(p.labels.map((l) => l.text)).toEqual(Array(12).fill('Sept'));
  expect(p.labels[0]!.x).toBeCloseTo(p.x0 + 2.2 * p.slot);
  const [from, , to] = p.guides[0]!.d.match(/[\d.]+/g)!.map(Number);
  expect([from, Math.round(to!)]).toEqual([p.start, Math.round(p.x1)]); // from the metric's first week, and on
  expect(year(390).labels.map((l) => l.text)).toEqual(Array(12).fill('S'));
  expect(year(460, 1.3).labels.map((l) => l.text)).toEqual(Array(12).fill('S')); // all of them or none
});

test('a week with nothing measured is no 0 on the scale of its lowest and highest days', () => {
  const p = plan([
    metric([73, null, 74], { zero: false, min: 0, spread: [{ lo: 72, hi: 74 }, null, { lo: 73, hi: 75 }] }),
  ]);
  expect(p.y(0, 0)).toBeGreaterThan(p.height * 5);
});

test('at any width and text size, what is written along the days fits and never touches', () => {
  for (const width of [290, 360, 700, 1100]) {
    for (const text of [0.9, 1, 1.15, 1.3]) {
      for (const n of [1, 2, 7, 31, 92, 366]) {
        const p = plan([metric(Array(n).fill(5))], { width, text, label: () => '30 Sept' });
        expect(p.labels.length).toBeGreaterThan(0);
        const half = ('30 Sept'.length * 6.7 * text) / 2;
        p.labels.forEach((l, i) => {
          expect(l.x - half).toBeGreaterThanOrEqual(-0.01);
          expect(l.x + half).toBeLessThanOrEqual(width + 0.01);
          if (i) expect(l.x - p.labels[i - 1]!.x).toBeGreaterThan(half);
        });
        expect(p.x1).toBeGreaterThan(p.x0);
      }
    }
  }
});

test('events are once per day, weekends only where a day has some width, and a change says what it is', () => {
  const p = plan([metric([1, 2, 3])], {
    events: [1, 1],
    weekends: (i) => i > 0,
    changes: [{ i: 2, label: '0–10 from here' }],
  });
  expect(p.events).toEqual([p.x(1)]);
  expect(p.weekends).toHaveLength(2);
  expect(p.changes).toEqual([{ x: p.x0 + 2 * p.slot, label: '0–10 from here', end: true }]);
  expect(plan([metric(Array(366).fill(1))], { weekends: () => true }).weekends).toEqual([]);
});
