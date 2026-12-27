// The words round the capsules of an amount and in the label of a card: what the line is, when a goal was met or what is
// left of it, the days and months under them, and what each day, week and month says when the mouse is on it.
import { beforeEach, describe, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import type { Day, MetricVersionRow } from '../model/types';
import { shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { amountsOf, grouped, type Amounts } from './amounts';
import {
  capsuleLineWords,
  placeTitle,
  soFarLineWords,
  turnWords,
  valuesOver,
  weekDates,
  wordsUnder,
} from './amountWords';
import { amountDrawing } from './cards';
import { dotsFor } from './dots';
import { averageLabel, capsuleLabel, dotLabel } from './label';
import { shownRange, type RangeChoice, type RangeShown } from './range';

const TODAY = '2026-12-24'; // a Thursday
type Goal = NonNullable<Parameters<TestMetric['goal']>[1]>;
const rangeOf = (range: RangeChoice, at: Day | '' = '', from: Day | '' = '', to: Day | '' = '', start = '2025-01-01') =>
  shownRange({ range, at, from, to }, TODAY, start)!;

beforeEach(() => fakeToday(TODAY));

function metric(
  log: Record<Day, number>,
  goal: Goal | null = null,
  version: Partial<MetricVersionRow> = {},
  summary: 'total' | 'average' | null = 'total',
): Shown {
  const m = new TestMetric({ name: 'Study', summary });
  const v = m.version('2025-01-01', { type: 'number', unit: 'h', when_blank: 'blank', ...version });
  if (goal) m.goal('2025-01-01', goal);
  seedMetrics(
    [m],
    Object.entries(log).map(([d, n]) => loggedOn(d, [m, typed(v, n)])),
  );
  return shownOf(m.def, TODAY)!;
}
const every = (from: Day, to: Day, n: number) => Object.fromEntries(listDays(from, to).map((d) => [d, n]));
const WEEKLY: Goal = { measure: 'total', period: 'week', target: 5 };
const LIMIT: Goal = { direction: 'at_most', target: 2 };

describe('the line', () => {
  const words = (s: Shown, range: RangeShown, gran: Amounts['gran']) =>
    capsuleLineWords(s, amountsOf(s, range, gran)!, range.to);

  test('says the goal as the capsules count, or the user’s own number where a daily one steps with the months', () => {
    const weekly = metric(every('2026-10-01', TODAY, 1), WEEKLY);
    expect(words(weekly, rangeOf('3m'), 'week')).toBe('goal 5 h a week');
    expect(words(weekly, rangeOf('year'), 'month')).toBe('goal 20 h a month');
    expect(words(weekly, rangeOf('month'), 'day')).toBe(''); // a day of a weekly goal is never good or bad
    const cups = metric(every('2026-10-01', TODAY, 1), LIMIT, { unit: 'cups' });
    expect(words(cups, rangeOf('month'), 'day')).toBe('limit 2 cups a day');
    expect(words(cups, rangeOf('3m'), 'week')).toBe('limit 2 cups a day'); // the average of a day
    expect(words(cups, rangeOf('year'), 'month')).toBe('limit 2 cups a day');
    const between = metric(every('2026-12-01', TODAY, 7), { direction: 'between', target: 7, target_high: 9 });
    expect(words(between, rangeOf('month'), 'day')).toBe('goal 7 to 9 h a day');
  });

  test('of “So far” says what the whole range asks', () => {
    const cups = metric(every('2026-12-01', TODAY, 1), LIMIT, { unit: 'cups' });
    expect(soFarLineWords(cups, amountsOf(cups, rangeOf('month'), 'day')!.soFar!)).toBe('limit 62 cups');
  });
});

describe('when it was met, or what is left', () => {
  const said = (s: Shown, range: RangeShown, gran: Amounts['gran'] = 'day') =>
    turnWords(s, amountsOf(s, range, gran)!.turn, range.range === 'week');

  test('of a month: the day it was met; what is left of a limit, for the days left, today too until it is answered', () => {
    expect(said(metric(every('2026-12-01', '2026-12-20', 1), WEEKLY), rangeOf('month'))).toBe('met on 20 Dec');
    expect(said(metric(every('2026-12-01', '2026-12-23', 2.5), LIMIT), rangeOf('month'))).toBe('4.5 left for 8 days');
    expect(said(metric(every('2026-12-01', TODAY, 2.5), LIMIT), rangeOf('month'))).toBe('2 left for 7 days');
    expect(said(metric(every('2026-12-01', '2026-12-23', 3), LIMIT), rangeOf('month'))).toBe('limit passed on 21 Dec');
    const all = { ...every('2026-12-01', '2026-12-23', 2.5), '2026-12-23': 7 };
    expect(said(metric(all, LIMIT), rangeOf('month'))).toBe('none left for 8 days');
    expect(said(metric(every('2026-12-01', '2026-12-10', 1), WEEKLY), rangeOf('month'))).toBe('10 h to go in 8 days');
  });

  test('of a year, the month; of a month that is over and fell short, nothing', () => {
    expect(said(metric(every('2026-01-01', TODAY, 1), WEEKLY), rangeOf('year'), 'month')).toBe('met in September');
    expect(said(metric(every('2026-11-01', '2026-11-05', 1), WEEKLY), rangeOf('month', '2026-11-01'))).toBe('');
  });

  test('of a week whose goal is by week; a daily one is judged day by day, so there is nothing to add', () => {
    const log = { '2026-12-21': 3, '2026-12-22': 2.5, '2026-12-23': 1 };
    expect(said(metric(log, WEEKLY), rangeOf('week'))).toBe('met on Tuesday');
    expect(said(metric({ '2026-12-21': 3 }, WEEKLY), rangeOf('week'))).toBe('2 h to go in 4 days');
    const limit: Goal = { ...WEEKLY, direction: 'at_most' };
    expect(said(metric(log, limit), rangeOf('week'))).toBe('limit passed on Tuesday');
    expect(said(metric(log, LIMIT), rangeOf('week'))).toBe('');
    expect(said(metric(log), rangeOf('week'))).toBe('');
  });

  test('is said only beside “So far”: never beside “Each month” on a phone, and of a week only what is left', () => {
    const turn = (s: Shown, range: RangeChoice, room: 'phone' | 'wide') => amountDrawing(s, rangeOf(range), room)!.turn;
    const year = metric(every('2026-01-01', TODAY, 1), WEEKLY);
    expect([turn(year, 'year', 'wide'), turn(year, 'year', 'phone')]).toEqual(['met in September', '']);
    const short = metric(every('2026-12-01', '2026-12-10', 1), WEEKLY);
    expect([turn(short, 'month', 'wide'), turn(short, 'month', 'phone')]).toEqual(['10 h to go in 8 days', '']);
    const met = metric({ '2026-12-21': 3, '2026-12-22': 2.5, '2026-12-23': 1 }, WEEKLY);
    expect(turn(met, 'week', 'wide')).toBe('');
    expect(turn(metric({ '2026-12-21': 3 }, WEEKLY), 'week', 'wide')).toBe('2 h to go in 4 days');
  });

  test('what is left is never “0”, however little', () => {
    expect(said(metric({ '2026-12-21': 4.996 }, WEEKLY), rangeOf('week'))).toBe('0.004 h to go in 4 days');
  });

  test('a day paused later in the month isn’t one of the days left', () => {
    const m = new TestMetric({ name: 'Study', summary: 'total' });
    const v = m.version('2026-01-01', { type: 'number', unit: 'h', when_blank: 'blank' });
    m.goal('2026-01-01', LIMIT);
    m.pause('2026-12-26', '2026-12-28');
    seedMetrics(
      [m],
      listDays('2026-12-01', '2026-12-23').map((d) => loggedOn(d, [m, typed(v, 1)])),
    );
    const s = shownOf(m.def, TODAY)!;
    expect(said(s, rangeOf('month'))).toMatch(/ left for 5 days$/);
  });
});

describe('over and under the capsules', () => {
  const under = (s: Shown, range: RangeShown, gran: Amounts['gran'], room = 5) =>
    wordsUnder(amountsOf(s, range, gran)!, room)
      .map((w) => `${w.at}:${w.text}`)
      .join(' ');

  test('a value over each capsule of a week, times short; all of them or none', () => {
    const s = metric({ '2026-12-21': 1.5, '2026-12-22': 12.25 });
    const { capsules } = amountsOf(s, rangeOf('week'), 'day')!;
    expect(valuesOver(s, capsules, 6)).toEqual(['1.5', '12.3', '', '', '', '', '']);
    expect(valuesOver(s, capsules, 3)).toBeNull();
    expect(valuesOver(s, capsules.slice(0, 1), 2.6)).toEqual(['1.5']);
    const time = metric({ '2026-12-21': 3.75 }, null, { time_format: 'hm' });
    expect(valuesOver(time, amountsOf(time, rangeOf('week'), 'day')!.capsules, 6)![0]).toBe('3:45');
  });

  test('the days of a week and of a month, the months where their weeks start, the years', () => {
    const s = metric(every('2025-01-01', TODAY, 1));
    expect(under(s, rangeOf('week'), 'day')).toBe('0:M 1:T 2:W 3:T 4:F 5:S 6:S');
    expect(under(s, rangeOf('month'), 'day', 1.2)).toBe('0:1 4:5 9:10 14:15 19:20 24:25 30:31');
    expect(under(s, rangeOf('month'), 'day', 0.55)).toBe('0:1 9:10 19:20 30:31');
    // The week of 28 September is October's: its Thursday is the 1st.
    expect(under(s, rangeOf('3m'), 'week')).toBe('0:Oct 5:Nov 9:Dec');
    expect(under(s, rangeOf('year'), 'month')).toBe('0:J 1:F 2:M 3:A 4:M 5:J 6:J 7:A 8:S 9:O 10:N 11:D');
    expect(under(s, rangeOf('all'), 'month', 2)).toBe('0:2025 12:2026');
    expect(under(s, rangeOf('all'), 'year')).toBe('0:2025 1:2026');
    expect(under(s, rangeOf('custom', '', '2026-11-20', '2026-12-10'), 'day', 2.2)).toBe(
      '0:20 Nov 5:25 11:1 Dec 15:5 20:10',
    );
  });

  test('where the months have no room for their names, some of them stay out, never on top of each other', () => {
    const s = metric(every('2025-01-01', TODAY, 1));
    const words = wordsUnder(amountsOf(s, rangeOf('6m'), 'week')!, 134 / 27 / 6.4);
    expect(words.length).toBeGreaterThanOrEqual(3);
    words.slice(1).forEach((w, i) => expect((w.at - words[i]!.at) * (134 / 27 / 6.4)).toBeGreaterThan(4));
  });
});

test('a card never has more capsules than it has room for: the next grouping takes their place', () => {
  const all = rangeOf('all', '', '', '', '2016-01-01');
  expect([grouped(all, 'month', 200), grouped(all, 'month', 67), grouped(all, 'day', 33)]).toEqual([
    'month',
    'year',
    'year',
  ]);
  const days = rangeOf('custom', '', '2026-10-10', '2026-11-20'); // 42
  expect([grouped(days, 'day', 67), grouped(days, 'day', 33)]).toEqual(['day', 'week']);
  const s = metric(every('2025-01-01', TODAY, 1));
  for (const range of ['week', 'month', '3m', '6m', 'year', 'all'] as const) {
    const n = amountDrawing(s, rangeOf(range), 'phone')!.amounts.capsules.length;
    expect(134 / n).toBeGreaterThanOrEqual(4); // 3 px and a gap
  }
});

test('the card’s small figure is by the day, and by the week for a goal by week', () => {
  const log = every('2026-12-01', '2026-12-20', 1);
  const sub = (goal: Goal | null) => statOf(metric(log, goal), '2026-12-01', '2026-12-20').sub;
  expect(sub(null)).toBe('1 h per day on average');
  expect(sub(LIMIT)).toBe('1 h per day on average');
  expect(sub(WEEKLY)).toBe('7 h per week on average');
});

describe('the label of a card', () => {
  test('a week belongs to the month of its Thursday, and its dates go with it', () => {
    expect(placeTitle('week', '2026-08-03')).toBe('1st week of August');
    expect(weekDates('2026-08-05')).toBe('3 – 9 Aug');
    expect(placeTitle('week', '2026-08-31')).toBe('1st week of September'); // Thursday 3 September
    expect(placeTitle('week', '2026-10-26')).toBe('5th week of October');
    expect(placeTitle('week', '2025-12-29')).toBe('1st week of January');
    expect(placeTitle('week', '2025-06-02')).toBe('1st week of June 2025');
    // Every week of two years has a name of its own in its month, from 1st to 5th.
    const names = Array.from({ length: 104 }, (_, i) => placeTitle('week', addDays('2025-01-06', i * 7)));
    expect(new Set(names).size).toBe(104);
    expect(names.every((n) => /^[1-5](st|nd|rd|th) week of /.test(n))).toBe(true);
    setLanguage('es');
    expect(placeTitle('week', '2026-08-03')).toBe('1.ª semana de agosto');
    setLanguage('en');
  });

  test('a day of a month: its value, and the total up to it', () => {
    const s = metric({ ...every('2026-12-01', '2026-12-17', 1), '2026-12-18': 2.5 }, WEEKLY);
    const a = amountsOf(s, rangeOf('month'), 'day')!;
    expect(capsuleLabel(s, a, 17)).toEqual({
      title: 'Fri 18 December',
      value: { text: '2.5 h' },
      lines: ['19.5 of 20 h so far'],
      goal: null,
    });
    const cups = metric({ ...every('2026-12-01', TODAY, 1), '2026-12-02': 3 }, LIMIT, { unit: 'cups' });
    const label = capsuleLabel(cups, amountsOf(cups, rangeOf('month'), 'day')!, 1);
    expect(label.lines).toEqual(['4 of 62 cups so far']);
    expect(label.goal?.mark).toMatchObject({ status: 'missed', side: 'over' });
  });

  test('a week: its total or its day’s average, its dates and its goal', () => {
    const s = metric(every('2026-10-01', TODAY, 1.5), WEEKLY);
    const label = capsuleLabel(s, amountsOf(s, rangeOf('3m'), 'week')!, 2);
    expect(label).toMatchObject({ title: '3rd week of October', value: { text: '10.5 h' }, lines: ['12 – 18 Oct'] });
    expect(label.goal).toMatchObject({ how: '', mark: { status: 'ok' } }); // its own week: the word is enough
    const cups = metric(every('2026-10-01', TODAY, 1.5), LIMIT, { unit: 'cups' });
    const average = capsuleLabel(cups, amountsOf(cups, rangeOf('3m'), 'week')!, 2);
    expect(average.value.text).toBe('1.5 cups a day on average');
    expect(average.goal?.how).toBe('Goal met on 7 of 7 days');
  });

  test('a month: its total and, in a few words, how the goal went', () => {
    const s = metric(every('2026-01-01', TODAY, 1), WEEKLY);
    const a = amountsOf(s, rangeOf('year'), 'month')!;
    const label = capsuleLabel(s, a, 1);
    expect(label.title).toBe('February 2026');
    expect(label.value.text).toBe('28 h');
    expect(label.lines).toEqual(['59 of 260 h so far']);
    expect(label.goal).toMatchObject({ how: '28 of 20 h', mark: { status: 'ok' } });
    const plain = metric(every('2026-01-01', TODAY, 1), null, { unit: null });
    expect(capsuleLabel(plain, amountsOf(plain, rangeOf('year'), 'month')!, 1)).toMatchObject({
      value: { text: '28 times' },
      goal: null,
    });
  });

  test('a dot: a day’s own answer, the days done of a month, the slips of “none at all”, and a month with nothing', () => {
    const yes = { type: 'bool', unit: null } as const;
    const gym = metric(
      every('2026-12-07', '2026-12-10', 1),
      { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
      yes,
      null,
    );
    const day = dotsFor(gym, rangeOf('month'))!.dots.find((d) => d.from === '2026-12-08')!;
    expect(dotLabel(gym, day, 'day')).toMatchObject({ title: 'Tue 8 December', value: { text: 'Done' } });
    const year = dotsFor(gym, rangeOf('year'))!.dots;
    expect(dotLabel(gym, year[11]!, 'month')).toMatchObject({ title: 'December 2026', value: { text: '4 of 4 days' } });
    expect(dotLabel(gym, year[10]!, 'month')).toEqual({
      title: 'November 2026',
      value: { text: 'Nothing logged' },
      lines: [],
      goal: null,
    });
    const none = metric({ '2026-12-07': 1, '2026-12-08': 0 }, { direction: 'none', target: null }, yes, null);
    const slip = dotsFor(none, rangeOf('year'))!.dots[11]!;
    expect(dotLabel(none, slip, 'month').value.text).toBe('1 slip');
  });

  test('an average: its day, or what a week or a month averages', () => {
    const s = metric(every('2026-10-01', TODAY, 7.5), { target: 7 }, {}, 'average');
    expect(averageLabel(s, 'day', '2026-12-08', '2026-12-08', 7.5)).toMatchObject({
      value: { text: '7.5 h' },
      goal: { mark: { status: 'ok' } },
    });
    expect(averageLabel(s, 'week', '2026-12-07', '2026-12-13', 7.5)).toMatchObject({
      title: '2nd week of December',
      value: { text: 'average 7.5 h' },
      goal: { how: 'Goal met on 7 of 7 days' },
    });
  });
});
