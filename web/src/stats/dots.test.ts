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
  const named = (['week', 'month', '3m', '6m', 'year', 'all'] as const).map((r) => layoutFor(rangeOf(r)));
  expect(named).toEqual(['week', 'calendar', 'weeks', 'weeks', 'year', 'years']);
  const picks: [Day, Day][] = [
    ['2026-11-02', '2026-11-08'], // a week
    ['2026-11-04', '2026-11-10'], // seven days of two weeks
    ['2026-10-01', '2026-11-14'], // 45 days
    ['2026-10-01', '2026-11-15'],
    ['2026-01-01', '2026-07-19'], // 200 days
    ['2026-01-01', '2026-07-20'],
    ['2025-12-31', '2026-07-20'], // two years
  ];
  const layouts = ['week', 'calendar', 'calendar', 'weeks', 'weeks', 'year', 'years'];
  expect(picks.map(([a, b]) => layoutFor(custom(a, b)))).toEqual(layouts);
  // All time, from the first day of a log on: 45 days, the 46th, which is a year's drawing, and another year.
  const starts: Day[] = [TODAY, '2026-12-01', '2026-10-27', '2026-10-26', '2026-01-01', '2025-12-31'];
  const all = starts.map((s) => layoutFor(rangeOf('all', '', '', '', s)));
  expect(all).toEqual(['week', 'calendar', 'calendar', 'year', 'year', 'years']);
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

describe('a year in circles, and a dot a month', () => {
  const year = (r: RangeChoice = 'year', at: Day | '' = '', start = START) => rangeOf(r, at, '', '', start);
  const months = (d: DotDrawing | null) => d!.dots.map((x) => [x.dot, x.done, x.counted]);

  test('one circle a month, filled by its share of the days that count; a month to come and an empty one are no zero', () => {
    // From 16 March on, answered but on Sundays: every day of April, eight of May, none of June, nothing in July.
    const s = habit('2026-03-16', (day) => {
      if (day.startsWith('2026-07') || new Date(day).getUTCDay() === 0) return null;
      return day < '2026-05-01' || (day >= '2026-05-22' && day < '2026-06-01') || day >= '2026-08-01' ? 1 : 0;
    });
    const drawing = dotsFor(s, year())!;
    expect(drawing).toMatchObject({ layout: 'year', columns: 12, rows: 1, down: [] });
    expect(drawing.across.map((w) => w.text).join('')).toBe('JFMAMJJASOND');
    expect(drawing.dots.map((d) => d.column)).toEqual([...Array(12).keys()]);
    expect(months(drawing).slice(0, 8)).toEqual([
      ['blank', 0, 0], // before it began
      ['blank', 0, 0],
      ['level', 14, 14],
      ['level', 26, 26],
      ['level', 8, 26],
      ['level', 0, 26], // a real zero
      ['blank', 0, 0], // nothing logged
      ['level', 26, 26],
    ]);
    expect(drawing.dots[4]!.size).toBeCloseTo(8 / 26);
    // December is running: only the days up to today.
    expect(drawing.dots[11]).toMatchObject({ from: '2026-12-01', to: TODAY, done: 9, counted: 9 });

    fakeToday('2026-10-05');
    const early = dotsFor(s, shownRange({ range: 'year', at: '', from: '', to: '' }, '2026-10-05', START)!)!;
    expect(early.dots.slice(9).map((d) => d.dot)).toEqual(['level', 'coming', 'coming']);
    expect(early.dots[11]).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
  });

  test('“none at all”: empty with no slip, and filled by the days that had one', () => {
    const s = habit('2026-10-01', (day) => (day === '2026-11-04' ? 1 : 0), { direction: 'none', target: null });
    const [oct, nov] = dotsFor(s, year())!.dots.slice(9);
    expect(oct).toMatchObject({ dot: 'clean', done: 31, counted: 31, size: 0 });
    expect(nov).toMatchObject({ dot: 'slip', done: 29, counted: 30, size: 1 / 30 });
  });

  test('“none at all” set halfway: each month speaks as its goal did then, never a day without as a slip', () => {
    const m = new TestMetric({ name: 'Smoked' });
    const v = m.version('2026-01-01', { type: 'bool' });
    m.goal('2026-06-01', { direction: 'none', target: null });
    seedMetrics(
      [m],
      listDays('2026-01-01', TODAY).map((d) => loggedOn(d, [m, typed(v, d.endsWith('-05') ? 1 : 0)])),
    );
    const { dots } = dotsFor(shownOf(m.def, TODAY)!, year('year', '', '2026-01-01'))!;
    expect(dots[2]).toMatchObject({ dot: 'level', done: 1, counted: 31, size: 1 / 31 });
    expect(dots[6]).toMatchObject({ dot: 'slip', done: 30, counted: 31, size: 1 / 31 });
  });

  test('all of a log in one year has the twelve, and two long dates in one year the months they touch', () => {
    const s = habit('2026-02-10', () => 1);
    expect(dotsFor(s, year('all', '', '2026-02-10'))).toEqual(dotsFor(s, year('year', '', '2026-02-10')));
    const picked = dotsFor(s, custom('2026-03-20', '2026-10-31'))!;
    expect(picked.across.map((w) => w.text).join('')).toBe('MAMJJASO');
    expect(picked.dots[0]).toMatchObject({ from: '2026-03-20', to: '2026-03-31', counted: 12 });
  });

  test('all time over several years: a dot a month, a row a year, larger and stronger with more of its days', () => {
    const s = habit('2025-11-15', (day) =>
      day < '2026-10-01' ? 1 : day < '2026-11-01' ? (Number(day.slice(8)) <= 10 ? 1 : 0) : 0,
    );
    const two = dotsFor(s, rangeOf('all', '', '', '', '2025-11-15'))!;
    expect(two).toMatchObject({ layout: 'years', columns: 12, rows: 2 });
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
    for (const r of ['week', 'month', '3m', '6m', 'year', 'all'] as const) {
      const range = rangeOf(r);
      const d = dotsFor(s, range)!;
      expect(d.dots.reduce((a, x) => a + x.done, 0)).toBe(statOf(s, range.from, range.to).value);
    }
  });

  test('a goal of days a month has its step on all time’s dots, a limit too; one of days a week has none', () => {
    // 4 days in September, 10 in October, 15 in November; the goal is 10.
    const n: Record<string, number> = { '09': 4, '10': 10, '11': 15 };
    const yes = (day: Day) => (Number(day.slice(8)) <= (n[day.slice(5, 7)] ?? 0) ? 1 : 0);
    const goal = { target: 1, days_count: 10, days_limit: 'at_least', period: 'month' } as const;
    const tones = (g: Parameters<TestMetric['goal']>[1]) => {
      const d = dotsFor(habit('2026-01-01', yes, g), rangeOf('all'));
      return ['2026-09-03', '2026-10-10', '2026-11-17'].map((day) => placed(d, day).tone!);
    };
    const [few, met, more] = tones(goal);
    expect(few).toBeCloseTo((TONE.pale * 4) / 10);
    expect(met).toBeCloseTo(TONE.strong);
    expect(more).toBeGreaterThan(met!);
    const [under, at, over] = tones({ ...goal, days_limit: 'at_most' });
    expect([under! <= TONE.pale, at! <= TONE.pale, over! >= TONE.strong]).toEqual([true, true, true]);
    expect(tones({ ...goal, days_count: 4, period: 'week' })[2]).toBeCloseTo(15 / 30); // its share of days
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
