// The dots of a card: the same dots in every range, each in its place, and what is said when a dot is a week or a month.
import { beforeEach, describe, expect, test } from 'vitest';
import { setSkipped } from '../data';
import type { Day } from '../model/types';
import { shownOf, statOf } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, picked, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { dotsFor, layoutFor, loggingDots, type DotDrawing } from './dots';
import { shownRange, type RangeChoice } from './range';
import { TONE, toneColor, toneOf } from './tones';

const TODAY = '2026-12-10'; // a Thursday
const START = '2024-06-01';

const rangeOf = (range: RangeChoice, at: Day | '' = '', from: Day | '' = '', to: Day | '' = '', start = START) =>
  shownRange({ range, at, from, to }, TODAY, start)!;
const custom = (from: Day, to: Day) => rangeOf('custom', '', from, to);
const said = (d: DotDrawing | null) => d!.dots.map((x) => x.dot);
const placed = (d: DotDrawing | null, day: Day) => d!.dots.find((x) => day >= x.from && day <= x.to)!;

beforeEach(() => fakeToday(TODAY));

/** A yes or no from `start`, answered every day by `yes`. */
function habit(
  start: Day,
  yes: (day: Day, i: number) => 0 | 1 | null,
  goal: Parameters<TestMetric['goal']>[1] = {},
  paused?: [Day, Day],
) {
  const m = new TestMetric({ name: 'Read' });
  const v = m.version(start, { type: 'bool', when_blank: 'blank' });
  if (Object.keys(goal).length) m.goal(start, goal);
  if (paused) m.pause(...paused);
  const days = listDays(start, TODAY).flatMap((day, i) => {
    const x = yes(day, i);
    return x === null ? [] : [loggedOn(day, [m, typed(v, x)])];
  });
  seedMetrics([m], days);
  return shownOf(m.def, TODAY)!;
}

test('each range has its layout, and two dates or a young log follow their length', () => {
  const named = (['week', 'month', '3m', '6m', 'year', '12m', 'all'] as const).map((r) => layoutFor(rangeOf(r)));
  expect(named).toEqual(['week', 'calendar', 'weeks', 'weeks', 'months', 'years', 'years']);
  const picks: [Day, Day][] = [
    ['2026-11-02', '2026-11-08'], // a week
    ['2026-11-04', '2026-11-10'], // seven days of two weeks
    ['2026-10-01', '2026-11-14'], // 45 days
    ['2026-10-01', '2026-11-15'],
    ['2026-01-01', '2026-07-19'], // 200 days
    ['2026-01-01', '2026-07-20'],
    ['2025-12-31', '2026-07-20'], // two years
  ];
  const layouts = ['week', 'calendar', 'calendar', 'weeks', 'weeks', 'months', 'years'];
  expect(picks.map(([a, b]) => layoutFor(custom(a, b)))).toEqual(layouts);
  // All time, from the first day of a log on: 45 days, and the 46th.
  const starts: Day[] = [TODAY, '2026-12-01', '2026-10-27', '2026-10-26', '2025-01-01'];
  const all = starts.map((s) => layoutFor(rangeOf('all', '', '', '', s)));
  expect(all).toEqual(['week', 'calendar', 'calendar', 'years', 'years']);
});

describe('a dot a day', () => {
  test('this week: the days done, a no, today still to answer and the days to come, from the first day on', () => {
    const s = habit('2026-12-07', (_, i) => ([1, 0, null, null] as const)[i]!);
    const week = dotsFor(s, rangeOf('week'));
    expect(week).toMatchObject({ layout: 'week', columns: 7, rows: 1, down: [] });
    expect(week!.dots.map((d) => [d.column, d.dot])).toEqual([
      [0, 'full'],
      [1, 'tiny'],
      [3, 'today'], // Wednesday has no value: nothing at all
      [4, 'coming'],
      [5, 'coming'],
      [6, 'coming'],
    ]);
    expect(week!.across.map((w) => w.text)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    // Its first day, with nothing logged yet.
    expect(
      said(
        dotsFor(
          habit(TODAY, () => null),
          rangeOf('week'),
        ),
      ),
    ).toEqual(['today', 'coming', 'coming', 'coming']);
    expect(
      dotsFor(
        habit(TODAY, () => null),
        rangeOf('month'),
      ),
    ).toBeNull();
    // A week that is over has no day to come, and today answered is a day like the others.
    expect(
      said(
        dotsFor(
          habit('2026-11-02', () => 1),
          rangeOf('week', '2026-11-02'),
        ),
      ),
    ).toEqual(Array(7).fill('full'));
    expect(
      said(
        dotsFor(
          habit('2026-12-07', () => 0),
          rangeOf('week'),
        ),
      ),
    ).toEqual([...Array<string>(4).fill('tiny'), ...Array<string>(3).fill('coming')]);
  });

  test('a month is a calendar: weekdays across, weeks down', () => {
    const s = habit('2026-11-10', () => 1);
    const month = dotsFor(s, rangeOf('month'))!;
    expect(month).toMatchObject({ layout: 'calendar', columns: 7, rows: 5 });
    expect(placed(month, '2026-12-01')).toMatchObject({ column: 1, row: 0 });
    expect(placed(month, '2026-12-07')).toMatchObject({ column: 0, row: 1 });
    // A metric that began inside the month: nothing before it, and its days keep their place.
    const nov = dotsFor(s, rangeOf('month', '2026-11-01'))!;
    expect(nov.dots[0]).toMatchObject({ from: '2026-11-10', column: 1, row: 2 });
  });

  test('3 and 6 months: weeks across, days down, with the months at their weeks', () => {
    const s = habit('2026-01-01', () => 1);
    const three = dotsFor(s, rangeOf('3m'))!;
    expect(three).toMatchObject({ layout: 'weeks', columns: 14, rows: 7 });
    expect(three.down.map((w) => w.text)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(three.across.map((w) => [w.at, w.text])).toEqual([
      [0, 'Oct'],
      [4, 'Nov'],
      [9, 'Dec'],
    ]);
    expect(placed(three, '2026-10-01')).toMatchObject({ column: 0, row: 3 });
    expect(placed(three, TODAY)).toMatchObject({ column: 10, row: 3 });
    expect(dotsFor(s, rangeOf('6m'))!.across).toHaveLength(6);
    // Two dates that start on the last days of a month: its name gives way to the next one's, in the very next week.
    expect(dotsFor(s, custom('2026-07-30', '2026-12-05'))!.across.map((w) => w.text)).not.toContain('Jul');
  });

  test('a skip, a pause and a day with no value have no dot; one the goal doesn’t ask for is tiny', () => {
    const goal = { target: 1, weekdays: 0b0010101 };
    const s = habit('2026-11-30', (_, i) => (i < 2 ? 1 : null), goal, ['2026-12-02', '2026-12-03']);
    setSkipped([{ day: '2026-12-04', metric: s.def.metric.id }]);
    const c = dotsFor(s, custom('2026-11-30', '2026-12-07'))!;
    expect(c.dots.map((d) => [d.from.slice(8), d.dot])).toEqual([
      ['30', 'full'],
      ['01', 'full'],
      ['05', 'notAsked'],
      ['06', 'notAsked'],
    ]);
  });

  test('levels are fuller with each one, and a slip of “none at all” is told apart', () => {
    const m = new TestMetric({ name: 'Smoking' });
    const v = m.version('2026-12-01', { type: 'level', when_blank: 'default' });
    const levels = ['None', 'Some', 'A lot'].map((name) => m.level(name));
    const days = levels.map((l, i) => loggedOn(addDays('2026-12-07', i), [m, picked(v, l)]));
    seedMetrics([m], days);
    const week = dotsFor(shownOf(m.def, TODAY)!, rangeOf('week'))!;
    expect(week.dots.slice(0, 3).map((d) => [d.dot, +d.size.toFixed(2)])).toEqual([
      ['level', 0],
      ['level', 0.41],
      ['level', 1],
    ]);
    m.goal('2026-12-01', { direction: 'none', target: null });
    seedMetrics([m], days);
    const slips = dotsFor(shownOf(m.def, TODAY)!, rangeOf('week'))!;
    expect(slips.dots.slice(0, 3).map((d) => [d.dot, +d.size.toFixed(2)])).toEqual([
      ['clean', 0],
      ['slip', 0.41],
      ['slip', 1],
    ]);
  });
});

describe('a dot a week or a month', () => {
  test('a year: weeks down each month, by the month of their Thursday, and the cut ones where their days are', () => {
    const s = habit('2024-06-01', () => 1);
    const year = dotsFor(s, rangeOf('year', '2025-01-01'))!;
    expect(year).toMatchObject({ layout: 'months', columns: 12 });
    // No two weeks share a place, and every day of the year is in one dot.
    expect(new Set(year.dots.map((d) => d.column + ' ' + d.row)).size).toBe(year.dots.length);
    expect(year.dots.reduce((a, d) => a + d.counted, 0)).toBe(365);
    expect(Math.max(...year.dots.map((d) => d.row))).toBeLessThan(year.rows);
    // The week of 28 April has its Thursday on 1 May: May's first.
    expect(placed(year, '2025-04-28')).toMatchObject({ column: 4, row: 0 });
    // The last days of December belong to January's week, but January isn't here.
    expect(placed(year, '2025-12-31')).toMatchObject({ column: 11, counted: 3 });
    expect(year.across.map((w) => w.text).join('')).toBe('JFMAMJJASOND');
  });

  test('every year from 2015 to 2040 has room for each of its weeks, in its month', () => {
    for (let y = 2015; y <= 2040; y++) {
      fakeToday(`${y}-12-31`);
      const m = new TestMetric();
      const v = m.version(`${y}-01-01`, { type: 'bool' });
      seedMetrics([m], [loggedOn(`${y}-01-01`, [m, typed(v, 1)])]);
      const s = shownOf(m.def, `${y}-12-31`)!;
      const year = dotsFor(s, shownRange({ range: 'year', at: '', from: '', to: '' }, `${y}-12-31`, `${y}-01-01`)!)!;
      const places = year.dots.map((d) => d.column * 10 + d.row);
      expect(new Set(places).size).toBe(places.length);
      expect(places).toEqual([...places].sort((a, b) => a - b)); // in order, down each month
      expect(year.rows).toBeLessThanOrEqual(6);
    }
  });

  test('12 months and all time: a dot a month, a row a year, larger and stronger with more of its days', () => {
    const s = habit('2025-11-15', (day) =>
      day < '2026-10-01' ? 1 : day < '2026-11-01' ? (Number(day.slice(8)) <= 10 ? 1 : 0) : 0,
    );
    const all = dotsFor(s, rangeOf('12m'))!;
    expect(all).toMatchObject({ layout: 'years', columns: 12, rows: 1 });
    const two = dotsFor(s, rangeOf('all', '', '', '', '2025-11-15'))!;
    expect(two).toMatchObject({ layout: 'years', rows: 2 });
    expect(two.down.map((w) => w.text)).toEqual(['2025', '2026']);
    expect(placed(two, '2026-01-05')).toMatchObject({ column: 0, row: 1, done: 31, counted: 31, size: 1, tone: 1 });
    // Half a month there: half as large, and not told as less than its days.
    expect(placed(two, '2025-11-20')).toMatchObject({ column: 10, row: 0, done: 16, counted: 16 });
    const oct = placed(two, '2026-10-05');
    expect(oct).toMatchObject({ dot: 'full', done: 10, counted: 31 });
    expect(oct.tone).toBeCloseTo(10 / 31);
    expect(placed(two, '2026-11-05')).toMatchObject({ dot: 'tiny', done: 0, size: 0 });
  });

  test('the days its dots count are the days of the card’s figure, in every range', () => {
    const s = habit('2024-06-03', (_, i) => (i % 5 === 2 ? null : i % 3 ? 1 : 0));
    for (const r of ['week', 'month', '3m', '6m', 'year', '12m', 'all'] as const) {
      const range = rangeOf(r);
      const d = dotsFor(s, range)!;
      expect(d.dots.reduce((a, x) => a + x.done, 0)).toBe(statOf(s, range.from, range.to).value);
    }
  });

  test('a goal of days a week has its step on a year’s dots, a limit too; by the month it has none', () => {
    // The first week of November has 2 days, the second 4, the third 5; the goal is 4.
    const yes = (day: Day) => {
      const n = { '2026-11-02': 2, '2026-11-09': 4, '2026-11-16': 5 } as Record<Day, number>;
      return Object.entries(n).some(([from, k]) => day >= from && day < addDays(from, k)) ? 1 : 0;
    };
    const goal = { target: 1, days_count: 4, days_limit: 'at_least', period: 'week' } as const;
    const tones = (g: Parameters<TestMetric['goal']>[1], r: RangeChoice = 'year') => {
      const d = dotsFor(habit('2026-01-01', yes, g), rangeOf(r));
      return ['2026-11-03', '2026-11-10', '2026-11-17'].map((day) => placed(d, day).tone!);
    };
    const [few, met, more] = tones(goal);
    expect(few).toBeCloseTo((TONE.pale * 2) / 4);
    expect(met).toBeCloseTo(TONE.strong);
    expect(more).toBeGreaterThan(met!);
    const [under, at, over] = tones({ ...goal, days_limit: 'at_most' });
    expect([under! <= TONE.pale, at! <= TONE.pale, over! >= TONE.strong]).toEqual([true, true, true]);
    expect(tones(goal, '12m')[0]).toBeCloseTo(11 / 30); // November: its share of days, a week's goal isn't a month's
  });

  test('under “none at all” a clean week is empty, and one with a slip fills by its days', () => {
    const s = habit('2026-01-01', (day) => (day === '2026-11-04' ? 1 : 0), { direction: 'none', target: null });
    const year = dotsFor(s, rangeOf('year'))!;
    expect(placed(year, '2026-10-28')).toMatchObject({ dot: 'clean', done: 7, size: 0 });
    expect(placed(year, '2026-11-04')).toMatchObject({ dot: 'slip', done: 6, size: 1 / 7 });
  });
});

test('the days fully logged: today isn’t one that was missed, and a longer range counts them', () => {
  const days = [true, false, undefined, false];
  expect(said(loggingDots(days, rangeOf('week')))).toEqual(['full', 'tiny', 'today', 'coming', 'coming', 'coming']);
  const year = rangeOf('year', '2025-01-01');
  const full = loggingDots(
    listDays(year.from, year.to).map((_, i) => i % 2 === 0),
    year,
  );
  expect(full.dots.reduce((a, d) => a + d.done, 0)).toBe(183);
});

test('a tone goes from pale to strong, with a clear step at the goal', () => {
  expect([0, 3, 7, 9].map((v) => toneOf(v, 7, null))).toEqual([0, 3 / 7, 1, 1]);
  expect(toneOf(3, 7, { line: 4, past: false })).toBeCloseTo(0.15);
  expect(toneOf(4, 7, { line: 4, past: true })).toBe(TONE.strong);
  expect(toneOf(7, 7, { line: 4, past: true })).toBe(1);
  expect(toneOf(7, 7, { line: 7, past: true })).toBe(TONE.strong); // nothing above the goal to grow into
  expect(toneColor(0)).toBe('color-mix(in srgb, var(--tone-middle) 0%, var(--tone-low))');
  expect(toneColor(TONE.middle)).toBe('color-mix(in srgb, var(--tone-high) 0%, var(--tone-middle))');
  expect(toneColor(1)).toBe('color-mix(in srgb, var(--tone-high) 100%, var(--tone-middle))');
});
