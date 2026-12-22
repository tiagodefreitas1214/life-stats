import { describe, expect, test } from 'vitest';
import { everyDay, logOf, picked, TestMetric, typed } from '../testing/metric';
import { goalKind, goalUnit, inGoalUnit, judgeGoal, unitSince, whichDays, type Judged } from './goals';
import { readDays, type DayLog, type LoggedValue } from './reading';

// Tuesday 22 Dec 2026. Weeks start on Monday: 7–13 Dec and 14–20 Dec are over, 21–27 Dec is still open.
const TODAY = '2026-12-22';
type Entries = Record<string, LoggedValue | DayLog>;

function judge(m: TestMetric, entries: Entries, from = '2026-11-30', to = TODAY): Judged[] {
  return judgeGoal(m.def, readDays(m.def, from, to, logOf(entries), TODAY), TODAY, 'monday');
}
const verdicts = (results: Judged[]) => results.map((r) => [r.start, r.verdict]);

describe('every row of the goals table', () => {
  test('reach: at least 2 L a day, ideal 2.5', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'L' });
    const g = m.goal('2026-12-14', { direction: 'at_least', target: 2, ideal: 2.5 });
    expect(goalKind(g)).toBe('reach');
    const r = judge(
      m,
      { '2026-12-14': typed(v, 2.5), '2026-12-15': typed(v, 2), '2026-12-16': typed(v, 1) },
      '2026-12-14',
      '2026-12-17',
    );
    expect(r.map((x) => [x.start, x.verdict, x.ideal])).toEqual([
      ['2026-12-14', 'met', true],
      ['2026-12-15', 'met', false],
      ['2026-12-16', 'missed', false],
      ['2026-12-17', 'none', false], // left blank: neither met nor missed
    ]);
  });

  test('reach, on a rating', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'scale', min: 0, max: 10 });
    m.goal('2026-12-14', { target: 7 });
    expect(
      verdicts(judge(m, { '2026-12-14': typed(v, 8), '2026-12-15': typed(v, 6.75) }, '2026-12-14', '2026-12-15')),
    ).toEqual([
      ['2026-12-14', 'met'],
      ['2026-12-15', 'missed'],
    ]);
  });

  test('stay under: at most 2 h a day, ideal 1; on levels, at most "Low"', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'h' });
    const g = m.goal('2026-12-14', { direction: 'at_most', target: 2, ideal: 1 });
    expect(goalKind(g)).toBe('under');
    const r = judge(
      m,
      { '2026-12-14': typed(v, 0.5), '2026-12-15': typed(v, 2), '2026-12-16': typed(v, 3) },
      '2026-12-14',
      '2026-12-16',
    );
    expect(r.map((x) => [x.verdict, x.ideal])).toEqual([
      ['met', true],
      ['met', false],
      ['missed', false],
    ]);
    const l = new TestMetric();
    const lv = l.version('2026-12-14', { type: 'level' });
    const [none, low, high] = ['None', 'Low', 'High'].map((name) => l.level(name));
    l.goal('2026-12-14', { direction: 'at_most', target: low!.score });
    const days = { '2026-12-14': picked(lv, none!), '2026-12-15': picked(lv, low!), '2026-12-16': picked(lv, high!) };
    expect(judge(l, days, '2026-12-14', '2026-12-16').map((x) => x.verdict)).toEqual(['met', 'met', 'missed']);
  });

  test('stay between: 7 to 9 h a day, both ends in', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'h' });
    const g = m.goal('2026-12-14', { direction: 'between', target: 7, target_high: 9 });
    expect(goalKind(g)).toBe('between');
    const values = [6.5, 7, 8, 9, 9.5];
    const days = Object.fromEntries(values.map((n, i) => [`2026-12-1${4 + i}`, typed(v, n)]));
    expect(judge(m, days, '2026-12-14', '2026-12-18').map((x) => x.verdict)).toEqual([
      'missed',
      'met',
      'met',
      'met',
      'missed',
    ]);
  });

  test('total: at least 20 km a week, ideal 30; reached during the week is met at once', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-07', { unit: 'km' });
    const g = m.goal('2026-12-07', { measure: 'total', period: 'week', target: 20, ideal: 30 });
    expect(goalKind(g)).toBe('total');
    const r = judge(m, {
      '2026-12-08': typed(v, 10),
      '2026-12-14': typed(v, 12),
      '2026-12-19': typed(v, 10),
      '2026-12-21': typed(v, 5),
    });
    expect(r.map((x) => [x.start, x.end, x.verdict, x.value])).toEqual([
      ['2026-12-07', '2026-12-13', 'missed', 10],
      ['2026-12-14', '2026-12-20', 'met', 22],
      ['2026-12-21', '2026-12-27', 'open', 5],
    ]);
    const reached = judge(m, { '2026-12-21': typed(v, 31) }, '2026-12-21');
    expect(reached.map((x) => [x.verdict, x.ideal])).toEqual([['met', true]]);
  });

  test('total, at most, a month and a year', () => {
    const m = new TestMetric();
    const v = m.version('2025-01-01', { unit: 'drinks' });
    m.goal('2025-01-01', { measure: 'total', period: 'year', direction: 'at_most', target: 100 });
    const r = judge(
      m,
      { '2025-03-01': typed(v, 60), '2025-09-01': typed(v, 30), '2026-02-01': typed(v, 101) },
      '2025-01-01',
    );
    expect(r.map((x) => [x.start, x.verdict, x.value])).toEqual([
      ['2025-01-01', 'met', 90],
      ['2026-01-01', 'missed', 101], // over the top before the year is over
    ]);
    const month = new TestMetric();
    const mv = month.version('2026-11-01', { unit: 'km' });
    month.goal('2026-11-01', { measure: 'total', period: 'month', target: 50 });
    const months = judge(month, { '2026-11-10': typed(mv, 60) }, '2026-11-01');
    expect(months.map((x) => [x.start, x.end, x.verdict])).toEqual([
      ['2026-11-01', '2026-11-30', 'met'],
      ['2026-12-01', '2026-12-31', 'open'],
    ]);
  });

  test('average: under 3 h on average this month; a rating at least 7 on average a week', () => {
    const m = new TestMetric();
    const v = m.version('2026-11-01', { unit: 'h' });
    const g = m.goal('2026-11-01', { measure: 'average', period: 'month', direction: 'at_most', target: 3 });
    expect(goalKind(g)).toBe('average');
    const r = judge(
      m,
      { '2026-11-02': typed(v, 2), '2026-11-03': typed(v, 3), '2026-12-01': typed(v, 1) },
      '2026-11-01',
    );
    expect(r.map((x) => [x.start, x.verdict, x.value])).toEqual([
      ['2026-11-01', 'met', 2.5], // blank days don't count
      ['2026-12-01', 'open', 1], // an average can move either way until the month is over
    ]);
    const mood = new TestMetric();
    const mv = mood.version('2026-12-14', { type: 'scale', min: 0, max: 10 });
    mood.goal('2026-12-14', { measure: 'average', period: 'week', target: 7 });
    const week = judge(
      mood,
      everyDay('2026-12-14', 7, (_, i) => typed(mv, i < 4 ? 6 : 8)),
      '2026-12-14',
      '2026-12-20',
    );
    expect(week.map((x) => [x.verdict, x.value])).toEqual([['missed', 48 / 7]]);
  });

  test('number of days: gym 3 days a week, ideal 5', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-07', { type: 'bool', when_blank: 'default' });
    const g = m.goal('2026-12-07', { target: 1, period: 'week', days_count: 3, days_limit: 'at_least', ideal: 5 });
    expect(goalKind(g)).toBe('days');
    const yes = (day: string) => [day, typed(v, 1)] as const;
    const r = judge(
      m,
      Object.fromEntries([
        yes('2026-12-07'),
        yes('2026-12-09'),
        ...['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].map(yes),
        yes('2026-12-21'),
      ]),
    );
    expect(r.map((x) => [x.start, x.verdict, x.value, x.ideal])).toEqual([
      ['2026-12-07', 'missed', 2, false], // the other days are a default "no"
      ['2026-12-14', 'met', 5, true],
      ['2026-12-21', 'open', 1, false],
    ]);
  });

  test('number of days on an amount, a rating and levels', () => {
    const sleep = new TestMetric();
    const h = sleep.version('2026-12-14', { unit: 'h' });
    sleep.goal('2026-12-14', { target: 7.5, period: 'week', days_count: 5, days_limit: 'at_least' });
    const nights = everyDay('2026-12-14', 7, (_, i) => typed(h, i < 5 ? 8 : 6));
    expect(judge(sleep, nights, '2026-12-14', '2026-12-20').map((x) => [x.verdict, x.value])).toEqual([['met', 5]]);

    const mood = new TestMetric();
    const s = mood.version('2026-12-14', { type: 'scale', min: 0, max: 10 });
    mood.goal('2026-12-14', { target: 7, period: 'week', days_count: 3, days_limit: 'at_least' });
    const days = everyDay('2026-12-14', 7, (_, i) => typed(s, i < 2 ? 8 : 5));
    expect(judge(mood, days, '2026-12-14', '2026-12-20').map((x) => [x.verdict, x.value])).toEqual([['missed', 2]]);

    const alcohol = new TestMetric();
    const lv = alcohol.version('2026-12-14', { type: 'level', required: 1 });
    const [none, low] = ['None', 'Low', 'High'].map((name) => alcohol.level(name));
    alcohol.goal('2026-12-14', { target: low!.score, period: 'week', days_count: 1, days_limit: 'at_most' });
    const twice = everyDay('2026-12-14', 7, (_, i) => picked(lv, i === 1 || i === 4 ? low! : none!));
    expect(judge(alcohol, twice, '2026-12-14', '2026-12-20').map((x) => [x.verdict, x.value])).toEqual([['missed', 2]]);
  });
});

describe('which days', () => {
  test('set weekdays: Monday, Wednesday and Friday only', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'bool', when_blank: 'default' });
    const g = m.goal('2026-12-14', { target: 1, weekdays: 1 | 4 | 16 });
    expect(whichDays(g)).toBe('weekdays');
    const r = judge(
      m,
      { '2026-12-14': typed(v, 1), '2026-12-16': typed(v, 1), '2026-12-15': typed(v, 1) },
      '2026-12-14',
      '2026-12-20',
    );
    expect(verdicts(r)).toEqual([
      ['2026-12-14', 'met'],
      ['2026-12-16', 'met'],
      ['2026-12-18', 'missed'], // Friday: a default "no"
    ]);
  });

  test('X days a month; a shorter month than X needs all its days', () => {
    const m = new TestMetric();
    const v = m.version('2027-02-01', { type: 'bool', when_blank: 'default' });
    m.goal('2027-02-01', { target: 1, period: 'month', days_count: 30, days_limit: 'at_least' });
    const r = judgeGoal(
      m.def,
      readDays(m.def, '2027-02-01', '2027-02-28', logOf(everyDay('2027-02-01', 28, () => typed(v, 1))), '2027-03-02'),
      '2027-03-02',
      'monday',
    );
    expect(r.map((x) => [x.start, x.verdict, x.value])).toEqual([['2027-02-01', 'met', 28]]);
  });

  test('every 14 days: due 14 days after the last time, early is fine, late ends the streak', () => {
    const m = new TestMetric();
    const v = m.version('2026-11-01', { type: 'bool', when_blank: 'default' });
    const g = m.goal('2026-11-01', { target: 1, every_days: 14 });
    expect(whichDays(g)).toBe('every_n');
    const done = Object.fromEntries(
      ['2026-11-01', '2026-11-14', '2026-11-30', '2026-12-10'].map((d) => [d, typed(v, 1)]),
    );
    const r = judge(m, done, '2026-11-01');
    expect(r.map((x) => [x.start, x.end, x.verdict])).toEqual([
      ['2026-11-01', '2026-11-01', 'met'], // the first time
      ['2026-11-02', '2026-11-14', 'met'], // 13 days later: early is fine
      ['2026-11-15', '2026-11-28', 'missed'], // due on 28 Nov, done on 30 Nov: late
      ['2026-12-01', '2026-12-10', 'met'], // the clock starts again from the late time
      ['2026-12-11', '2026-12-24', 'open'], // due on 24 Dec
    ]);
  });

  test('every N days: paused and skipped days are not counted; an unanswered day leaves it undecided', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-01', { type: 'bool', when_blank: 'default' });
    m.goal('2026-12-01', { target: 1, every_days: 7 });
    m.pause('2026-12-03', '2026-12-05');
    const r = judge(
      m,
      { '2026-12-01': typed(v, 1), '2026-12-10': { skipped: true }, '2026-12-12': typed(v, 1) },
      '2026-12-01',
    );
    // 1 Dec + 7 counted days: 3 to 5 Dec paused and 10 Dec skipped, so it is due on 12 Dec.
    expect(r.map((x) => [x.end, x.verdict])).toEqual([
      ['2026-12-01', 'met'],
      ['2026-12-12', 'met'],
      ['2026-12-19', 'missed'],
    ]);
    const req = new TestMetric();
    const rv = req.version('2026-12-01', { type: 'bool', required: 1 });
    req.goal('2026-12-01', { target: 1, every_days: 3 });
    const res = judge(
      req,
      { '2026-12-01': typed(rv, 1), '2026-12-02': typed(rv, 0), '2026-12-04': typed(rv, 0) },
      '2026-12-01',
      '2026-12-05',
    );
    expect(res.map((x) => [x.end, x.verdict])).toEqual([
      ['2026-12-01', 'met'],
      ['2026-12-04', 'undecided'], // 3 Dec unanswered: it could have been done then
    ]);
  });
});

describe('a period with a required day left unanswered (reading 4)', () => {
  const alcohol = () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'level', required: 1 });
    const [none, low] = ['None', 'Low'].map((name) => m.level(name));
    m.goal('2026-12-14', { target: low!.score, period: 'week', days_count: 1, days_limit: 'at_most' });
    /** The week of 14 Dec, Wednesday left unanswered, and Low on the days given. */
    return (lowDays: number[]) =>
      judge(
        m,
        everyDay('2026-12-14', 7, (_, i) => (i === 2 ? null : picked(v, lowDays.includes(i) ? low! : none!))),
        '2026-12-14',
        '2026-12-20',
      )[0]!.verdict;
  };

  test("at most 1 day a week: met when the day can't change it, undecided when it can, missed when already over", () => {
    const week = alcohol();
    expect(week([])).toBe('met');
    expect(week([0])).toBe('undecided');
    expect(week([0, 4])).toBe('missed');
  });

  test('at least: reached is met; still reachable is undecided; out of reach is missed', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { type: 'bool', required: 1 });
    m.goal('2026-12-14', { target: 1, period: 'week', days_count: 3, days_limit: 'at_least' });
    const week = (yes: number) =>
      judge(
        m,
        everyDay('2026-12-14', 7, (_, i) => (i === 6 ? null : typed(v, i < yes ? 1 : 0))),
        '2026-12-14',
        '2026-12-20',
      )[0]!.verdict;
    expect(week(3)).toBe('met');
    expect(week(2)).toBe('undecided');
    expect(week(1)).toBe('missed');
  });

  test("a total or an average not decided yet is undecided; a daily goal's past day too, today's is open", () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'h', required: 1 });
    m.goal('2026-12-14', { measure: 'total', period: 'week', direction: 'at_most', target: 10 });
    const days = everyDay('2026-12-14', 6, () => typed(v, 1));
    expect(judge(m, days, '2026-12-14', '2026-12-20')[0]!.verdict).toBe('undecided');
    const over = everyDay('2026-12-14', 6, () => typed(v, 2));
    expect(judge(m, over, '2026-12-14', '2026-12-20')[0]!.verdict).toBe('missed');
    m.goal('2026-12-14', { measure: 'average', period: 'week', direction: 'at_most', target: 10 });
    expect(judge(m, days, '2026-12-14', '2026-12-20')[0]!.verdict).toBe('undecided');
    m.goal('2026-12-14', { direction: 'at_most', target: 10 });
    expect(verdicts(judge(m, {}, '2026-12-21', TODAY))).toEqual([
      ['2026-12-21', 'undecided'],
      ['2026-12-22', 'open'],
    ]);
  });
});

describe('the goal a period is judged by', () => {
  test('a week is judged by the goal on its last day; a change from today counts for this week', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-07', { unit: 'km' });
    m.goal('2026-12-07', { measure: 'total', period: 'week', target: 20 });
    m.goal('2026-12-16', { measure: 'total', period: 'week', target: 10 });
    m.goal(TODAY, { measure: 'total', period: 'week', target: 5 });
    const r = judge(
      m,
      { '2026-12-08': typed(v, 12), '2026-12-15': typed(v, 12), '2026-12-21': typed(v, 6) },
      '2026-12-07',
    );
    expect(r.map((x) => [x.start, x.verdict, x.goal.target])).toEqual([
      ['2026-12-07', 'missed', 20],
      ['2026-12-14', 'met', 10],
      ['2026-12-21', 'met', 5],
    ]);
  });

  test('a past day keeps the goal and the range it had; a week compares ratings by percentage', () => {
    const m = new TestMetric();
    const five = m.version('2026-12-07', { type: 'scale', min: 0, max: 5 });
    const ten = m.version('2026-12-17', { type: 'scale', min: 0, max: 10 });
    m.goal('2026-12-07', { target: 3.5 });
    const daily = judge(m, { '2026-12-15': typed(five, 4) }, '2026-12-15', '2026-12-15');
    expect(daily.map((x) => [x.verdict, x.value])).toEqual([['met', 4]]);
    m.goal('2026-12-14', { measure: 'average', period: 'week', target: 3.5 });
    m.goal('2026-12-17', { measure: 'average', period: 'week', target: 7 }); // the converted goal
    const week = everyDay('2026-12-14', 7, (_, i) => (i < 3 ? typed(five, 4) : typed(ten, 6)));
    const r = judge(m, week, '2026-12-14', '2026-12-20');
    expect(r.map((x) => [x.verdict, x.partial])).toEqual([['missed', false]]);
    expect(r[0]!.value).toBeCloseTo((8 * 3 + 6 * 4) / 7); // 4 of 5 is 8 of 10
  });

  test("a week in which the unit changed is judged on the new unit's days only, and counts only if met", () => {
    const m = new TestMetric();
    const km = m.version('2026-12-07', { unit: 'km' });
    const mi = m.version('2026-12-17', { unit: 'mi' });
    m.goal('2026-12-07', { measure: 'total', period: 'week', target: 20 });
    m.goal('2026-12-17', { measure: 'total', period: 'week', target: 12 });
    const met = judge(m, { '2026-12-14': typed(km, 30), '2026-12-18': typed(mi, 13) }, '2026-12-14', '2026-12-20');
    expect(met.map((x) => [x.verdict, x.value, x.partial])).toEqual([['met', 13, true]]);
    const short = judge(m, { '2026-12-14': typed(km, 30), '2026-12-18': typed(mi, 5) }, '2026-12-14', '2026-12-20');
    expect(short.map((x) => [x.verdict, x.value])).toEqual([['none', 5]]);
  });

  test('the week the metric started in counts only if met', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-16', { type: 'bool', when_blank: 'default' });
    m.goal('2026-12-16', { target: 1, period: 'week', days_count: 3, days_limit: 'at_least' });
    const two = judge(m, { '2026-12-16': typed(v, 1), '2026-12-17': typed(v, 1) }, '2026-12-14', '2026-12-20');
    expect(two.map((x) => [x.verdict, x.value, x.partial])).toEqual([['none', 2, true]]);
    const three = judge(
      m,
      everyDay('2026-12-16', 3, () => typed(v, 1)),
      '2026-12-14',
      '2026-12-20',
    );
    expect(three.map((x) => x.verdict)).toEqual(['met']);
  });

  test('paused days make a week count only if met', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-07', { type: 'bool', when_blank: 'default' });
    m.goal('2026-12-07', { target: 1, period: 'week', days_count: 3, days_limit: 'at_least' });
    m.pause('2026-12-14', '2026-12-18');
    const two = judge(m, { '2026-12-19': typed(v, 1), '2026-12-20': typed(v, 1) }, '2026-12-14', '2026-12-20');
    expect(two.map((x) => [x.verdict, x.partial])).toEqual([['none', true]]);
    const three = judge(
      m,
      { '2026-12-14': typed(v, 1), '2026-12-19': typed(v, 1), '2026-12-20': typed(v, 1) },
      '2026-12-14',
      '2026-12-20',
    );
    expect(three.map((x) => x.verdict)).toEqual(['met']);
  });

  test('a goal ended by a row with no target judges nothing after it', () => {
    const m = new TestMetric();
    const v = m.version('2026-12-14', { unit: 'L' });
    m.goal('2026-12-14', { target: 2 });
    m.goal('2026-12-16', { target: null });
    const r = judge(
      m,
      everyDay('2026-12-14', 4, () => typed(v, 3)),
      '2026-12-14',
      '2026-12-17',
    );
    expect(r.map((x) => x.start)).toEqual(['2026-12-14', '2026-12-15']);
  });
});

describe('what counts with a goal whose unit changed (the spec’s Clarifications)', () => {
  /** "At least 1 a day" from 1 Oct, then "at least 20 a week" from 1 Dec: 2 a day until then, 4 a day since. */
  function dailyThenWeekly() {
    const m = new TestMetric({ summary: 'total' });
    const v = m.version('2026-10-01', { unit: 'pages' });
    m.goal('2026-10-01', { target: 1 });
    m.goal('2026-12-01', { measure: 'total', period: 'week', target: 20 });
    const log = everyDay('2026-10-01', 82, (d) => typed(v, d < '2026-12-01' ? 2 : 4)); // to 21 Dec
    return { m, results: judge(m, log, '2026-10-01') };
  }

  test('the units: days, weeks, months, years, each "every N days", and "none at all"', () => {
    const m = new TestMetric();
    const unit = (p: Parameters<TestMetric['goal']>[1]) => goalUnit(m.goal('2026-12-01', p));
    expect(unit({ target: 2 })).toBe('day');
    expect(unit({ target: 1, weekdays: 1 + 4 })).toBe('day');
    expect(unit({ target: 1, period: 'week', days_count: 3, days_limit: 'at_least' })).toBe('week');
    expect(unit({ measure: 'total', period: 'week', target: 20 })).toBe('week');
    expect(unit({ measure: 'total', period: 'month', target: 90 })).toBe('month');
    expect(unit({ measure: 'average', period: 'year', target: 7 })).toBe('year');
    expect(unit({ target: 1, every_days: 3 })).not.toBe(unit({ target: 1, every_days: 5 }));
    expect(unit({ direction: 'none', target: null })).toBe('none');
  });

  test('"1 a day", then "20 a week": on 22 Dec only the weeks since 1 Dec count, never the days before', () => {
    const { m, results } = dailyThenWeekly();
    expect(results).toHaveLength(61 + 4); // the days of October and November, then four weeks from 30 Nov
    expect(unitSince(m.def, TODAY)).toBe('2026-12-01');
    const counted = inGoalUnit(m.def, results, TODAY);
    expect(counted.map((j) => [j.start, j.verdict])).toEqual([
      ['2026-11-30', 'met'], // judged by the goal on its last day: 30 Nov's 2 pages count in the week
      ['2026-12-07', 'met'],
      ['2026-12-14', 'met'],
      ['2026-12-21', 'open'],
    ]);
    // On 30 Nov the goal was still "1 a day": its days count, and the week that ends under the new goal doesn't.
    expect(unitSince(m.def, '2026-11-30')).toBe('2026-10-01');
    expect(inGoalUnit(m.def, results, '2026-11-30')).toHaveLength(61);
    expect(inGoalUnit(m.def, results, '2026-11-30').every((j) => j.start === j.end)).toBe(true);
  });

  test('a change of target alone keeps the unit; a stretch without a goal neither keeps nor changes it', () => {
    const m = new TestMetric();
    m.version('2026-10-01', { unit: 'L' });
    m.goal('2026-10-01', { target: 2 });
    m.goal('2026-11-01', { target: 2.5 });
    expect(unitSince(m.def, TODAY)).toBe('2026-10-01');
    m.goal('2026-11-15', { target: null }); // the goal ended
    m.goal('2026-12-01', { target: 3 });
    expect(unitSince(m.def, TODAY)).toBe('2026-10-01');
    expect(unitSince(m.def, '2026-11-20')).toBeNull(); // no goal that day
    m.goal('2026-12-10', { measure: 'total', period: 'week', target: 20 });
    expect(unitSince(m.def, TODAY)).toBe('2026-12-10');
    m.goal('2026-12-15', { target: 3 }); // back to a day: the days before the weeks are counted no more
    expect(unitSince(m.def, TODAY)).toBe('2026-12-15');
  });

  test('"every 3 days", then "every 5 days": another N starts the count again', () => {
    const m = new TestMetric();
    const v = m.version('2026-11-30', { type: 'bool', when_blank: 'default' });
    m.goal('2026-11-30', { target: 1, every_days: 3 });
    m.goal('2026-12-14', { target: 1, every_days: 5 });
    const results = judge(
      m,
      everyDay('2026-11-30', 22, (_, i) => typed(v, i % 2 === 0 ? 1 : 0)),
    );
    expect(results.some((j) => j.goal.every_days === 3)).toBe(true);
    const counted = inGoalUnit(m.def, results, TODAY);
    expect(counted.length).toBeGreaterThan(0);
    expect(counted.every((j) => j.goal.every_days === 5 && j.end >= '2026-12-14')).toBe(true);
  });
});
