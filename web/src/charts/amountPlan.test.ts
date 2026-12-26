// The plan of the capsules' chart: an axis in round steps from zero, both pictures on the same days, the words of the
// lines beside them or in the titles, and what each week comes to only where it has room.
import { describe, expect, test } from 'vitest';
import type { Capsule, SoFar } from '../stats/amounts';
import type { Stretch } from '../stats/calendar';
import type { GoalLine } from '../stats';
import { addDays } from '../util';
import { amountPlan, INSET, type AmountInput } from './amountPlan';

const MONDAY = '2026-11-30';
const line = (goal: number, more: Partial<GoalLine> = {}): GoalLine => ({
  goal,
  high: null,
  ideal: null,
  lower: false,
  ...more,
});
const capsule = (value: number | null, i: number, goal: GoalLine | null): Capsule => {
  const day = addDays(MONDAY, i);
  return { first: day, last: day, value, counted: value === null ? 0 : 1, line: goal, past: false, tone: 0.5 };
};
const sums = (values: readonly (number | null)[], goal: GoalLine | null): SoFar => {
  let total = 0;
  const points = values.map((v, i) => ({
    first: addDays(MONDAY, i),
    last: addDays(MONDAY, i),
    total: (total += v ?? 0),
  }));
  return { gran: 'day', points, line: goal, crossed: null };
};
const plan = (values: readonly (number | null)[], more: Partial<AmountInput> = {}, goal: GoalLine | null = null) =>
  amountPlan({
    width: 900,
    text: 1,
    capsules: values.map((v, i) => capsule(v, i, goal)),
    soFar: null,
    parts: null,
    tick: String,
    whole: false,
    most: null,
    words: { goal: goal ? 'goal 2 h a day' : '', ideal: '', soFar: '', soFarIdeal: '' },
    over: () => null,
    under: () => [],
    totals: [],
    ...more,
  });
const numbers = (list: readonly { text: string }[]) => list.map((q) => Number(q.text));

describe('the axis', () => {
  test('starts at zero and holds every value and every line', () => {
    for (const [values, goal] of [
      [[1, 2.5, null, 0], line(4, { ideal: 5 })],
      [[0.2, 0.1], null],
      [[1200, 3400], line(2000)],
      [[-3, 5, 1], null],
    ] as const) {
      const { each } = plan(values, {}, goal);
      const ticks = numbers(each.ticks);
      expect(ticks).toContain(0);
      const all = [...values, goal?.goal ?? 0, goal?.ideal ?? 0].filter((v) => v !== null);
      const [top, bottom] = [each.capsules.y(Math.max(...all)), each.capsules.y(Math.min(0, ...all))];
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(each.base - each.top + 1);
    }
  });

  test('has no halves for what is counted whole, and never more numbers than fit', () => {
    expect(numbers(plan([1, 2, 1], { whole: true }).each.ticks)).toEqual([0, 1, 2, 3]);
    expect(numbers(plan([1, 2, 1]).each.ticks).some((n) => !Number.isInteger(n))).toBe(true);
    expect(numbers(plan([5, 7, 3], { whole: true, most: 7 }).each.ticks).at(-1)).toBeLessThanOrEqual(7);
    for (const text of [1, 1.3]) {
      const { ticks } = plan([3, 97, 41], { text }).each;
      ticks.slice(1).forEach((q, i) => expect(ticks[i]!.y - q.y).toBeGreaterThanOrEqual(26 * text - 0.01));
    }
  });
});

describe('two pictures', () => {
  const values = Array.from({ length: 31 }, (_, i) => (i % 4 ? 1.5 : null));
  const month = (width: number, text = 1) =>
    plan(values, {
      width,
      text,
      soFar: sums(values, line(30)),
      words: { goal: 'goal 2 h a day', ideal: '', soFar: 'goal 30 h', soFarIdeal: '' },
    }, line(2)); // prettier-ignore

  test('stand on the same days, each inside its box', () => {
    const p = month(900);
    expect(p.width).toBe(900 - 2 * INSET);
    expect(p.sum!.grow.step).toBeCloseTo(p.each.capsules.step);
    expect(p.step).toBeCloseTo((p.x1 - p.x0) / 31);
    // The numbers of both have room on the left: the total has more digits.
    expect(p.x0).toBeGreaterThanOrEqual(26);
  });

  test('the words of a line are beside it on a laptop, and in the title where there is no room', () => {
    const wide = month(900);
    expect(wide.titled).toBe(false);
    expect([wide.sum!.beside, wide.each.beside].map((w) => w.map((x) => x.text))).toEqual([
      ['goal 30 h'],
      ['goal 2 h a day'],
    ]);
    expect(wide.x1).toBeLessThan(wide.width - 'goal 2 h a day'.length * 6.7);
    const phone = month(300);
    expect(phone.titled).toBe(true);
    expect([phone.sum!.beside, phone.each.beside]).toEqual([[], []]);
    expect(phone.x1).toBeGreaterThan(phone.width - 6);
  });

  test('a month on the narrowest phone still has its 3 px a day', () => {
    // 360 px less the page's and the card's edges.
    const { marks } = month(296, 1.3).each.capsules;
    for (const m of marks) if (m) expect(m.width).toBeGreaterThanOrEqual(3);
  });
});

test('a value over its capsule, and a word under it, stay inside the picture', () => {
  const p = plan([4, 1, 2], {
    over: () => ['4', '1', '2'],
    under: () => [{ at: 0, text: 'Monday 30 November' }, { at: 2, text: 'Wednesday 2 December' }],
    width: 340,
  }); // prettier-ignore
  p.each.over.forEach((w, i) => expect(w.y).toBeLessThan(p.each.top + p.each.capsules.marks[i]!.y));
  expect(Math.min(...p.each.over.map((w) => w.y))).toBeGreaterThan(8);
  const half = (text: string) => (text.length * 6.7) / 2;
  for (const w of p.each.under) {
    expect(w.x - half(w.text)).toBeGreaterThanOrEqual(-0.01);
    expect(w.x + half(w.text)).toBeLessThanOrEqual(p.width + 0.01);
  }
});

describe('what each week comes to', () => {
  const stretch = (from: number, to: number, cut: Partial<Stretch> = {}): Stretch => ({
    from,
    to,
    cutStart: false,
    cutEnd: false,
    tally: { text: '16 cups', short: '16', mark: null },
    ...cut,
  });
  const days = Array<number>(30).fill(1);
  const weeks = [stretch(0, 1, { cutStart: true }), ...[1, 8, 15, 22].map((i) => stretch(i, i + 7))];
  const months = [stretch(0, 30)];
  const says = (width: number, totals: AmountInput['totals'] = [weeks, months], text = 1) =>
    plan(days, { width, totals, text }).totals.map((x) => [x.stretch.from, x.says]);

  test('in full, then its number alone, then the months in its place; the same for all of them', () => {
    expect(says(900)).toEqual([[1, 'all'], [8, 'all'], [15, 'all'], [22, 'all']]); // prettier-ignore
    expect(says(480).map((x) => x[1])).toEqual(Array(4).fill('text'));
    expect(says(260).map((x) => x[1])).toEqual(Array(4).fill('short'));
    expect(says(150)).toEqual([[0, 'text']]);
    expect(says(260, [weeks, months], 1.3).map((x) => x[1])).toEqual(Array(4).fill('short'));
  });

  test('none where not even the months have room', () => {
    expect(says(150, [weeks])).toEqual([]);
    expect(says(900, [])).toEqual([]);
  });

  test('each is under its own days', () => {
    const p = plan(days, { totals: [weeks] });
    for (const { stretch: s, x, width } of p.totals) {
      expect(x).toBeCloseTo(p.x0 + s.from * p.step);
      expect(width).toBeCloseTo((s.to - s.from) * p.step);
    }
  });
});
