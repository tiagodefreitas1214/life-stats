// A month or longer judged by its total (ADR 0022; design/judging.md, "A period that is over, in Stats"): the design's
// numbers, every length of month from each weekday, and the rules that must always hold, on every goal the creator can
// make. Then two picked dates (ADR 0024; "Two picked dates"): what each goal asks of that many days, and the same
// rules. How a card says it, and which ranges it is for, are in stats.total.test.ts.
import { beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Day, MetricVersionRow } from '../model/types';
import { seedStore } from '../testing/fixtures';
import { everyGoal } from '../testing/goals';
import { logOf, picked, TestMetric, typed } from '../testing/metric';
import { addDays, daysFrom, eachDay, periodOf, weekdayOf } from './calendar';
import { goalOn, versionOn, type MetricDef } from './defs';
import { goalKind, inGoalUnit, judgeGoal } from './goals';
import { readDays, type DayLog, type MetricLog } from './reading';
import { isJudgedByDays, isJudgedByTotal, totalOver, type RangeTotal } from './total';

/** A metric that began long before the days tested. */
const START = '2024-01-01';

/** [from, to] of a metric with only this logged, as `today` sees it: what Stats works out from the store. */
function over(
  def: MetricDef,
  log: MetricLog,
  from: Day,
  to: Day,
  today: Day,
  start: Day = START,
  picked = false,
): RangeTotal {
  const readings = readDays(def, start, today, log, today);
  const end = to < today ? to : today;
  const touching = judgeGoal(def, readings, today).filter((j) => j.end >= from && j.start <= end);
  return totalOver({
    def,
    from,
    to: end,
    today,
    goal: goalOn(def, end)!,
    version: versionOn(def, end)!,
    periods: inGoalUnit(def, touching, end),
    readings: readings.filter((r) => r.day >= from && r.day <= end),
    picked,
  });
}

type Goal = Parameters<TestMetric['goal']>[1];
function metric(v: Partial<MetricVersionRow>, goal: Goal, from: Day = START) {
  const m = new TestMetric();
  const version = m.version(from, v);
  m.goal(from, goal);
  return { m, version };
}
const DAYS = (n: number, more: Goal = {}): Goal => ({
  target: 1,
  days_count: n,
  days_limit: 'at_least',
  period: 'week',
  ...more,
});
/** Every day listed with the same value. */
const each = (days: readonly Day[], v: MetricVersionRow, n: number): MetricLog =>
  logOf(Object.fromEntries(days.map((d) => [d, typed(v, n)])));

// November 2026: 30 days from a Sunday; October: 31 from a Thursday. Both long over.
const [NOV, NOV_END] = ['2026-11-01', '2026-11-30'];
const [OCT, OCT_END] = ['2026-10-01', '2026-10-31'];
const LATER = '2027-02-10';

describe('what a month asks, and how far it was', () => {
  test('3 days a week ask 12 days of every month: 12 are met, 11 and 7 below, 6 far below', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(3, { ideal: 5 }));
    // Only on the last days of the month, however few weeks that is.
    const done = (n: number) =>
      over(m.def, each(eachDay(addDays(NOV_END, 1 - n), NOV_END), version, 1), NOV, NOV_END, LATER);
    expect(done(12)).toMatchObject({ measure: 'days', value: 12, asked: 12, ideal: 20, state: 'met', limit: false });
    expect(done(11).state).toBe('below');
    expect(done(7).state).toBe('below');
    expect(done(6).state).toBe('far');
    expect(done(0)).toMatchObject({ state: 'far', value: 0, running: false });
    expect([done(19).state, done(20).state]).toEqual(['met', 'ideal']);
  });

  test('at most 2 days a week allow 10 in a month of 29 days or more: over from 11, far over from 15', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(2, { days_limit: 'at_most', ideal: 1 }));
    const done = (n: number) => over(m.def, each(eachDay(OCT, addDays(OCT, n - 1)), version, 1), OCT, OCT_END, LATER);
    expect(done(10)).toMatchObject({ value: 10, asked: 10, ideal: 5, state: 'met', limit: true });
    expect([done(5), done(11), done(14), done(15)].map((x) => x.state)).toEqual(['ideal', 'below', 'below', 'far']);
  });

  test('a total by week adds up the days of the month alone: 80 km for 20 a week', () => {
    const { m, version } = metric({ unit: 'km' }, { measure: 'total', period: 'week', target: 20 });
    // 30 km on the last day of October and the first of December, in weeks that November touches.
    const log = new Map([
      ...each([OCT_END, '2026-12-01'], version, 30),
      ...each(['2026-11-10', '2026-11-20'], version, 39),
    ]);
    expect(over(m.def, log, NOV, NOV_END, LATER)).toMatchObject({ value: 78, asked: 80, state: 'below' });
  });

  test('a yes or no asked for every day compares the days met with the days asked: 28 of 31 is below', () => {
    const { m, version } = metric({ type: 'bool' }, { target: 1 });
    const done = (n: number) => over(m.def, each(eachDay(OCT, addDays(OCT, n - 1)), version, 1), OCT, OCT_END, LATER);
    expect(done(28)).toMatchObject({ measure: 'days', value: 28, asked: 31, state: 'below' });
    expect([done(31), done(16), done(15)].map((x) => x.state)).toEqual(['met', 'below', 'far']);
  });

  test('a level asked for every day does too, and its ideal is for every one of those days', () => {
    const m = new TestMetric();
    const v = m.version(START, { type: 'level', when_blank: 'blank' });
    const [bad, good, best] = ['Bad', 'Good', 'Great'].map((name) => m.level(name));
    m.goal(START, { target: 1, ideal: 2 });
    const month = (at: (i: number) => typeof bad) =>
      over(
        m.def,
        logOf(Object.fromEntries(eachDay(NOV, NOV_END).map((d, i) => [d, picked(v, at(i)!)]))),
        NOV,
        NOV_END,
        LATER,
      );
    expect(month(() => best)).toMatchObject({ value: 30, asked: 30, state: 'ideal' });
    expect(month((i) => (i ? best : good)).state).toBe('met');
    expect(month((i) => (i ? best : bad))).toMatchObject({ value: 29, asked: 30, state: 'below', limit: false });
  });

  test('an amount asked for each day compares its average, over the days with a value', () => {
    const { m, version } = metric({ unit: 'L', when_blank: 'blank' }, { target: 2, ideal: 3 });
    // 20 days of 2.5 L and 5 of 0.4; the other five have nothing logged.
    const days = eachDay(NOV, NOV_END);
    const log = new Map([...each(days.slice(0, 20), version, 2.5), ...each(days.slice(20, 25), version, 0.4)]);
    const month = over(m.def, log, NOV, NOV_END, LATER);
    expect(month).toMatchObject({ measure: 'average', asked: 2, ideal: 3, days: 25, state: 'met' });
    expect(month.value).toBeCloseTo(2.08);
  });

  test('set weekdays: the average is of the days asked for, and no others', () => {
    // Monday, Wednesday and Friday; a lot on Sunday counts for nothing.
    const { m, version } = metric({ unit: 'min', when_blank: 'blank' }, { target: 30, weekdays: 21 });
    const log = logOf(
      Object.fromEntries(eachDay(NOV, NOV_END).map((d) => [d, typed(version, weekdayOf(d) === 6 ? 300 : 20)])),
    );
    expect(over(m.def, log, NOV, NOV_END, LATER)).toMatchObject({ value: 20, asked: 30, days: 13, state: 'below' });
  });

  test('a limit on each day is over by its average, and far over by half of it', () => {
    const { m, version } = metric({ unit: 'h' }, { direction: 'at_most', target: 2, ideal: 1 });
    // One day over is enough for a missed day, whatever the average.
    const at = (h: number) =>
      over(
        m.def,
        new Map([...each(eachDay(NOV, NOV_END), version, h), [NOV, { value: typed(version, 9) }]]),
        NOV,
        NOV_END,
        LATER,
      );
    expect(at(1.7)).toMatchObject({ state: 'met', limit: true });
    expect([at(0.5), at(2.5), at(2.9)].map((x) => x.state)).toEqual(['ideal', 'below', 'far']);
  });

  test('a rating is read by its place in its range, never by its raw number', () => {
    // From −5 to 5, at least 2: 0 is 5 of the 7 steps asked for, and −2 only 3 of them.
    const { m, version } = metric(
      { type: 'scale', min: -5, max: 5 },
      { measure: 'average', period: 'week', target: 2 },
    );
    const at = (n: number) => over(m.def, each(eachDay(NOV, NOV_END), version, n), NOV, NOV_END, LATER);
    expect(at(0)).toMatchObject({ value: 0, asked: expect.closeTo(2), state: 'below' });
    expect(at(-2).state).toBe('far');
    expect(at(2).state).toBe('met');
  });

  test('a rating whose range changed inside the month compares by percentage, on the range at its end', () => {
    const m = new TestMetric();
    const v1 = m.version(START, { type: 'scale', min: 0, max: 5 });
    const v2 = m.version('2026-11-16', { type: 'scale', min: 0, max: 10 });
    m.goal(START, { measure: 'average', period: 'week', target: 3 });
    m.goal('2026-11-16', { measure: 'average', period: 'week', target: 6 });
    const log = new Map([...each(eachDay(NOV, '2026-11-15'), v1, 2.5), ...each(eachDay('2026-11-16', NOV_END), v2, 5)]);
    const month = over(m.def, log, NOV, NOV_END, LATER);
    expect([month.value, month.asked]).toEqual([expect.closeTo(5), expect.closeTo(6)]);
    expect(month.state).toBe('below');
  });

  test('a limit of 0, or a goal of 0, is never far: there is no half of nothing', () => {
    const { m, version } = metric(
      { unit: 'cups' },
      { direction: 'at_most', measure: 'total', period: 'week', target: 0 },
    );
    expect(over(m.def, new Map(), NOV, NOV_END, LATER).state).toBe('met');
    expect(over(m.def, each([NOV], version, 5), NOV, NOV_END, LATER)).toMatchObject({ asked: 0, state: 'below' });
    const balance = metric({ unit: '€', min: -50 }, { target: 0 });
    const low = each(eachDay(NOV, NOV_END), balance.version, -1);
    expect(over(balance.m.def, low, NOV, NOV_END, LATER).state).toBe('below'); // 49 of the 50 from its lowest
  });
});

describe('however it was spread', () => {
  const { m, version } = metric({ type: 'bool' }, DAYS(3));
  const month = (days: Day[]) => over(m.def, each(days, version, 1), NOV, NOV_END, LATER);
  const weeksMet = (x: RangeTotal) => x.periods.map((j) => j.verdict === 'met');

  test('12 days, three a week, in two weeks or with an empty one: the same month, and different weeks', () => {
    const even = month(
      ['02', '04', '06', '09', '11', '13', '16', '18', '20', '23', '25', '27'].map((d) => '2026-11-' + d),
    );
    const two = month([...eachDay('2026-11-02', '2026-11-07'), ...eachDay('2026-11-16', '2026-11-21')]);
    const gap = month([
      ...eachDay('2026-11-02', '2026-11-05'),
      ...eachDay('2026-11-16', '2026-11-19'),
      ...eachDay('2026-11-23', '2026-11-26'),
    ]);
    for (const x of [even, two, gap]) expect(x).toMatchObject({ value: 12, asked: 12, state: 'met' });
    // The week of 26 October and the one of 30 November touch the month too.
    expect(weeksMet(even)).toEqual([false, true, true, true, true, false]);
    expect(weeksMet(two)).toEqual([false, true, false, true, false, false]);
    expect(weeksMet(gap)).toEqual([false, true, false, true, true, false]);
  });

  test('every month from 28 to 31 days, from each weekday: the same days every week, meeting every week, meet it', () => {
    const seen = new Map<string, Day>();
    for (let first = '2024-02-01'; seen.size < 28; first = addDays(periodOf(first, 'month').end, 1)) {
      const { end } = periodOf(first, 'month');
      const key = daysFrom(first, end) + 1 + ' days from ' + weekdayOf(first);
      if (!seen.has(key)) seen.set(key, first);
    }
    const patterns = Array.from({ length: 127 }, (_, i) => i + 1);
    for (const [key, first] of seen) {
      const { end } = periodOf(first, 'month');
      const today = addDays(end, 10);
      const days = eachDay(addDays(first, -7), addDays(end, 7));
      for (const bits of patterns) {
        const n = [0, 1, 2, 3, 4, 5, 6].filter((i) => bits & (1 << i)).length;
        const log = each(
          days.filter((d) => bits & (1 << weekdayOf(d))),
          version,
          1,
        );
        for (const limit of ['at_least', 'at_most'] as const) {
          const g = new TestMetric();
          g.versions.push(version);
          g.goal(START, DAYS(n, { days_limit: limit }));
          const x = over(g.def, log, first, end, today, addDays(first, -14));
          const weeks = limit === 'at_least' || key.startsWith('28') ? 4 : 5;
          expect([key, bits, limit, x.asked, x.state]).toEqual([key, bits, limit, n * weeks, 'met']);
        }
      }
    }
  }, 240_000);
});

describe('days that ask for nothing', () => {
  test('a first month asks for the whole weeks left, and is not judged with less than one', () => {
    const from = (day: Day) => {
      const { m, version } = metric({ type: 'bool' }, DAYS(3), day);
      return over(m.def, each([NOV_END], version, 1), NOV, NOV_END, LATER, day);
    };
    expect(from('2026-11-12')).toMatchObject({ value: 1, asked: 6 }); // 19 days: two weeks
    expect(from('2026-11-25')).toMatchObject({ asked: null, state: null, running: false }); // 6 days
  });

  test('paused and skipped days lower what is asked; a value on a paused day still adds up', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(3));
    m.pause('2026-11-02', '2026-11-15');
    const log = new Map<Day, DayLog>(each(['2026-11-05', '2026-11-17', '2026-11-18'], version, 1));
    expect(over(m.def, log, NOV, NOV_END, LATER)).toMatchObject({ value: 3, asked: 6 }); // 16 days
    for (const d of eachDay('2026-11-22', NOV_END)) log.set(d, { skipped: true });
    expect(over(m.def, log, NOV, NOV_END, LATER)).toMatchObject({ value: 3, asked: 3, state: 'met' }); // 7 days
  });

  test('a required day never answered is not asked for, and is counted apart', () => {
    const { m, version } = metric({ type: 'bool', required: 1 }, { target: 1 });
    const log = new Map([...each(eachDay(NOV, '2026-11-20'), version, 1), ...each(['2026-11-21'], version, 0)]);
    expect(over(m.def, log, NOV, NOV_END, LATER)).toMatchObject({
      value: 20,
      asked: 21,
      unanswered: 9,
      state: 'below',
    });
  });

  test('a goal by month adds up its whole months, and leaves out the one running and a broken one', () => {
    const { m, version } = metric({ unit: 'km' }, { measure: 'total', period: 'month', target: 50 });
    m.pause('2026-09-10', '2026-09-12');
    const log = new Map([
      ...each(['2026-08-05', '2026-09-05'], version, 40),
      ...each(['2026-10-05', '2026-11-05'], version, 45),
      ...each(['2026-12-05'], version, 49),
    ]);
    const year = over(m.def, log, '2026-08-01', '2026-12-20', '2026-12-20');
    expect(year).toMatchObject({ value: 130, asked: 150, whole: 3, state: 'below', running: true });
    // Longer than the range: a month isn't judged by the year around it.
    const yearly = metric({ unit: 'km' }, { measure: 'total', period: 'year', target: 500 });
    expect(over(yearly.m.def, log, OCT, OCT_END, LATER)).toMatchObject({ asked: null, state: null });
  });

  test('31 days a month ask a shorter month for all of its days', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(31, { period: 'month' }));
    const x = over(m.def, each(eachDay(NOV, '2026-11-29'), version, 1), NOV, NOV_END, LATER);
    expect(x).toMatchObject({ value: 29, asked: 30, state: 'below' });
  });
});

describe('a goal that changed inside the range', () => {
  test('a new number asks for each part with its own', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(3));
    m.goal('2026-11-16', DAYS(5)); // a Monday: 15 days before it, 15 after
    const x = over(m.def, each(eachDay('2026-11-10', '2026-11-25'), version, 1), NOV, NOV_END, LATER);
    expect(x).toMatchObject({ value: 16, asked: 3 * 2 + 5 * 2, state: 'met' });
  });

  test('another direction, kind or way of measuring starts afresh from there', () => {
    const at = (change: (m: TestMetric) => void, v: Partial<MetricVersionRow> = { unit: 'cups' }) => {
      const { m, version } = metric(v, { measure: 'total', period: 'week', target: 7 });
      change(m);
      return over(m.def, each(eachDay('2026-10-26', '2026-12-06'), version, 1), NOV, NOV_END, LATER);
    };
    const limit: Goal = { direction: 'at_most', measure: 'total', period: 'week', target: 7 };
    expect(at((m) => m.goal('2026-11-16', limit))).toMatchObject({ limit: true, value: 15, asked: 21 });
    expect(at((m) => m.goal('2026-11-16', { ...limit, measure: 'average', target: 2 }))).toMatchObject({
      measure: 'average',
      days: 15,
    });
    const litres = at((m) => {
      const v = m.version('2026-11-16', { unit: 'L' });
      m.goal('2026-11-16', { measure: 'total', period: 'week', target: 7 });
      expect(v.unit).toBe('L');
    });
    // The cups logged since then aren't litres: nothing counts, and nothing before is mixed in.
    expect(litres).toMatchObject({ value: null, asked: 14, state: null });
  });
});

describe('a month still running', () => {
  test('today counts only when it helps a goal to reach, and always for a limit', () => {
    const today = '2026-11-14'; // 13 finished days
    const reach = metric({ type: 'bool' }, DAYS(3));
    const at = (days: Day[]) => over(reach.m.def, each(days, reach.version, 1), NOV, NOV_END, today);
    expect(at(['2026-11-03'])).toMatchObject({ value: 1, asked: 3, running: true });
    expect(at(['2026-11-03', '2026-11-05', today])).toMatchObject({ value: 3, asked: 3, state: 'met' });

    const average = metric({ type: 'scale', min: 0, max: 10 }, { measure: 'average', period: 'week', target: 7 });
    const rated = (n: number) =>
      over(
        average.m.def,
        new Map([
          ...each(eachDay(NOV, '2026-11-13'), average.version, 6),
          [today, { value: typed(average.version, n) }],
        ]),
        NOV,
        NOV_END,
        today,
      );
    expect(rated(1)).toMatchObject({ value: expect.closeTo(6), days: 13 });
    expect(rated(10).days).toBe(14);

    const limit = metric({ unit: 'cups' }, { direction: 'at_most', measure: 'total', period: 'week', target: 7 });
    const cups = over(limit.m.def, each(eachDay(NOV, today), limit.version, 1), NOV, NOV_END, today);
    expect(cups).toMatchObject({ value: 14, asked: 14, state: 'met' });
  });

  test('with no finished week missed it is met or not judged yet, never below', () => {
    const { m, version } = metric({ type: 'bool' }, DAYS(3));
    // Friday to Sunday, every week: on Thursday 19 November, 18 finished days ask for 6 and there are 6 + 1 Sunday.
    const log = each(
      eachDay('2026-10-26', NOV_END).filter((d) => weekdayOf(d) >= 4),
      version,
      1,
    );
    const early = over(m.def, log, NOV, NOV_END, '2026-11-14');
    expect(early.state).toBe('met');
    // Only this month's first days, all at the end of their week: 3 are asked for, and 2 are there.
    const { m: late, version: v } = metric({ type: 'bool' }, DAYS(3), '2026-11-05');
    const first = over(late.def, each(['2026-11-13'], v, 1), NOV, NOV_END, '2026-11-14', '2026-11-05');
    expect(first).toMatchObject({ value: 1, asked: 3, state: null, running: true });
  });
});

// ------------------------------------------------------------ what must always hold

/** A whole number from 0 to `n` − 1, from a seed: the same days every time. */
function whole(seed: number): (n: number) => number {
  const random = seeded(seed);
  return (n) => Math.floor(random.next() * n);
}
type Whole = ReturnType<typeof whole>;

/** Days of one week at random, `n` of them. */
function someDays(int: Whole, monday: Day, n: number): Day[] {
  const days = eachDay(monday, addDays(monday, 6));
  for (let i = days.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [days[i], days[j]] = [days[j]!, days[i]!];
  }
  return days.slice(0, n);
}

test('whoever meets every period never sees amber or red: random days, on every day of the month', () => {
  const int = whole(20261225);
  /** Goals by day, week and month, and a log that meets each of their periods in full. */
  const goals: {
    name: string;
    v: Partial<MetricVersionRow>;
    g: Goal;
    log: (v: MetricVersionRow) => [Day, number][];
  }[] = [
    ...[1, 3, 5].map((n) => ({
      name: `${n} days a week`,
      v: { type: 'bool' as const },
      g: DAYS(n),
      log: () => weeks.flatMap((w) => someDays(int, w, n).map((d): [Day, number] => [d, 1])),
    })),
    {
      name: 'at most 2 days a week',
      v: { type: 'bool' },
      g: DAYS(2, { days_limit: 'at_most' }),
      log: () => weeks.flatMap((w) => someDays(int, w, int(3)).map((d): [Day, number] => [d, 1])),
    },
    {
      name: '20 km a week, in one or two days',
      v: { unit: 'km' },
      g: { measure: 'total', period: 'week', target: 20 },
      log: () => weeks.flatMap((w) => someDays(int, w, 2).map((d, i): [Day, number] => [d, i ? 6 : 14])),
    },
    {
      name: 'at most 14 cups a week, all in two days',
      v: { unit: 'cups' },
      g: { direction: 'at_most', measure: 'total', period: 'week', target: 14 },
      log: () => weeks.flatMap((w) => someDays(int, w, 2).map((d): [Day, number] => [d, 7])),
    },
    {
      name: 'an average of 7 each week, from 4 to 10',
      v: { type: 'scale', min: 0, max: 10 },
      g: { measure: 'average', period: 'week', target: 7 },
      log: () =>
        weeks.flatMap((w) => someDays(int, w, 7).map((d, i): [Day, number] => [d, [4, 4, 4, 7, 10, 10, 10][i]!])),
    },
    { name: 'every day', v: { type: 'bool' }, g: { target: 1 }, log: () => ALL.map((d): [Day, number] => [d, 1]) },
    {
      name: '2 L a day',
      v: { unit: 'L' },
      g: { target: 2 },
      log: () => ALL.map((d): [Day, number] => [d, 2 + int(3)]),
    },
    {
      name: '8 days a month',
      v: { type: 'bool' },
      g: DAYS(8, { period: 'month' }),
      log: () =>
        months.flatMap((first) => {
          const n = daysFrom(first, periodOf(first, 'month').end);
          return Array.from({ length: 8 }, (_, i): [Day, number] => [addDays(first, (i * 3 + int(3)) % n), 1]);
        }),
    },
  ];
  const [FIRST, LAST] = ['2026-08-31', '2026-12-31'];
  const ALL = eachDay(FIRST, addDays(LAST, 7));
  const weeks = ALL.filter((d) => weekdayOf(d) === 0);
  const months = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  for (const { name, v, g, log } of goals) {
    const began: Day = g?.period === 'month' ? '2026-09-01' : FIRST;
    const { m, version } = metric(v, g, began);
    for (let round = 0; round < 3; round++) {
      const all = log(version);
      for (const today of eachDay('2026-10-08', LAST)) {
        const logged = logOf(
          Object.fromEntries(all.filter(([d]) => d <= today).map(([d, n]) => [d, typed(version, n)])),
        );
        const month = periodOf(today, 'month').start;
        for (const from of [month, '2026-09-01']) {
          const x = over(m.def, logged, from, today, today, began);
          // A goal by month judged inside its own month shows its progress instead (stats.total.test.ts).
          expect([name, from, today, x.state === 'below' || x.state === 'far']).toEqual([name, from, today, false]);
        }
        // Nor over any two dates, by how many days they are.
        const last = addDays(began, 7 + int(daysFrom(began, today) - 6));
        const first = addDays(began, int(daysFrom(began, last) - 6));
        const { state } = over(m.def, logged, first, last, today, began, true);
        expect([name, first, last, today, state === 'below' || state === 'far']).toEqual([name, first, last, today, false]); // prettier-ignore
      }
    }
  }
}, 240_000);

describe('every goal the creator can make', () => {
  beforeEach(() => seedStore());

  test('on random days and ranges: numbers that are numbers, met when every period was, below only after a miss', () => {
    const int = whole(7);
    const start = '2026-08-03';
    let judged = 0;
    for (const { name, def } of everyGoal(start)) {
      const goal = goalOn(def, start)!;
      if (['between', 'none'].includes(goalKind(goal)) || goal.every_days !== null) continue;
      const version = versionOn(def, start)!;
      const today = addDays('2026-12-01', int(40));
      const often = int(10);
      const log = new Map<Day, DayLog>();
      for (const d of eachDay(start, today)) {
        if (int(10) > often) continue;
        if (int(12) === 0) log.set(d, { skipped: true });
        else if (version.type === 'level') log.set(d, { value: picked(version, def.levels[int(def.levels.length)]!) });
        else if (version.type === 'bool') log.set(d, { value: typed(version, int(2)) });
        else
          log.set(d, { value: typed(version, (version.min ?? 0) + int((version.max ?? 20) - (version.min ?? 0) + 1)) });
      }
      const first = addDays(start, int(daysFrom(start, today) - 6));
      const last = addDays(first, 7 + int(daysFrom(first, today) - 6));
      for (const [from, to, byDays] of [
        ['2026-10-01', '2026-10-31', false],
        [periodOf(today, 'month').start, today, false],
        [start, today, false],
        [first, last, true],
        [addDays(today, -10), today, true],
      ] as const) {
        const x = over(def, log, from, to, today, start, byDays);
        const where = [name, from, to, today, byDays].join(' · ');
        for (const n of [x.value, x.asked, x.ideal]) expect(n === null || Number.isFinite(n), where).toBe(true);
        const counted = x.periods.filter((j) => j.verdict !== 'none');
        const missed = counted.some((j) => j.verdict === 'missed' && j.end < today);
        if (x.state === 'below' || x.state === 'far') expect(missed, where).toBe(true);
        const metAll = counted.length > 0 && counted.every((j) => j.verdict === 'met');
        if (metAll) expect(['met', 'ideal'], where).toContain(x.state);
        // What is said to be asked is what decides: never short of it and met, but by that rule, nor the other way.
        if (x.state && x.value !== null && x.asked !== null && !metAll && x.measure !== 'average') {
          const reached = x.limit ? x.value <= x.asked + 1e-9 : x.value >= x.asked - 1e-9;
          expect(x.state === 'met' || x.state === 'ideal', where).toBe(reached);
        }
        if (x.state === 'ideal') expect(goal.ideal, where).not.toBeNull();
        if (x.state) judged++;
      }
    }
    expect(judged).toBeGreaterThan(1000);
  }, 240_000);
});

describe('two picked dates', () => {
  // Monday 7 to Thursday 24 December 2026: 18 days, the design's.
  const [FROM, TO] = ['2026-12-07', '2026-12-24'];
  const picks = (m: TestMetric, log: MetricLog, from: Day = FROM, to: Day = TO, today: Day = LATER) =>
    over(m.def, log, from, to, today, START, true);
  const HOURS = { unit: 'h' } as const;
  const WEEKLY = { measure: 'total', period: 'week' } as const;
  const MONTHLY = { measure: 'total', period: 'month' } as const;

  test('what each kind of goal asks of 18 days', () => {
    const asks = (v: Partial<MetricVersionRow>, goal: Goal) => {
      const { m, version } = metric(v, goal);
      const { asked, ideal, measure } = picks(m, each([FROM], version, 1));
      return [measure, asked, ideal];
    };
    expect(asks(HOURS, { ...WEEKLY, target: 5, ideal: 8 })).toEqual(['total', 12.9, 20.6]);
    expect(asks(HOURS, { ...MONTHLY, target: 20 })).toEqual(['total', 11.6, null]);
    expect(asks({ type: 'bool' }, DAYS(3, { ideal: 5 }))).toEqual(['days', 8, 13]); // 7.7 and 12.9
    expect(asks({ unit: 'cups' }, { ...WEEKLY, direction: 'at_most', target: 14 })).toEqual(['total', 36, null]);
    expect(asks({ type: 'bool' }, { target: 1, weekdays: 21 })).toEqual(['days', 8, null]); // Mon, Wed, Fri
    expect(asks({ unit: 'L' }, { target: 2 })).toEqual(['average', 2, null]);
    expect(asks(HOURS, { measure: 'average', period: 'week', target: 7 })).toEqual(['average', 7, null]);
    expect(asks(HOURS, { measure: 'average', period: 'month', target: 7 })).toEqual(['average', 7, null]);
  });

  test('every day in them adds up, and each month asks for its own share', () => {
    const { m, version } = metric(HOURS, { ...MONTHLY, target: 20 });
    // Six days of November, a fifth of it, and twelve of December.
    const x = picks(m, each(['2026-11-25', '2026-12-12', '2026-12-13'], version, 6), '2026-11-25', '2026-12-12');
    expect(x).toMatchObject({ value: 12, asked: 11.7, whole: null, weeks: null, state: 'met' });
    const week = metric(HOURS, { ...WEEKLY, target: 5, ideal: 8 });
    // As the week goes on after them, its other days don't count.
    expect(picks(week.m, each(eachDay(FROM, '2026-12-27'), week.version, 1))).toMatchObject({
      value: 18,
      state: 'met',
    });
  });

  test('a number of days goes to the nearest whole one, a half up; a new number is added up first', () => {
    const days = (goal: Goal, from: Day, to: Day, change?: [Day, Goal]) => {
      const { m } = metric({ type: 'bool' }, goal);
      if (change) m.goal(...change);
      return picks(m, new Map(), from, to).asked;
    };
    expect(days(DAYS(3), FROM, '2026-12-23')).toBe(7); // 7.29
    expect(days(DAYS(5, { period: 'month' }), '2026-11-05', '2026-11-19')).toBe(3); // 2.5
    // 3 a week for 11 days and 5 for 7: 4.7 and 5 are 9.7, and 10; each rounded alone would be the same 5 and 5.
    expect(days(DAYS(3), '2026-12-10', '2026-12-27', ['2026-12-21', DAYS(5)])).toBe(10);
    // 1 a week for 10 days and 2 for 8: 1.43 and 2.29 are 3.7, so 4, where 1 and 2 would be 3.
    expect(days(DAYS(1), '2026-12-04', '2026-12-21', ['2026-12-14', DAYS(2)])).toBe(4);
  });

  test('it is judged against the number shown', () => {
    const hours = (n: number, v: Partial<MetricVersionRow> = {}, goal: Goal = { ...WEEKLY, target: 5 }) => {
      const { m, version } = metric({ ...HOURS, decimals: 1, ...v }, goal);
      const { value, asked, state } = picks(m, each([FROM], version, n));
      return [value, asked, state];
    };
    // 12.857 is asked, and said as 12.9.
    expect([hours(12.86), hours(12.84)]).toEqual([[12.9, 12.9, 'met'], [12.8, 12.9, 'below']]); // prettier-ignore
    // To the minute for a time, with as many decimals as the metric has, and whole from a thousand on.
    const [clock] = hours(12.85, { time_format: 'hm' }) as [number];
    expect(clock * 60).toBeCloseTo(771);
    expect(hours(12.85, { time_format: 'hm' })[2]).toBe('met'); // 12 h 51 min of 12 h 51 min
    expect(hours(1, { decimals: 3 }, { ...WEEKLY, target: 0.002 })[1]).toBe(0.005);
    expect(hours(1, { decimals: 0 }, { ...WEEKLY, target: 3 })[1]).toBe(7.7);
    expect(hours(12857, {}, { ...WEEKLY, target: 5000 })).toEqual([12857, 12857, 'met']);
  });

  test('days that don’t count ask for nothing: before it began, paused, skipped, or never answered', () => {
    const goal: Goal = { ...WEEKLY, target: 7 };
    const one = metric({ ...HOURS, required: 1 }, goal);
    one.m.pause('2026-12-10', '2026-12-13');
    const log = new Map<Day, DayLog>(each(eachDay(FROM, TO), one.version, 1));
    log.delete('2026-12-15');
    log.set('2026-12-16', { skipped: true });
    // 18 days without the four paused, which still add what was logged, the skipped one and the one not answered.
    expect(picks(one.m, log)).toMatchObject({ value: 16, asked: 12, unanswered: 1 });
    const late = metric(HOURS, goal, '2026-12-20');
    const x = over(late.m.def, each(['2026-12-22'], late.version, 5), FROM, TO, LATER, '2026-12-20', true);
    expect(x).toMatchObject({ value: 5, asked: 5, state: 'met' });
  });

  test('today asks for nothing, and counts when it helps; for a limit it asks and counts', () => {
    const run = (goal: Goal, n: number) => {
      const { m, version } = metric(HOURS, { ...WEEKLY, target: 7, ...goal });
      return picks(m, each([TO], version, n), FROM, TO, TO);
    };
    expect(run({}, 17)).toMatchObject({ value: 17, asked: 17, state: 'met', running: true });
    expect(run({ direction: 'at_most' }, 18)).toMatchObject({ value: 18, asked: 18, state: 'met' });
  });

  test('inside one month still running, only their own days count, and nobody is late for it yet', () => {
    const { m, version } = metric(HOURS, { ...MONTHLY, target: 31 });
    const log = each(['2026-12-02', '2026-12-15'], version, 9);
    const x = picks(m, log, '2026-12-08', '2026-12-20', '2026-12-28');
    expect(x).toMatchObject({ value: 9, asked: 13, state: null, running: true });
    expect(picks(m, log, '2026-12-08', '2026-12-16', '2026-12-28').state).toBe('met');
  });

  test('so few days that it rounds to 0: no number, and a month touched in part is met or not judged, never missed', () => {
    const once = (done: Day[], days_limit: 'at_least' | 'at_most' = 'at_least') => {
      const { m, version } = metric({ type: 'bool' }, DAYS(1, { period: 'month', days_limit }));
      const x = picks(m, each(done, version, 1), '2026-11-24', '2026-12-04'); // 7 of 30 and 4 of 31 days: 0.36
      return [x.asked, x.state, x.periods.filter((j) => j.verdict === 'missed').length];
    };
    expect(once([])).toEqual([null, null, 0]);
    expect(once(['2026-11-05', '2026-12-20'])).toEqual([null, 'met', 0]);
    expect(once(['2026-11-05'])).toEqual([null, 'met', 0]); // November met; December isn't judged by four days
    expect(once(['2026-11-24', '2026-11-25', '2026-12-01', '2026-12-02'], 'at_most')).toEqual([null, null, 0]);
    // A goal of 0 is one, though: it asks for exactly that.
    const none = metric(HOURS, { ...WEEKLY, direction: 'at_most', target: 0 });
    expect(picks(none.m, each([FROM], none.version, 1))).toMatchObject({ asked: 0, state: 'below' });
  });

  test('up to a week is judged day by day and week by week, as any range', () => {
    expect([isJudgedByDays(FROM, '2026-12-13'), isJudgedByDays(FROM, '2026-12-14')]).toEqual([false, true]);
  });
});

test('which ranges are judged by their total: a month, its days so far, or as long; never a week', () => {
  const today = '2026-12-24';
  const is = (from: Day, to: Day, start: Day | null = '2026-01-10') => isJudgedByTotal(from, to, today, start);
  expect(is('2026-11-01', '2026-11-30')).toBe(true);
  expect(is('2026-02-01', '2026-02-28')).toBe(true);
  expect(is('2026-12-01', today)).toBe(true);
  expect(is('2026-10-05', '2026-11-20')).toBe(true);
  expect(is('2026-01-10', '2026-01-31')).toBe(true); // the first month, cut where the data starts
  expect(is('2026-12-21', today)).toBe(false); // this week
  expect(is('2026-12-14', '2026-12-20')).toBe(false);
  expect(is('2026-11-03', '2026-11-29')).toBe(false); // 27 days of a month
  expect(is('2026-11-01', '2026-11-20')).toBe(false);
  // A month's first week is read as a week: "This month" and "This week" can be the same days.
  expect(isJudgedByTotal('2026-06-01', '2026-06-07', '2026-06-07', START)).toBe(false);
  expect(isJudgedByTotal('2026-06-01', '2026-06-08', '2026-06-08', START)).toBe(true);
});
