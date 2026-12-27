// Months at a glance, with no DOM: the months of a year and which are incomplete; for every kind of metric and of goal,
// its number, its unit and its state; how high the water is without a goal; and what the label says. That the number is
// the card's and the chart's is in agree.test.ts.
import { beforeEach, describe, expect, test } from 'vitest';
import type { Day, MetricGoalRow, MetricVersionRow } from '../model/types';
import type { Skip } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, picked, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import {
  metricsIn,
  monthLabel,
  monthRow,
  MONTHS,
  monthsOf,
  secondMonth,
  yearsShown,
  type MonthCell,
  type MonthRow,
} from './months';

const TODAY = '2026-12-24'; // a Thursday
beforeEach(() => fakeToday(TODAY));

type Goal = Partial<MetricGoalRow>;
interface Given {
  start?: Day;
  until?: Day;
  goal?: Goal | null;
  metric?: ConstructorParameters<typeof TestMetric>[0];
  version?: Partial<MetricVersionRow>;
  change?: (m: TestMetric) => void;
  skipped?: Skip[];
}

/** One metric in the store, with the value `value` gives each day (null for nothing). */
function given(value: (day: Day, i: number) => number | null, o: Given = {}): TestMetric {
  const start = o.start ?? '2026-09-01';
  const m = new TestMetric({ name: 'Study', ...(o.version?.type === 'bool' ? {} : { summary: 'total' }), ...o.metric });
  const v = m.version(start, { type: 'number', unit: 'h', ...o.version });
  if (o.goal) m.goal(start, o.goal);
  o.change?.(m);
  const log = listDays(start, o.until ?? TODAY).flatMap((d, i) => {
    const n = value(d, i);
    return n === null ? [] : [loggedOn(d, [m, typed(v, n)])];
  });
  seedMetrics([m], log, o.skipped);
  return m;
}
const rowFor = (m: TestMetric, year = 2026): MonthRow => monthRow(m.def, year, monthsOf(year))!;
/** The cell of a month, 1 to 12. */
const cellOf = (m: TestMetric, month: number, year = 2026): MonthCell => rowFor(m, year).cells[month - 1]!;
const monthAt = (n: number) => monthsOf(2026)[n - 1]!;
const besides =
  (...days: Day[]) =>
  (d: Day) =>
    days.includes(d) ? null : 1;

describe('the months of a year', () => {
  test('before the first day, over, still running and to come', () => {
    fakeToday('2026-10-10');
    given(() => 1, { start: '2026-08-20' });
    const states = monthsOf(2026).map((m) => m.state);
    expect(states).toEqual([...Array(7).fill('before'), 'over', 'over', 'running', 'coming', 'coming']);
    expect(rowFor(given(() => 1, { start: '2026-08-20' })).cells.map((c) => c !== null)).toEqual(
      states.map((s) => s === 'over' || s === 'running'),
    );
  });

  test('from 5 days with nothing logged at all a month is incomplete; 4 are not enough', () => {
    const four = listDays('2026-10-03', '2026-10-06');
    given(besides(...four));
    expect(monthAt(10)).toMatchObject({ empty: 4, incomplete: false });
    given(besides(...four, '2026-10-20'));
    expect(monthAt(10)).toMatchObject({ empty: MONTHS.empty, incomplete: true });
    expect(monthAt(11)).toMatchObject({ empty: 0, incomplete: false });
  });

  test('days before the first one and days to come are not missing', () => {
    given(() => 1, { start: '2026-10-25' });
    expect(monthAt(10)).toMatchObject({ state: 'over', empty: 0, incomplete: false });
    expect(monthAt(12)).toMatchObject({ state: 'running', empty: 0, incomplete: false });
  });

  test('nor is a week skipped whole, or paused', () => {
    const week = listDays('2026-10-05', '2026-10-11');
    given(besides(...week), { skipped: week.map((day) => ({ day, metric: null })) });
    expect(monthAt(10)).toMatchObject({ empty: 0, incomplete: false });
    given(besides(...week), { change: (m) => m.pause(week[0]!, week.at(-1)!) });
    expect(monthAt(10)).toMatchObject({ empty: 0, incomplete: false });
  });

  test('it opens with the second month of the log, and has as many years as the log', () => {
    given(() => 1, { start: '2026-12-02' });
    expect(secondMonth()).toBe('2027-01-01');
    given(() => 1, { start: '2026-11-30' });
    expect(secondMonth()).toBeNull();
    expect(yearsShown()).toEqual({ first: 2026, last: 2026 });
    given(() => 1, { start: '2024-05-02' });
    expect(yearsShown()).toEqual({ first: 2024, last: 2026 });
  });
});

describe('each kind of metric and of goal: its number in November, its unit and its state', () => {
  const weekday = (d: Day) => new Date(d + 'T00:00:00Z').getUTCDay();
  const weekly: Goal = { measure: 'total', period: 'week', target: 7 };
  const bool = { version: { type: 'bool', unit: null } } as const;
  const kept = { metric: { summary: 'average' }, version: { unit: 'kg', when_blank: 'last' } } as const;
  /** Monday, Wednesday and Friday. */
  const MWF = 21;
  const scale = { metric: { summary: 'average' }, version: { type: 'scale', unit: null, min: 0, max: 10 } } as const;
  /** Each: what is logged, how it is made, and what its cell and its row say. */
  const KINDS: [string, (d: Day, i: number) => number | null, Given, string, string, string][] = [
    ['a total', () => 1.5, {}, '1.5', 'h a day', 'neutral'],
    ['a total by day', () => 1.5, { goal: { target: 2 } }, '1.5', 'h a day', 'low'],
    ['a total by week', () => 1.5, { goal: weekly }, '10.5', 'h a week', 'ok'],
    ['a limit by week', () => 1.5, { goal: { ...weekly, direction: 'at_most' } }, '10.5', 'h a week', 'low'],
    ['a total by month', () => 1.5, { goal: { ...weekly, period: 'month', target: 40 } }, '45', 'h a month', 'ok'],
    ['a total by year', () => 1.5, { goal: { ...weekly, period: 'year', target: 500 } }, '1.5', 'h a day', 'neutral'],
    [
      'an average by week',
      () => 1.5,
      { goal: { measure: 'average', period: 'week', target: 1 } },
      '1.5',
      'h a day',
      'ok',
    ],
    [
      'days a week over a number',
      (d) => (weekday(d) === 1 ? 5 : 0),
      { goal: { target: 4, days_count: 1, days_limit: 'at_least', period: 'week' } },
      '5.8', // 25 h in 30 days
      'h a week',
      'ok',
    ],
    ['a yes or no', (d) => (weekday(d) % 2 ? 1 : 0), bool, '43%', 'of its days', 'neutral'],
    [
      'a yes or no, days a week',
      (d) => (weekday(d) % 2 ? 1 : 0),
      { ...bool, goal: { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' } },
      '3',
      'days a week',
      'ok',
    ],
    [
      'a yes or no, days a month',
      (d) => (weekday(d) % 2 ? 1 : 0),
      { ...bool, goal: { target: 1, days_count: 20, days_limit: 'at_least', period: 'month' } },
      '13',
      'days a month',
      'low',
    ],
    ['a yes or no every day', () => 1, { ...bool, goal: { target: 1 } }, '100%', 'of its days', 'ok'],
    [
      'a yes or no on set weekdays',
      (d) => (weekday(d) % 2 ? 1 : 0),
      { ...bool, goal: { target: 1, weekdays: MWF } },
      '13 of 13',
      'Mon, Wed, Fri',
      'ok',
    ],
    [
      'and done on other days too, which weren’t asked for',
      (d) => (weekday(d) < 3 ? 1 : 0), // Sunday, Monday and Tuesday
      { ...bool, goal: { target: 1, weekdays: MWF } },
      '5 of 13',
      'Mon, Wed, Fri',
      'far',
    ],
    ['an amount on set weekdays', () => 1.5, { goal: { target: 2, weekdays: MWF } }, '1.5', 'h a day', 'low'],
    [
      'a yes or no every 14 days',
      (_, i) => (i % 14 ? 0 : 1),
      { ...bool, goal: { target: 1, every_days: 14 } },
      '2 times',
      'every 14 days',
      'ok',
    ],
    [
      'an amount every 14 days, by the days that reach it',
      (_, i) => (i % 14 ? 1 : 6),
      { goal: { target: 5, every_days: 14 } },
      '2 times',
      'every 14 days',
      'ok',
    ],
    [
      'none at all',
      (d) => (/-1[25]$/.test(d) ? 1 : 0),
      { ...bool, goal: { direction: 'none', target: null } },
      '2',
      'slips',
      'low',
    ],
    [
      'none at all, with one slip, which the app forgives',
      (d) => (d === '2026-11-15' ? 1 : 0),
      { ...bool, goal: { direction: 'none', target: null } },
      '1',
      'slips',
      'ok',
    ],
    ['none at all, none', () => 0, { ...bool, goal: { direction: 'none', target: null } }, '0', 'slips', 'ok'],
    ['a rating', (_, i) => 6 + (i % 2), scale, '6.5', '0 to 10', 'neutral'],
    ['a rating with a goal', () => 8, { ...scale, goal: { target: 7 } }, '8', '0 to 10', 'ok'],
    ['one that keeps its last value', () => 72.25, kept, '72.25', 'kg', 'neutral'],
  ];
  test.each(KINDS)('%s', (_, value, o, text, unit, status) => {
    const m = given(value, o);
    const cell = cellOf(m, 11);
    expect([cell.text, rowFor(m).unit, cell.status]).toEqual([text, unit, status]);
    // Water without a goal, a solid colour with one, never both.
    expect(cell.water === null).toBe(!!o.goal);
  });

  test('levels are the share of days above the first, and the label says the days at each', () => {
    const m = new TestMetric({ name: 'Anger', summary: null });
    const v = m.version('2026-10-01', { type: 'level' });
    const [none, low, high] = [m.level('None'), m.level('Low'), m.level('High')];
    seedMetrics(
      [m],
      listDays('2026-10-01', '2026-11-30').map((d, i) => loggedOn(d, [m, picked(v, [none, none, low, high][i % 4]!)])),
    );
    const cell = cellOf(m, 11);
    expect([cell.text, rowFor(m).unit]).toEqual(['50%', 'of its days, above the first level']);
    expect(cell.n).toBeCloseTo(15 / 30);
    expect(monthLabel(cell).lines).toEqual(['50% of its days', '7 low · 8 high']);
  });

  test('levels on set weekdays: the days that reached the goal’s level, of the ones asked for', () => {
    const m = new TestMetric({ name: 'Energy', summary: null });
    const v = m.version('2026-10-01', { type: 'level' });
    const [low, good, high] = [m.level('Low'), m.level('Good'), m.level('High')];
    m.goal('2026-10-01', { target: good.score, weekdays: MWF });
    const log = listDays('2026-10-01', '2026-11-30').map((d) =>
      loggedOn(d, [m, picked(v, weekday(d) === 1 ? high : weekday(d) === 5 ? good : low)]),
    );
    seedMetrics([m], log);
    const cell = cellOf(m, 11);
    expect([cell.text, cell.short, rowFor(m).unit, cell.status]).toEqual(['9 of 13', '9/13', 'Mon, Wed, Fri', 'low']);
    expect(cell.says).toContain('Below the goal · 9 of 13 days');
  });

  test('a goal changed inside the month asks for the days of each part', () => {
    const odd = (d: Day) => (weekday(d) % 2 ? 1 : 0);
    const m = given(odd, {
      ...bool,
      goal: { target: 1, weekdays: MWF },
      change: (it) => it.goal('2026-11-16', { target: 1, weekdays: 10 }), // Tuesday and Thursday
    });
    expect([cellOf(m, 11).text, cellOf(m, 10).text, rowFor(m).unit]).toEqual(['6 of 10', '13 of 13', 'Tue, Thu']);
  });

  test('a month under another goal says its own: days of the ones asked, times, or a share', () => {
    const odd = (d: Day) => (weekday(d) % 2 ? 1 : 0);
    const both = (before: Goal | null, after: Goal) => {
      const m = given(odd, { ...bool, goal: before, change: (it) => it.goal('2026-12-01', after) });
      return [cellOf(m, 11).text, cellOf(m, 12).text, rowFor(m).unit];
    };
    const three: Goal = { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' };
    const [set, often] = [{ target: 1, weekdays: MWF }, { target: 1, every_days: 3 }] as const; // prettier-ignore
    expect(both({ target: 1 }, set)).toEqual(['13 of 30', '10 of 10', 'Mon, Wed, Fri']);
    // The week that the new goal cuts isn't judged, so its Monday isn't there.
    expect(both(three, set)).toEqual(['12 of 12', '10 of 10', 'Mon, Wed, Fri']);
    expect(both(null, set)).toEqual(['43%', '10 of 10', 'Mon, Wed, Fri']);
    expect(both(often, set)).toEqual(['13 times', '10 of 10', 'Mon, Wed, Fri']);
    expect(both(set, { target: 1 })).toEqual(['13 of 13', '42%', 'of its days']);
    expect(both(set, often)).toEqual(['13 of 13', '10 times', 'every 3 days']);
  });

  test('the first days of a month, before any that is asked for, have no number yet', () => {
    fakeToday('2026-12-01'); // a Tuesday
    const goal = { ...bool, until: '2026-12-01', goal: { target: 1, weekdays: MWF } };
    expect(cellOf(given(() => 1, goal), 12)).toMatchObject({ n: null, text: '', short: null, status: 'empty' }); // prettier-ignore
    fakeToday('2026-12-03');
    expect(
      cellOf(
        given(() => 1, { ...goal, until: '2026-12-03' }),
        12,
      ).text,
    ).toBe('1 of 1');
  });

  test('a day paused isn’t a time, and a month without one is 0 of them', () => {
    const goal = { ...bool, goal: { target: 1, every_days: 14 } };
    const m = given((d) => (d === '2026-10-05' || d === '2026-10-20' ? 1 : 0), {
      ...goal,
      change: (it) => it.pause('2026-10-19', '2026-10-21'),
    });
    expect([10, 11].map((n) => cellOf(m, n).text)).toEqual(['1 time', '0 times']);
    // An amount says its times beside its total, which is another number.
    const hours = given((_, i) => (i % 14 ? 1 : 6), { goal: { target: 5, every_days: 14 } });
    expect(monthLabel(cellOf(hours, 11)).lines).toEqual(['2 times']);
  });

  test('with no day logged a month has no number, no colour and no water', () => {
    const m = given((d) => (d < '2026-10-01' || d >= '2026-11-01' ? 2 : null), { goal: { target: 1 } });
    expect(cellOf(m, 10)).toMatchObject({ n: null, text: '', status: 'empty', water: null });
    expect(
      cellOf(
        given((d) => (d < '2026-10-01' ? 2 : null)),
        10,
      ),
    ).toMatchObject({ n: null, water: null });
  });

  test('the row has one unit for its year; a month measured in another says its own', () => {
    const m = new TestMetric({ name: 'Run', summary: 'total' });
    const miles = m.version('2026-09-01', { type: 'number', unit: 'mi' });
    const km = m.version('2026-11-01', { type: 'number', unit: 'km' });
    seedMetrics(
      [m],
      listDays('2026-09-01', TODAY).map((d) => loggedOn(d, [m, typed(d < '2026-11-01' ? miles : km, 3)])),
    );
    const row = rowFor(m);
    expect([row.unit, row.cells[8]!.text, row.cells[10]!.text]).toEqual(['km a day', '3 mi', '3']);
  });

  test('a number with no room for its digits is shortened, and its label has them all', () => {
    const cell = cellOf(
      given(() => 1_234_567, { version: { unit: null } }),
      11,
    );
    expect(cell.text).toBe('1.23m');
    expect(cell.says).toContain('1,234,567 per day on average');
  });

  test('with a goal and without, each in the user’s order', () => {
    const [a, b, c] = ['A', 'B', 'C'].map((name, position) => new TestMetric({ name, position }));
    for (const m of [a!, b!, c!]) m.version('2026-10-01', { type: 'number' });
    b!.goal('2026-11-01', { target: 1 });
    const later = new TestMetric({ name: 'D', position: 3 });
    later.version('2026-10-01', { type: 'number' });
    seedMetrics([a!, b!, c!, later]);
    const names = (list: { metric: { name: string } }[]) => list.map((d) => d.metric.name);
    const { goals, others } = metricsIn(2026);
    expect([names(goals), names(others)]).toEqual([['B'], ['A', 'C', 'D']]);
    expect(metricsIn(2025)).toEqual({ goals: [], others: [] });
  });
});

describe('the water', () => {
  const heights = (m: TestMetric, month: number) => cellOf(m, month).water!;
  const flat = (at: number) => (w: number[]) => w.every((h) => Math.abs(h - at) < 1e-9);
  const rating = (min: number, max: number): Given => ({
    metric: { summary: 'average' },
    version: { type: 'scale', unit: null, min, max },
  });

  test.each([
    [0, 10, 5, 0.5],
    [0, 10, 0, 0],
    [0, 10, 10, 1],
    [1, 5, 3, 0.5],
    [-5, 5, 0, 0.5],
    [-5, 5, -5, 0],
    [-5, 5, 5, 1],
  ])('a rating from %i to %i is at %i as high as %d', (min, max, v, at) => {
    expect(
      heights(
        given(() => v, rating(min, max)),
        11,
      ),
    ).toSatisfy(flat(at));
  });

  test('its surface is its days three by three, in their order', () => {
    const w = heights(
      given((_, i) => (i % 30 < 15 ? 2 : 8), { ...rating(0, 10), start: '2026-11-01' }),
      11,
    );
    expect(w).toHaveLength(10); // 30 days
    expect(w).toEqual([...Array(5).fill(0.2), ...Array(5).fill(0.8)]);
  });

  test('with fewer than 3 days logged it is flat, at their average', () => {
    const only =
      (...days: Day[]) =>
      (d: Day) =>
        days.includes(d) ? (d.endsWith('1') ? 2 : 6) : null;
    expect(heights(given(only('2026-11-11', '2026-11-20'), rating(0, 10)), 11)).toEqual([0.4]);
    expect(heights(given(only('2026-11-11', '2026-11-20', '2026-11-25'), rating(0, 10)), 11)).toHaveLength(3);
  });

  test('an amount goes from 0 to its upper limit, or to the highest point of the year', () => {
    const steady = (d: Day) => (d < '2026-11-01' ? 2 : 1);
    expect(heights(given(steady, { version: { min: 0, max: 4 } }), 11)).toSatisfy(flat(0.25));
    const free = given(steady, {});
    expect(heights(free, 10)).toSatisfy(flat(1));
    expect(heights(free, 11)).toSatisfy(flat(0.5));
    // Never anything done: empty, not full.
    expect(
      heights(
        given(() => 0),
        11,
      ),
    ).toSatisfy(flat(0));
    // Below zero too: from its lowest.
    const balance = given((d) => (d < '2026-11-01' ? -10 : 10));
    expect([heights(balance, 10)[0], heights(balance, 11)[0]]).toEqual([0, 1]);
  });

  test('one that keeps its last value goes from its lowest of the year, at a quarter, to its highest', () => {
    const kept: Given = { metric: { summary: 'average' }, version: { unit: 'kg', when_blank: 'last' } };
    const m = given((d) => (d < '2026-10-01' ? 70 : d < '2026-11-01' ? 75 : 80), kept);
    expect([9, 10, 11].map((n) => heights(m, n)[0])).toEqual([MONTHS.kept, (1 + MONTHS.kept) / 2, 1]);
    // Always the same: in the middle, neither high nor low.
    expect(
      heights(
        given(() => 70, kept),
        11,
      ),
    ).toSatisfy(flat((1 + MONTHS.kept) / 2));
  });

  test('a yes or no is the share of its last seven days, from the ones before the month too', () => {
    const bool: Given = { version: { type: 'bool', unit: null } };
    expect(
      heights(
        given(() => 1, bool),
        11,
      ),
    ).toSatisfy(flat(1));
    expect(
      heights(
        given(() => 0, bool),
        11,
      ),
    ).toSatisfy(flat(0));
    // Done every day of October and none of November: it goes down over the first week.
    const w = heights(
      given((d) => (d < '2026-11-01' ? 1 : 0), bool),
      11,
    );
    expect(w[0]).toBeCloseTo((6 + 5 + 4) / 21);
    expect(w[1]).toBeCloseTo((3 + 2 + 1) / 21);
    expect(w.slice(2)).toSatisfy(flat(0));
    // January looks back over December too.
    fakeToday('2027-02-10');
    const year = given((d) => (d < '2027-01-01' ? 1 : d < '2027-02-01' ? 0 : null), {
      ...bool,
      start: '2026-12-01',
      until: '2027-02-10',
    });
    expect(cellOf(year, 1, 2027).water![0]).toBeCloseTo((6 + 5 + 4) / 21);
  });

  test('always from empty to full, with whatever is logged', () => {
    const odd: [(d: Day, i: number) => number | null, Given][] = [
      [(_, k) => (k * 7919) % 13, { version: { min: 0, max: 5 } }],
      [(_, k) => ((k * 31) % 41) - 20, {}],
      [(_, k) => (k % 9 ? null : 1e6 * k), {}],
    ];
    for (const [value, o] of odd) {
      const all = rowFor(given(value, o)).cells.flatMap((c) => c?.water ?? []);
      expect(all.length).toBeGreaterThan(10);
      expect(all.every((h) => h >= 0 && h <= 1)).toBe(true);
    }
  });
});

describe('what the label says', () => {
  test('a goal by week: what its whole weeks reached and asked, which its average alone doesn’t explain', () => {
    // 5 h in each week but the last days of November, whose week belongs to December.
    const m = given((d) => (new Date(d + 'T00:00:00Z').getUTCDay() === 6 ? 5 : 0), {
      goal: { measure: 'total', period: 'week', target: 5 },
    });
    const label = monthLabel(cellOf(m, 11));
    expect(label).toMatchObject({
      title: 'Study · November 2026',
      value: { text: '20 h' },
      lines: ['4.7 h per week on average'],
      goal: { how: '20 of 20 h in 4 whole weeks', mark: { status: 'ok' } },
    });
    expect(cellOf(m, 11).text).toBe('4.7');
    expect(cellOf(m, 11).says).toBe(
      'Study, November 2026: 20 h · 4.7 h per week on average · Goal met · 20 of 20 h in 4 whole weeks',
    );
  });

  test('a limit by week says its weeks are rounded up', () => {
    const m = given(() => 1, { goal: { measure: 'total', period: 'week', target: 10, direction: 'at_most' } });
    expect(monthLabel(cellOf(m, 11)).goal!.how).toBe('30 h, at most 50 h in 5 weeks, rounded up');
  });

  test('an average says its days, an incomplete month its empty ones, and one still running "so far"', () => {
    const m = given((d) => (d > '2026-11-20' && d < '2026-12-01' ? null : 7), {
      metric: { summary: 'average' },
      goal: { target: 7 },
    });
    expect(monthLabel(cellOf(m, 11)).lines).toEqual([
      'A day on average, over 20 days',
      '10 days with nothing logged at all',
    ]);
    expect(monthLabel(cellOf(m, 12)).goal!.how).toContain('so far');
  });

  test('"none at all" says its slips once', () => {
    const m = given((d) => (/-1[25]$/.test(d) ? 1 : 0), {
      version: { type: 'bool', unit: null },
      goal: { direction: 'none', target: null },
    });
    expect(cellOf(m, 11).says).toBe('Study, November 2026: Goal not met · 2 slips');
  });

  test('a month with nothing logged says so', () => {
    const m = given((d) => (d < '2026-10-01' ? 1 : null));
    expect(monthLabel(cellOf(m, 11)).value!.text).toBe('Nothing logged');
  });

  test('the first months of a metric measured another way count as they were then', () => {
    const m = new TestMetric({ name: 'Read', summary: 'total' });
    const yes = m.version('2026-09-01', { type: 'bool' });
    const pages = m.version('2026-11-01', { type: 'number', unit: 'pages' });
    seedMetrics(
      [m],
      listDays('2026-09-01', TODAY).map((d, i) =>
        loggedOn(d, [m, d < '2026-11-01' ? typed(yes, i % 2) : typed(pages, 10)]),
      ),
    );
    const row = rowFor(m);
    expect([row.cells[8]!.text, row.cells[10]!.text]).toEqual(['50%', '10']);
    expect(row.cells[8]!.water!.every((h) => h > 0 && h < 1)).toBe(true);
  });
});
