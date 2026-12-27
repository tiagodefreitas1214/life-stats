// What an amount adds up to, by day, week and month: the capsules, "So far", the line of the goal and how strong each
// is drawn; and what must always hold, on random goals and days: the drawings agree with each other, with the card's
// figure and with what the app says of the goal.
import { beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Day, MetricVersionRow } from '../model/types';
import { askedOf, goalSummary, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { amountGran, amountsOf, type Amounts, type Capsule } from './amounts';
import { isPicked, shownRange, type RangeChoice, type RangeShown } from './range';
import { TONE } from './tones';

const TODAY = '2026-12-24'; // a Thursday
const START = '2025-01-01';
type Goal = NonNullable<Parameters<TestMetric['goal']>[1]>;

const rangeOf = (range: RangeChoice, at: Day | '' = '', from: Day | '' = '', to: Day | '' = ''): RangeShown =>
  shownRange({ range, at, from, to }, TODAY, START)!;
const NOV = () => rangeOf('month', '2026-11-01');
const DEC = () => rangeOf('month');
const YEAR = () => rangeOf('year');

beforeEach(() => fakeToday(TODAY));

/** A metric with these amounts by day in the store; a day not said has none. */
function amount(
  log: Record<Day, number>,
  goal: Goal | null = null,
  version: Partial<MetricVersionRow> = {},
  change: (m: TestMetric) => void = () => {},
  start: Day = START,
): Shown {
  const m = new TestMetric({ name: 'Study', summary: version.type === 'bool' ? null : 'total' });
  const v = m.version(start, { type: 'number', unit: 'h', when_blank: 'blank', ...version });
  if (goal) m.goal(start, goal);
  change(m);
  seedMetrics(
    [m],
    Object.entries(log).map(([d, n]) => loggedOn(d, [m, typed(v, n)])),
  );
  return shownOf(m.def, TODAY)!;
}
const on = (days: readonly Day[], n: number) => Object.fromEntries(days.map((d) => [d, n]));
const at = (a: Amounts | null, day: Day): Capsule => a!.capsules.find((c) => c.first <= day && c.last >= day)!;
const lines = (a: Amounts | null) => a!.capsules.map((c) => c.line?.goal ?? null);

const WEEKLY: Goal = { measure: 'total', period: 'week', target: 5 };
const LIMIT: Goal = { direction: 'at_most', target: 2 }; // 2 a day

test('how an amount starts: by day, by week, by month, and a calendar year always by month', () => {
  const starts = (['week', 'month', '3m', '6m', 'year', 'all'] as const).map((r) => amountGran(rangeOf(r)));
  expect(starts).toEqual(['day', 'day', 'week', 'week', 'month', 'month']);
  const early = shownRange({ range: 'year', at: '', from: '', to: '' }, '2026-01-09', '2026-01-02')!;
  expect(amountGran(early)).toBe('month');
  const picks: [Day, Day][] = [
    ['2026-10-01', '2026-11-14'], // 45 days
    ['2026-10-01', '2026-11-15'],
    ['2026-01-01', '2026-07-19'], // 200
    ['2026-01-01', '2026-07-20'],
  ];
  expect(picks.map(([a, b]) => amountGran(rangeOf('custom', '', a, b)))).toEqual(['day', 'week', 'week', 'month']);
  // A log in its first weeks: one capsule for all of it would say nothing.
  expect(amountGran(shownRange({ range: 'all', at: '', from: '', to: '' }, TODAY, '2026-11-10')!)).toBe('day');
});

describe('the capsules', () => {
  test('a 0 is a 0 and a day with no value is nothing; the days to come keep their place', () => {
    const s = amount({ '2026-12-21': 1.5, '2026-12-22': 0 });
    const week = amountsOf(s, rangeOf('week'), 'day')!;
    expect(week.capsules.map((c) => c.value)).toEqual([1.5, 0, null, null, null, null, null]);
    expect(week.soFar).toBeNull();
    expect(amountsOf(s, NOV(), 'day')).toBeNull(); // nothing logged in it
    expect(amountsOf(amount({}), rangeOf('week'), 'day')).toBeNull();
  });

  test('a week at the edge of the range is still a whole week', () => {
    const s = amount(on(listDays('2026-09-28', '2026-10-04'), 1));
    const three = amountsOf(s, rangeOf('3m'), 'week')!;
    expect(three.capsules[0]).toMatchObject({ first: '2026-09-28', last: '2026-10-04', value: 7 });
  });

  test('a goal by week has its line by week, and a single day of it is never good or bad', () => {
    const s = amount({ '2026-11-02': 2, '2026-11-04': 3, '2026-11-10': 4 }, { ...WEEKLY, ideal: 8 });
    const byWeek = amountsOf(s, rangeOf('3m'), 'week');
    expect(byWeek!.each).toBe('sum');
    expect(at(byWeek, '2026-11-02')).toMatchObject({ value: 5, past: true, line: { goal: 5, ideal: 8, lower: false } });
    expect(at(byWeek, '2026-11-10')).toMatchObject({ value: 4, past: false });
    const byDay = amountsOf(s, NOV(), 'day')!;
    expect(lines(byDay).every((x) => x === null)).toBe(true);
    expect(at(byDay, '2026-11-10').tone).toBe(1); // no step: the largest there is
  });

  test('a limit for each day is on the days, and weeks are a day’s average, never seven days added up', () => {
    const s = amount({ '2026-11-02': 4, '2026-11-03': 1, '2026-11-04': 1, '2026-11-09': 2.5 }, LIMIT);
    const byDay = amountsOf(s, NOV(), 'day');
    expect(at(byDay, '2026-11-02')).toMatchObject({ past: true, tone: 1, line: { goal: 2, lower: true } });
    expect(at(byDay, '2026-11-03').past).toBe(false);
    const byWeek = amountsOf(s, rangeOf('3m'), 'week');
    expect(byWeek!.each).toBe('average');
    expect(at(byWeek, '2026-11-02')).toMatchObject({ value: 2, past: false, line: { goal: 2 } }); // 6 over three days
    expect(at(byWeek, '2026-11-09')).toMatchObject({ value: 2.5, past: true });
  });

  test('by month, what each month asks: a daily limit steps with its length, and a weekly goal is four weeks', () => {
    const every = on(listDays(START, '2026-12-23'), 1);
    const limit = amountsOf(amount(every, LIMIT), YEAR(), 'month');
    expect(lines(limit)).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map((n) => n * 2));
    expect(limit!.each).toBe('sum');
    expect(lines(amountsOf(amount(every, WEEKLY), YEAR(), 'month'))).toEqual(Array(12).fill(20));
    const monthly = amountsOf(amount(every, { measure: 'total', period: 'month', target: 30 }), YEAR(), 'month')!;
    expect(lines(monthly)).toEqual(Array(12).fill(30));
    expect(monthly.capsules.map((c) => c.past)).toEqual(
      [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 0].map((n) => n >= 30),
    );
    // A goal by year is longer than a month.
    expect(lines(amountsOf(amount(every, { measure: 'total', period: 'year', target: 400 }), YEAR(), 'month'))).toEqual(
      Array(12).fill(null),
    );
  });

  test('set weekdays, a number of days, “stay between”, “none at all” and every N days', () => {
    const every = on(listDays('2026-10-01', '2026-12-23'), 3);
    const byDay = (goal: Goal) => amountsOf(amount(every, goal), NOV(), 'day');
    const some = byDay({ target: 2, weekdays: 0b0000001 }); // Mondays
    expect(at(some, '2026-11-02').line?.goal).toBe(2);
    expect(at(some, '2026-11-03')).toMatchObject({ line: null, past: false });
    expect(at(some, '2026-11-03').tone).toBeLessThanOrEqual(TONE.pale);
    expect(some!.soFar!.line).toBeNull();
    const days = byDay({ target: 3, days_count: 4, days_limit: 'at_least', period: 'week' });
    expect(at(days, '2026-11-03')).toMatchObject({ past: true, line: { goal: 3, ideal: null, lower: false } });
    expect(days!.soFar!.line).toBeNull();
    const between = byDay({ direction: 'between', target: 2, target_high: 4 });
    expect(at(between, '2026-11-03')).toMatchObject({ past: true, line: { goal: 2, high: 4 } });
    expect(between!.soFar!.line).toBeNull();
    for (const goal of [
      { direction: 'none', target: null },
      { target: 1, every_days: 3 },
    ] as Goal[]) {
      const none = byDay(goal);
      expect(lines(none).every((x) => x === null)).toBe(true);
      expect(none!.soFar!.line).toBeNull();
    }
  });

  test('an amount that goes below zero hangs from it, and is strong where its goal is met', () => {
    const s = amount({ '2026-12-21': -10, '2026-12-22': -4, '2026-12-23': 6 }, { target: -5 }, { min: -100 });
    const week = amountsOf(s, rangeOf('week'), 'day');
    expect(at(week, '2026-12-21')).toMatchObject({ value: -10, past: false });
    expect(at(week, '2026-12-22').past).toBe(true);
    for (const c of week!.capsules) expect(c.tone >= 0 && c.tone <= 1).toBe(true);
  });
});

describe('the days of a yes or no, by week and by month', () => {
  const DAYS: Goal = { target: 1, days_count: 3, days_limit: 'at_least', period: 'week', ideal: 5 };
  test('they add up, with the goal’s line where the goal counts them', () => {
    const s = amount(on(['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-10'], 1), DAYS, { type: 'bool' });
    const byWeek = amountsOf(s, rangeOf('3m'), 'week');
    expect(at(byWeek, '2026-11-02')).toMatchObject({ value: 3, past: true, line: { goal: 3, ideal: 5 } });
    expect(at(byWeek, '2026-11-10')).toMatchObject({ value: 1, past: false });
    expect(byWeek!.soFar).toBeNull();
    const byMonth = amountsOf(s, YEAR(), 'month');
    expect(at(byMonth, '2026-11-02')).toMatchObject({ value: 4, past: false, line: { goal: 12, ideal: 20 } });
  });

  test('asked for every day, a week is seven and a month all of its days', () => {
    const s = amount(on(listDays('2026-10-01', '2026-11-30'), 1), { target: 1 }, { type: 'bool' });
    expect(at(amountsOf(s, rangeOf('3m'), 'week'), '2026-11-02')).toMatchObject({ value: 7, line: { goal: 7 } });
    expect(at(amountsOf(s, YEAR(), 'month'), '2026-11-02')).toMatchObject({
      value: 30,
      past: true,
      line: { goal: 30 },
    });
  });
});

describe('“So far”', () => {
  test('a month over: it grows day by day, and passes its line on the day it was met', () => {
    const s = amount({ '2026-11-02': 10, '2026-11-12': 6, '2026-11-18': 4, '2026-11-25': 3 }, WEEKLY);
    const { soFar } = amountsOf(s, NOV(), 'day')!;
    expect(soFar!.points).toHaveLength(30);
    expect(soFar!.points.at(-1)!.total).toBe(23);
    expect(soFar!.line).toMatchObject({ goal: 20, lower: false });
    expect(soFar!.points[soFar!.crossed!]!.first).toBe('2026-11-18');
  });

  test('a month still running: its line is what the whole of it asks, and the days to come have no total', () => {
    const { soFar } = amountsOf(amount(on(listDays('2026-12-01', '2026-12-23'), 2), LIMIT), DEC(), 'day')!;
    expect(soFar!.line).toMatchObject({ goal: 62, lower: true });
    expect(soFar!.points[22]!.total).toBe(46);
    expect(soFar!.points[24]).toMatchObject({ first: '2026-12-25', total: null });
    expect(soFar!.crossed).toBeNull();
    // A pause still to come asks for nothing, and neither did a day left blank.
    const log = on(listDays('2026-12-01', '2026-12-20'), 2);
    const paused = amount(log, LIMIT, {}, (m) => void m.pause('2026-12-28', '2026-12-31'));
    expect(amountsOf(paused, DEC(), 'day')!.soFar!.line!.goal).toBe(2 * (20 + 4)); // 20 answered, and 24 to 27
  });

  test('a year goes month by month, up to what 52 weeks ask', () => {
    const { soFar } = amountsOf(amount(on(listDays(START, '2026-12-23'), 1), WEEKLY), YEAR(), 'month')!;
    expect(soFar).toMatchObject({ gran: 'month', line: { goal: 260 } });
    expect(soFar!.points.map((p) => p.total)).toEqual([31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 357]);
    expect(soFar!.crossed).toBe(8); // September
  });

  test('a metric that began within the range has no total before it, and grows from its first day', () => {
    const s = amount({ '2026-12-10': 2, '2026-12-12': 1 }, null, {}, () => {}, '2026-12-10');
    const { points } = amountsOf(s, DEC(), 'day')!.soFar!;
    expect(points.slice(7, 12).map((p) => p.total)).toEqual([null, null, 2, 2, 3]);
    const year = amountsOf(s, YEAR(), 'month')!.soFar!;
    expect(year.points.map((p) => p.total)).toEqual([...Array<null>(11).fill(null), 3]);
  });

  test('two picked dates about as long as a month have it, and longer or shorter ones don’t', () => {
    const s = amount(on(listDays(START, '2026-12-23'), 1), WEEKLY);
    const has = (from: Day, to: Day) => amountsOf(s, rangeOf('custom', '', from, to), 'day')!.soFar !== null;
    expect(has('2026-11-02', '2026-11-08')).toBe(false); // 7 days
    expect(has('2026-11-02', '2026-11-09')).toBe(true);
    expect(has('2026-10-01', '2026-11-14')).toBe(true); // 45
    expect(has('2026-10-01', '2026-11-15')).toBe(false);
  });

  test('a goal by month in its first month has its line, and in a year with a broken month it has none', () => {
    const MONTHLY: Goal = { measure: 'total', period: 'month', target: 20 };
    const first = amount({ '2026-12-20': 3 }, MONTHLY, {}, () => {}, '2026-12-15');
    expect(amountsOf(first, DEC(), 'day')!.soFar!.line!.goal).toBe(20);
    const every = on(listDays(START, '2026-12-23'), 1);
    expect(amountsOf(amount(every, MONTHLY), YEAR(), 'month')!.soFar!.line!.goal).toBe(240);
    const broken = amount(every, MONTHLY, {}, (m) => void m.pause('2026-03-10', '2026-03-12'));
    const year = amountsOf(broken, YEAR(), 'month');
    expect(year!.soFar!.line).toBeNull();
    // March counts only if it was met, and it was.
    expect(at(year, '2026-03-01')).toMatchObject({ value: 31, past: true, line: { goal: 20 } });
  });

  test('a value on a paused day doesn’t take the line away by itself', () => {
    const log = { ...on(listDays('2026-11-01', '2026-11-30'), 3), '2026-11-10': 1 };
    const s = amount(log, { target: 2 }, {}, (m) => void m.pause('2026-11-10', '2026-11-10'));
    expect(amountsOf(s, NOV(), 'day')!.soFar!.line!.goal).toBe(58);
  });

  test('every week met, though the month’s own days add up to less: the app says met, and there is no line', () => {
    // October's first and last weeks are met on days of September and November: 15 h in it, of the 20 it asks.
    const days = ['2026-10-07', '2026-10-14', '2026-10-21'];
    const october = (more: Day[]) => {
      const range = rangeOf('month', '2026-10-01');
      const s = amount(on([...days, ...more], 5), WEEKLY);
      return [goalSummary(s, range.from, range.to)!.status, amountsOf(s, range, 'day')!.soFar!.line?.goal ?? null];
    };
    expect(october(['2026-09-28', '2026-11-01'])).toEqual(['ok', null]);
    expect(october(['2026-09-28'])).toEqual(['low', 20]);
    expect(october(['2026-09-28', '2026-10-30'])).toEqual(['ok', 20]);
  });
});

// ------------------------------------------------------------ what must always hold

test('random goals and days: the drawings agree with each other, with the card and with the app', () => {
  const random = seeded(20261224);
  const int = (n: number) => Math.floor(random.next() * n);
  const pick = <T>(list: readonly T[]): T => list[int(list.length)]!;
  let drawn = 0;
  let differs = 0;
  let checked = 0;
  for (let round = 0; round < 400; round++) {
    const target = pick([0.5, 1, 2, 5, 7.5, 20]);
    const direction = pick(['at_least', 'at_most'] as const);
    const goal: Goal = pick<Goal>([
      { direction, target },
      { direction, measure: 'total', period: 'week', target: target * 5 },
      { direction, measure: 'total', period: 'month', target: target * 20 },
      { direction, measure: 'total', period: 'year', target: target * 250 },
      { direction, measure: 'average', period: 'week', target },
      { direction, measure: 'average', period: 'month', target },
      { direction, target, weekdays: 1 + int(127) },
      { direction, target, days_count: 1 + int(6), days_limit: pick(['at_least', 'at_most'] as const), period: 'week' },
      { direction: 'between', target, target_high: target * 2 },
      { direction: 'none', target: null },
      { target, every_days: 2 + int(9) },
    ]);
    if (int(3) === 0 && goal.target && (goal.direction ?? 'at_least') === 'at_least' && !goal.days_count)
      goal.ideal = goal.target * 1.5;
    const start = pick<Day>([START, '2025-11-20', '2026-03-10', '2026-11-12']);
    // How often it is logged, and how near the goal, so that every verdict comes up.
    const [often, near] = [pick([0.2, 0.6, 1]), pick([0.4, 0.9, 1, 1.1, 2])];
    const log: Record<Day, number> = {};
    for (const d of listDays(start, TODAY))
      if (random.next() < often) log[d] = Math.round(target * near * 2 * random.next() * 4) / 4;
    const s = amount(
      log,
      goal,
      { when_blank: pick(['blank', 'default'] as const) },
      (m) => {
        if (int(4) === 0) m.pause('2026-08-10', pick(['2026-08-12', '2026-09-20']));
        if (int(5) === 0) m.goal('2026-10-05', { ...goal, target: goal.target && goal.target * 2 });
        if (int(8) === 0) m.goal('2026-09-14', { measure: 'total', period: 'week', target: 9 });
      },
      start,
    );
    const over = [
      ...['2025-12-01', '2026-02-01', '2026-08-01', '2026-10-01', '2026-11-01'].map((d) => rangeOf('month', d)),
      rangeOf('year', '2025-01-01'),
      rangeOf('custom', '', '2026-08-05', '2026-09-10'),
    ];
    for (const range of [...over, DEC(), YEAR()]) {
      const gran = amountGran(range);
      const a = amountsOf(s, range, gran);
      if (!a) continue;
      checked++;
      // The capsules add up to the end of "So far", and to the figure on the card.
      const total = a.capsules.reduce((sum, c) => sum + (c.value ?? 0), 0);
      const end = a.soFar!.points.filter((p) => p.total !== null).at(-1)!.total!;
      expect(end).toBeCloseTo(total, 6);
      expect(end).toBeCloseTo(statOf(s, range.from, range.to).value!, 6);
      for (const c of a.capsules) {
        expect(c.tone >= 0 && c.tone <= 1).toBe(true);
        if (c.line && c.value !== null) expect(c.tone >= TONE.strong).toBe(c.past);
      }
      const { line } = a.soFar!;
      const picked = isPicked(range);
      const asked = askedOf(s, { ...range, picked });
      const summary = goalSummary(s, range.from, range.to, picked)!;
      if (asked && range.last < TODAY && summary.total?.asked != null) {
        // What the line stands for is what the app compares with: an average as many times as its days.
        const { total } = summary;
        expect(asked.asked).toBeCloseTo(total.asked! * (total.measure === 'average' ? total.days : 1), 6);
      }
      if (!line) {
        if (asked) differs++;
        continue;
      }
      drawn++;
      if (range.last >= TODAY) continue;
      // Over: at or past the line exactly when the app says met, or past a limit exactly when it says over.
      const { status } = summary;
      const [met, short] = [status === 'ok' || status === 'good', ['low', 'far', 'missed'].includes(status)];
      const said = JSON.stringify([goal, range.first, end, line, status]);
      if (line.lower) expect(end > line.goal + 1e-9, said).toBe(short);
      else expect(end >= line.goal - 1e-9, said).toBe(met);
    }
  }
  expect(checked).toBeGreaterThan(2000);
  expect(drawn).toBeGreaterThan(800);
  // It is left out for what the two say only now and then: a pause, or every week met with less than the month asks.
  expect(differs / drawn).toBeLessThan(0.05);
}, 120_000);

test('random days of a yes or no: its months count what the card counts, and their line is what the app compares with', () => {
  const random = seeded(7);
  const int = (n: number) => Math.floor(random.next() * n);
  let lined = 0;
  for (let round = 0; round < 120; round++) {
    const goal: Goal = [
      { target: 1, days_count: 1 + int(7), days_limit: 'at_least' as const, period: 'week' as const },
      { target: 1, days_count: int(4), days_limit: 'at_most' as const, period: 'week' as const },
      { target: 1, days_count: 1 + int(31), days_limit: 'at_least' as const, period: 'month' as const },
      { target: 1 },
      { target: 1, weekdays: 1 + int(127) },
    ][int(5)]!;
    const [often, start] = [random.next(), int(2) ? START : '2026-05-20'];
    const log = on(
      listDays(start, TODAY).filter(() => random.next() < often),
      1,
    );
    const pause = int(3) === 0;
    const s = amount(
      log,
      goal,
      { type: 'bool', when_blank: 'default' },
      (m) => void (pause && m.pause('2026-08-10', '2026-08-20')),
      start,
    );
    for (const c of amountsOf(s, YEAR(), 'month')?.capsules ?? []) {
      if (c.value === null) continue;
      const from = c.first < start ? start : c.first;
      const to = c.last < TODAY ? c.last : TODAY;
      expect(c.value).toBe(statOf(s, from, to).value);
      if (!c.line || c.last >= TODAY) continue;
      lined++;
      const { total, status } = goalSummary(s, from, to)!;
      if (total?.asked != null) expect(c.line.goal).toBe(total.asked);
      const [met, short] = [status === 'ok' || status === 'good', ['low', 'far', 'missed'].includes(status)];
      expect(c.past, JSON.stringify([goal, c, status])).toBe(c.line.lower ? short : met);
    }
  }
  expect(lined).toBeGreaterThan(400);
}, 60_000);
