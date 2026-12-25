// The calendar of things done on days: what each dot says, what is joined, a week's and a month's total and result.
import { beforeEach, describe, expect, test } from 'vitest';
import { setSkipped } from '../data';
import type { Day } from '../model/types';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, picked, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { calendarOf, type Calendar, type DayDot } from './calendar';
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

test('an amount is a bigger dot the more there was, against the most in the range; 0 is a tiny one', () => {
  const m = new TestMetric({ name: 'Coffee', summary: 'total' });
  const v = m.version('2026-11-30', { unit: 'cups' });
  const of4 = (cups: number[]) => {
    seedMetrics(
      [m],
      cups.map((x, i) => loggedOn(addDays('2026-11-30', i), [m, typed(v, x)])),
    );
    return month(of(m));
  };
  // Monday 30 November is out of the range: it doesn't make the others small.
  const c = of4([40, 1, 4, 0, 3]);
  expect(dot(c, '2026-12-02')).toMatchObject({ dot: 'amount', size: 1, text: '4' });
  expect(dot(c, '2026-12-01').size).toBeCloseTo(0.5); // a quarter of it: half as wide, so a quarter of the ink
  expect(dot(c, '2026-12-03')).toMatchObject({ dot: 'tiny', text: '' });
  expect(dot(c, '2026-11-30').size).toBe(1);
  expect(c.weeks![0]!.tally).toMatchObject({ text: '48 cups', short: '48' });

  // The numbers are in the dots only where every one of them has room: 2.5 of 4 is too narrow, so none is written.
  const texts = (cal: Calendar) => dots(cal).flatMap((d) => (d.dot === 'amount' && !d.outside ? [d.text] : []));
  expect(texts(c)).toEqual(['1', '4', '3']);
  expect(texts(of4([40, 1, 4, 0, 2.5]))).toEqual(['', '', '']);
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
  test('a ring that is fuller with each level; the lowest is a tiny dot only where it is what a blank day means', () => {
    const answers = (blank: 'default' | 'blank') => {
      const { m, log } = drinks(false, blank);
      seedMetrics([m], log);
      return listDays('2026-11-30', '2026-12-03').map((d) => dot(month(of(m)), d));
    };
    expect(answers('default').map((d) => d.dot)).toEqual(['tiny', 'level', 'level', 'tiny']);
    const asked = answers('blank');
    expect(asked.map((d) => d.dot)).toEqual(['level', 'level', 'level', 'level']);
    expect(asked.map((d) => d.size)).toEqual([1 / 3, 2 / 3, 1, 1 / 3]);
  });

  test('"none at all": the days without are the full ones, a slip is a ring, and weeks aren’t added up', () => {
    const { m, log } = drinks(true, 'default');
    seedMetrics([m], log);
    const c = month(of(m));
    expect(listDays('2026-11-30', '2026-12-03').map((d) => dot(c, d).dot)).toEqual(['full', 'slip', 'slip', 'full']);
    expect(c.weeks!.every((w) => w.tally === null)).toBe(true);
    // Over months, how many slips there were.
    const months = calendarOf(of(m), '2026-10-01', TODAY, TODAY).months;
    expect(months.at(-1)!.tally!.text).toBe('2 slips');
  });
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
