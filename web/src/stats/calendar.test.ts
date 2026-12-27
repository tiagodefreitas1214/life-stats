// The calendar of things done on days: what each dot says, what is joined, a week's and a month's total and result.
import { beforeEach, describe, expect, test } from 'vitest';
import { judgedOf, readingsIn, setSkipped } from '../data';
import { lastDaysOf } from '../metrics/lastDays';
import { levelFill } from '../metrics/levels';
import type { Day } from '../model/types';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, picked, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { amountsOf } from './amounts';
import { calendarOf, totalsUnder, type Calendar, type DayDot } from './calendar';
import { dotsFor } from './dots';
import { statsLog } from './fixtures';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const of = (m: TestMetric): Shown => shownOf(m.def, TODAY)!;

const dots = (c: Calendar): DayDot[] =>
  (c.weeks ? c.weeks.flatMap((w) => w.days) : c.months.flatMap((m) => m.rows.flat())).filter((d) => d !== null);
const dot = (c: Calendar, day: Day) => dots(c).find((d) => d.day === day)!;

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

/** This month, as Stats asks for it: up to today, with room for the days to come. */
const month = (s: Shown) => calendarOf(s, '2026-12-01', TODAY, '2026-12-31');

test('a month is a row per week, Monday to Sunday, with its days to come and the edges of its first week', () => {
  const c = month(shown('gym'));
  expect(c.weeks!.map((w) => w.start)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  expect(c.weeks!.every((w) => w.days.length === 7)).toBe(true);
  // Monday 30 November isn't December's, but it is in that week's total, so it can be read.
  expect(dot(c, '2026-11-30')).toMatchObject({ dot: 'full', outside: true, off: false });
  expect(dot(c, '2026-12-20')).toMatchObject({ dot: 'none', off: true });
  expect(c.weeks!.at(-1)!.days.slice(4)).toEqual([null, null, null]); // January has no place in it
  expect(c.days).toEqual(listDays('2026-11-30', TODAY));
});

test('yes, no, a day with nothing, a skip, a pause and a day that isn’t asked for never look the same', () => {
  const m = new TestMetric({ name: 'Journal' });
  const v = m.version('2026-11-30', { type: 'bool' });
  m.goal('2026-11-30', { target: 1, weekdays: 0b0010101 }); // Monday, Wednesday, Friday
  m.pause('2026-12-07', '2026-12-07');
  seedMetrics(
    [m],
    [
      loggedOn('2026-11-30', [m, typed(v, 1)]),
      loggedOn('2026-12-01', [m, typed(v, 1)]), // a Tuesday, done all the same
      loggedOn('2026-12-02', [m, typed(v, 0)]),
    ],
  );
  setSkipped([{ day: '2026-12-04', metric: m.metric.id }]);
  const c = month(of(m));
  const said = listDays('2026-11-30', TODAY).map((d) => dot(c, d).dot);
  expect(said).toEqual(['full', 'full', 'tiny', 'notAsked', 'skipped', 'notAsked', 'notAsked', 'paused', 'notAsked']);
  expect(dot(c, '2026-12-04').dot).not.toBe(dot(c, '2026-12-02').dot);
  // Nothing logged, where a blank day is not a "no", has no mark at all.
  const plain = new TestMetric({ name: 'Read' });
  plain.version('2026-12-01', { type: 'bool', when_blank: 'blank' });
  seedMetrics([plain], []);
  expect(dot(month(of(plain)), '2026-12-02').dot).toBe('none');
});

test('yes days in a row are joined within their week, and never to a day outside the range', () => {
  const m = new TestMetric({ name: 'Read' });
  const v = m.version('2026-11-23', { type: 'bool' });
  seedMetrics(
    [m],
    listDays('2026-11-23', '2026-12-07').map((d) => loggedOn(d, [m, typed(v, d === '2026-12-03' ? 0 : 1)])),
  );
  const joined = dots(month(of(m))).filter((d) => d.joined);
  // Not Tuesday 1 December, whose day before isn't December's; not Friday, after a no; not Monday, a new row.
  expect(joined.map((d) => d.day)).toEqual(['2026-12-02', '2026-12-05', '2026-12-06']);
});

describe('under the capsules of an amount', () => {
  /** Cups a day from Monday 26 October, two on each, with a goal. */
  const cups = (goal: Parameters<TestMetric['goal']>[1] | null) => {
    const m = new TestMetric({ name: 'Coffee', summary: 'total' });
    const v = m.version('2026-10-26', { unit: 'cups' });
    if (goal) m.goal('2026-10-26', goal);
    seedMetrics(
      [m],
      listDays('2026-10-26', TODAY).map((d) => loggedOn(d, [m, typed(v, 2)])),
    );
    return of(m);
  };
  const under = (s: Shown, from: Day, to: Day, gran: 'day' | 'week') =>
    totalsUnder(s, amountsOf(s, { range: 'custom', from, to, first: from, last: to }, gran)!);

  test('each week’s total with its sign, whole even where the range cuts the week', () => {
    const s = cups({ measure: 'total', direction: 'at_most', period: 'week', target: 13 });
    const [weeks] = under(s, '2026-11-01', '2026-11-30', 'day');
    expect(weeks!.map((w) => [w.from, w.to, w.cutStart, w.cutEnd])).toEqual([
      [0, 1, true, false], // Sunday 1 November alone
      [1, 8, false, false],
      [8, 15, false, false],
      [15, 22, false, false],
      [22, 29, false, false],
      [29, 30, false, true],
    ]);
    expect(weeks![0]!.tally).toMatchObject({ text: '14 cups', short: '14', mark: { status: 'missed', side: 'over' } });
    // The last one goes on in December, and is still that week's own total.
    expect(weeks![5]!.tally.text).toBe('14 cups');
  });

  test('its months too, for when the weeks have no room; a week still to come has nothing', () => {
    const [weeks, months] = under(cups(null), '2026-10-26', '2026-12-31', 'day');
    expect(months!.map((x) => [x.tally.text, x.cutStart, x.cutEnd])).toEqual([
      ['12 cups', true, false],
      ['60 cups', false, false],
      ['16 cups', false, false],
    ]);
    expect(weeks!.at(-1)!.tally.text).toBe('4 cups'); // Monday and today
  });

  test('by week, the months of a goal that is judged by them, each week in the month of its Thursday', () => {
    const monthly = cups({ measure: 'total', period: 'month', target: 50 });
    const [months] = under(monthly, '2026-10-26', '2026-12-06', 'week');
    expect(months!.map((x) => [x.from, x.to, x.tally.text, x.tally.mark?.status ?? null])).toEqual([
      [0, 1, '12 cups', null], // it began in the middle of October
      [1, 5, '60 cups', 'ok'],
      [5, 6, '16 cups', null],
    ]);
    expect(under(cups(null), '2026-10-26', '2026-12-06', 'week')).toEqual([]);
  });
});

/** Alcohol: none, low, high; "none at all" or no goal, and what a day with nothing says. */
function drinks(goal: boolean, blank: 'default' | 'blank') {
  const m = new TestMetric({ name: 'Alcohol' });
  const levels = ['None', 'Low', 'High'].map((name, i) => m.level(name, { score: i }));
  const v = m.version('2026-11-30', {
    type: 'level',
    when_blank: blank,
    ...(blank === 'default' ? { default_level_id: levels[0]!.id } : {}),
  });
  if (goal) m.goal('2026-11-30', { direction: 'none' });
  const log = [0, 1, 2, 0].map((l, i) => loggedOn(addDays('2026-11-30', i), [m, picked(v, levels[l]!)]));
  return { m, log };
}

describe('levels', () => {
  test('a circle that fills with each level, empty at the first, whatever a blank day counts as', () => {
    const answers = (blank: 'default' | 'blank') => {
      const { m, log } = drinks(false, blank);
      seedMetrics([m], log);
      return listDays('2026-11-30', '2026-12-03').map((d) => dot(month(of(m)), d));
    };
    for (const blank of ['default', 'blank'] as const) {
      expect(answers(blank).map((d) => d.dot)).toEqual(['level', 'level', 'level', 'level']);
      expect(answers(blank).map((d) => +d.size.toFixed(2))).toEqual([0, 0.41, 1, 0]);
    }
  });

  test('"none at all": a day without is an empty circle, a slip fills by its level, and weeks aren’t added up', () => {
    const { m, log } = drinks(true, 'default');
    seedMetrics([m], log);
    const c = month(of(m));
    const days = listDays('2026-11-30', '2026-12-03').map((d) => dot(c, d));
    expect(days.map((d) => [d.dot, +d.size.toFixed(2)])).toEqual([
      ['clean', 0],
      ['slip', 0.41],
      ['slip', 1],
      ['clean', 0],
    ]);
    expect(c.weeks!.every((w) => w.tally === null)).toBe(true);
    // Over months, how many slips there were.
    const months = calendarOf(of(m), '2026-10-01', TODAY, TODAY).months;
    expect(months.at(-1)!.tally!.text).toBe('2 slips');
  });
});

test('"none at all" on a yes or no: the days without are joined, a yes is a whole slip, a blank day has no circle', () => {
  const m = new TestMetric({ name: 'Smoked' });
  const v = m.version('2026-11-30', { type: 'bool', when_blank: 'blank' });
  m.goal('2026-11-30', { direction: 'none', target: null });
  const answers = [0, 0, 1, 0, null, 0, 0];
  seedMetrics(
    [m],
    answers.flatMap((a, i) => (a === null ? [] : [loggedOn(addDays('2026-11-30', i), [m, typed(v, a)])])),
  );
  const c = calendarOf(of(m), '2026-11-30', '2026-12-06', '2026-12-06');
  expect(dots(c).map((d) => d.dot)).toEqual(['clean', 'clean', 'slip', 'clean', 'none', 'clean', 'clean']);
  expect(dot(c, '2026-12-02').size).toBe(1);
  expect(dots(c).flatMap((d) => (d.joined ? [d.day.slice(8)] : []))).toEqual(['01', '06']);
  expect([...c.kinds].sort()).toEqual(['clean', 'none', 'slip']);
});

test('a day logged with a lower level that was retired since is no slip, as the slips are counted', () => {
  const m = new TestMetric({ name: 'Alcohol' });
  const [zero, some] = [m.level('Not one', { retired_from: '2026-12-03' }), m.level('A sip'), m.level('Lots')];
  const v = m.version('2026-11-30', { type: 'level', when_blank: 'blank' });
  m.goal('2026-11-30', { direction: 'none', target: null });
  seedMetrics([m], [loggedOn('2026-12-04', [m, picked(v, zero!)]), loggedOn('2026-12-05', [m, picked(v, some!)])]);
  const c = month(of(m));
  expect([dot(c, '2026-12-04').dot, dot(c, '2026-12-05').dot]).toEqual(['clean', 'clean']);
  expect(judgedOf(m.def).slips!.slips).toEqual([]);
});

test('the Log, its small drawing, the cards and the main chart fill a level the same, while its levels change', () => {
  const m = new TestMetric({ name: 'Sleep' });
  const bad = m.level('Bad', { score: 1 });
  const ok = m.level('OK', { score: 5 });
  const fair = m.level('Fair', { score: 3, retired_from: '2026-12-05' });
  const great = m.level('Great', { score: 9, from_day: '2026-12-04' });
  const v = m.version('2026-11-30', { type: 'level', when_blank: 'blank' });
  const days: [Day, typeof bad, number][] = [
    ['2026-12-02', bad, 0],
    ['2026-12-03', ok, 1], // the last one, until Great came
    ['2026-12-04', ok, 0.59],
    ['2026-12-05', fair, 0.24], // retired that day, and in its place all the same
    ['2026-12-06', ok, 0.41],
    ['2026-12-07', great, 1],
  ];
  seedMetrics(
    [m],
    days.map(([d, l]) => loggedOn(d, [m, picked(v, l)])),
  );
  const s = of(m);
  const c = month(s);
  const card = dotsFor(s, { range: 'custom', from: '2026-12-01', to: TODAY, first: '2026-12-01', last: TODAY })!;
  const small = lastDaysOf(m.def, '2026-12-08', readingsIn(m.def, '2026-11-30', TODAY));
  for (const [day, level, fill] of days) {
    const log = levelFill(m.def, day, level.score);
    expect(+log.toFixed(2)).toBe(fill);
    expect(dot(c, day)).toMatchObject({ dot: 'level', size: log });
    expect(card.dots.find((d) => d.from === day)).toMatchObject({ dot: 'level', size: log });
    expect(small.marks.find((x) => addDays('2026-12-02', x.at) === day)!.size).toBe(log);
  }
});

describe('what a week comes to', () => {
  const week = (key: string, i: number) => month(shown(key)).weeks![i]!.tally;

  test('its days, the word of its goal, and "so far" while it runs', () => {
    expect(week('gym', 0)).toMatchObject({ text: '2 days', short: '2', mark: { status: 'ok', open: false } });
    expect(week('gym', 1)).toMatchObject({ text: '1 day', mark: { open: true } });
    expect(week('gym', 2)).toBeNull();
  });

  test('a weekly goal is told as soon as it is certain; a daily one never by its first days', () => {
    const of3 = (goal: Parameters<TestMetric['goal']>[1]) => {
      const m = new TestMetric({ name: 'Read' });
      const v = m.version('2026-11-30', { type: 'bool' });
      m.goal('2026-11-30', { target: 1, ...goal });
      seedMetrics(
        [m],
        listDays('2026-11-30', TODAY).map((d) => loggedOn(d, [m, typed(v, 1)])),
      );
      return month(of(m)).weeks![1]!.tally!.mark;
    };
    expect(of3({ days_count: 2, days_limit: 'at_least', period: 'week' })).toMatchObject({ status: 'ok', open: false });
    expect(of3({ days_count: 1, days_limit: 'at_most', period: 'week' })).toMatchObject({
      status: 'missed',
      open: false,
      side: 'over',
    });
    expect(of3({ days_count: 3, days_limit: 'at_least', period: 'week' })).toMatchObject({ open: true });
    expect(of3({})).toMatchObject({ open: true });
  });

  test('a goal by month isn’t judged by the week', () => {
    const m = new TestMetric({ name: 'Tidy' });
    const v = m.version('2026-11-30', { type: 'bool' });
    m.goal('2026-11-30', { target: 1, days_count: 4, days_limit: 'at_least', period: 'month' });
    seedMetrics([m], [loggedOn('2026-12-02', [m, typed(v, 1)])]);
    expect(month(of(m)).weeks![0]!.tally).toMatchObject({ text: '1 day', mark: null });
  });
});

test('more than six weeks are small months, each with its total and its sign, and the event on its day', () => {
  const c = calendarOf(shown('gym'), '2026-11-01', TODAY, TODAY);
  expect(c.weeks).toBeNull();
  expect(c.months.map((m) => [m.month, m.rows.length, m.tally?.text])).toEqual([
    ['2026-11', 6, '9 days'],
    ['2026-12', 5, '2 days'],
  ]);
  expect(c.months[0]!.tally!.mark).toMatchObject({ status: 'ok' });
  // 1 November is a Sunday: the last place of its first row.
  expect(c.months[0]!.rows[0]!.map((d) => d?.day ?? null)).toEqual([...Array(6).fill(null), '2026-11-01']);
  expect(c.days).toEqual(listDays('2026-11-01', TODAY));
  expect([c.events, calendarOf(shown('happy'), '2026-11-01', TODAY, TODAY).events]).toEqual([false, true]);
});

describe('a year', () => {
  const year = (s: Shown, first: Day = '2026-01-01') => calendarOf(s, first, TODAY, '2026-12-31', true);

  test('is its twelve months, with what each came to; one with no day to show is only its name', () => {
    const c = year(shown('gym'));
    expect(c.year).toBe(true);
    expect(c.months.map((m) => m.month.slice(5)).join(' ')).toBe('01 02 03 04 05 06 07 08 09 10 11 12');
    expect(c.months.map((m) => m.rows.length)).toEqual([...Array<number>(10).fill(0), 6, 5]);
    expect(c.months.map((m) => m.tally?.short)).toEqual([...Array<undefined>(10).fill(undefined), '9', '2']);
    expect(c.days).toEqual(listDays('2026-11-01', TODAY));
    // A year that has just begun, whatever its number of days.
    fakeToday('2026-01-03');
    const young = calendarOf(shown('gym'), '2026-01-01', '2026-01-03', '2026-12-31', true);
    expect([young.weeks, young.months.length]).toEqual([null, 12]);
  });

  test('of levels says a number only where the first level is “nothing”, and a month without a value none', () => {
    const levels = (better: 'higher' | 'lower') => {
      const m = new TestMetric({ name: 'Sleep quality', better });
      const v = m.version('2026-09-01', { type: 'level', when_blank: 'blank' });
      const [, some, most] = ['Bad', 'Ok', 'Good'].map((n) => m.level(n));
      seedMetrics(
        [m],
        listDays('2026-10-01', TODAY).map((d, i) => loggedOn(d, [m, picked(v, i % 2 ? some! : most!)])),
      );
      return year(of(m))
        .months.slice(8)
        .map((x) => [x.rows.length > 0, x.tally?.short ?? null]);
    };
    expect(levels('higher')).toEqual([true, true, true, true].map((there) => [there, null]));
    expect(levels('lower')).toEqual([[true, null], [true, '31'], [true, '30'], [true, '8']]); // prettier-ignore
  });
});

test('from any day to any other, every day of the range is there once', () => {
  const s = shown('gym');
  for (let n = 1; n <= 38; n += 3) {
    const from = addDays(TODAY, -n);
    const c = calendarOf(s, from, TODAY, TODAY);
    const inside = c.days.filter((d) => d >= from && d <= TODAY);
    expect(inside).toEqual(listDays(from, TODAY).filter((d) => d >= '2026-11-01'));
    expect(new Set(c.days).size).toBe(c.days.length);
  }
});
