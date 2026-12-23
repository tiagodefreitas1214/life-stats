// The Over time chart's data, the Stats cards' pieces, By weekday and the two tables, on the Stats test log.
import { beforeEach, expect, test } from 'vitest';
import { readingOn, setWeekStart } from '../data';
import { bucketsOf, goalSummary, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, defOf, logged, seedMetrics, seedStore, versionOf, wordlessLevels } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { metricId } from '../testing/local';
import { deltaOf, sparkOf, splitMain } from './cards';
import { statsDays, statsLog } from './fixtures';
import { previousRange } from './range';
import { blankReason, chartGran, chartSeries, legendItems, overTime, seriesSummary } from './series';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';
import { dayValues, startIn } from '../stats';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

test('a day without a value says why', () => {
  seedStore({
    ...statsLog([...statsDays(), logged(TODAY, { coffee: 1 })]),
    skipped: [{ day: '2026-11-01', metric: metricId('happy') }],
  });
  expect(blankReason(readingOn(defOf('screen'), '2026-10-10'))).toBe('Not tracked yet');
  expect(blankReason(readingOn(defOf('happy'), '2026-11-01'))).toBe('Skipped on purpose');
  expect(blankReason(readingOn(defOf('sleep'), TODAY))).toBe('Left blank');
  seedStore(statsLog());
  expect(blankReason(readingOn(defOf('sleep'), TODAY))).toBe('Day not logged');
  // Coffee's default 0 counts once the day is over: not yet today.
  expect(blankReason(readingOn(defOf('coffee'), TODAY))).toBe('Counts once the day is over');
});

test('a kept last value is shown with its day and never counted', () => {
  seedStore({
    ...statsLog([...statsDays().slice(0, -7), logged('2026-12-01', { screen: 3.75 })]),
    define: (rows) => {
      versionOf(rows, 'screen').when_blank = 'last';
    },
  });
  expect(blankReason(readingOn(defOf('screen'), '2026-12-03'))).toBe(
    'Not logged: the value from 1 Dec is only shown, not counted',
  );
  const stat = statOf(shown('screen'), '2026-12-01', '2026-12-07');
  expect(stat.counted).toBe(1);
  expect(stat.main).toBe('3 h 45 min');
});

test('the chart groups by the range’s length, or as picked, but never shows yes/no habits day by day', () => {
  expect(chartGran(null, '2026-12-07', TODAY, [shown('sleep')])).toBe('day');
  expect(chartGran(null, '2026-10-01', TODAY, [shown('sleep')])).toBe('week');
  expect(chartGran(null, '2026-01-01', TODAY, [shown('sleep')])).toBe('month');
  expect(chartGran('month', '2026-12-07', TODAY, [shown('sleep')])).toBe('month');
  expect(chartGran('day', '2026-12-07', TODAY, [shown('sleep'), shown('gym')])).toBe('week');
});

test('one week of sleep: the summary, the goal colours and the legend', () => {
  const series = chartSeries(shown('sleep'), bucketsOf('2026-11-30', '2026-12-06', 'day'), 'day');
  expect(series.pts.map((p) => p.v)).toEqual([7, 8, 6, 7, 8, 8, 8]);
  // An average of at least 8 a week: each day against 8; no ideal, so nothing is ★.
  expect(series.pts.map((p) => p.status)).toEqual(['low', 'ok', 'low', 'low', 'ok', 'ok', 'ok']);
  expect(series.pts[0]?.line).toEqual({ goal: 8, high: null, ideal: null, lower: false });
  expect(series.pts[0]?.extra).toContain('goal 8 h or more');
  expect(series.trend).toBeNull(); // too few days for a 7-day average
  expect(seriesSummary(series, 'day')).toBe(
    'Average 7.43 h over 7 days · highest: Tuesday, 1 December 2026 (8 h) · 4 of 7 days at the goal or better',
  );
  expect(legendItems([series], 'day')).toEqual([
    { sw: 'f-ok', text: '✓ Goal met' },
    { sw: 'f-low', text: '! Goal missed' },
    { sw: 'weekend', text: 'weekend' },
  ]);
});

test('the week still running has no goal colour and isn’t counted, unless it is certain: card and chart agree', () => {
  // Five weeks over from Monday 2 Nov, and this week (7 and 8 Dec) still running.
  const water = new TestMetric({ name: 'Water' });
  const litres = water.version('2026-11-02', { unit: 'L' });
  water.goal('2026-11-02', { measure: 'average', period: 'week', target: 2 });
  const pages = new TestMetric({ name: 'Pages', summary: 'total' });
  const page = pages.version('2026-11-02', { unit: 'pages' });
  pages.goal('2026-11-02', { measure: 'total', period: 'week', target: 20 });
  // A day's litres and pages in each week over: met, missed, met, met, missed (7 × 2 pages is under 20).
  const weeks = [
    [2.5, 4],
    [1.5, 2],
    [2.5, 4],
    [2.5, 4],
    [1.5, 2],
  ];
  const log = listDays('2026-11-02', '2026-12-06').map((d, i) => {
    const [l, n] = weeks[Math.floor(i / 7)]!;
    return loggedOn(d, [water, typed(litres, l!)], [pages, typed(page, n!)]);
  });
  log.push(loggedOn('2026-12-07', [water, typed(litres, 3)], [pages, typed(page, 25)])); // this week, so far
  seedMetrics([water, pages], log);
  const chart = (m: TestMetric) => chartSeries(shownOf(m.def, TODAY)!, bucketsOf('2026-11-02', TODAY, 'week'), 'week');
  const card = (m: TestMetric) => goalSummary(shownOf(m.def, TODAY)!, '2026-11-02', TODAY)?.text;

  // An average can still move: this week is drawn, in progress, and left out of both.
  const w = chart(water);
  expect(w.pts.map((p) => p.status)).toEqual(['ok', 'low', 'ok', 'ok', 'low', 'neutral']);
  expect(w.pts.at(-1)).toMatchObject({ v: 3, tally: null, statusStr: 'In progress' });
  expect(card(water)).toBe('Goal met in 3 of 5 weeks');
  expect(seriesSummary(w, 'week')).toContain('3 of 5 weeks at the goal or better');

  // "At least 20 a week" reached on Monday is certain: met on the chart and on the card.
  const p = chart(pages);
  expect(p.pts.at(-1)).toMatchObject({ status: 'ok', tally: 'hit', statusStr: '✓ Goal met' });
  expect(card(pages)).toBe('Goal met in 4 of 6 weeks');
  expect(seriesSummary(p, 'week')).toContain('4 of 6 weeks at the goal or better');
});

// ------------------------------------------------------------ a bucket that is the goal's own period

/** Weeks by the goal's judgement: the two full weeks before TODAY's (23 Nov and 30 Nov), and TODAY's own. */
const WEEKS = ['2026-11-23', '2026-11-30', '2026-12-07'];
const byWeek = (m: TestMetric) => chartSeries(shownOf(m.def, TODAY)!, bucketsOf(WEEKS[0]!, TODAY, 'week'), 'week');
const cardOf = (m: TestMetric) => goalSummary(shownOf(m.def, TODAY)!, WEEKS[0]!, TODAY)?.text;
const tally = (x: ReturnType<typeof byWeek>) => x.pts.map((p) => [p.status, p.tally]);

test('met, and met with the ideal, as the goal judged the week: its colour, and a hit, whatever the line says', () => {
  // "At most 10 a week, ideal 6", typed on two days of each week: the weekly rate (5 ÷ 2 × 7) is over the line.
  const m = new TestMetric({ name: 'Spend', summary: 'total' });
  const v = m.version(WEEKS[0]!, { unit: '€' });
  m.goal(WEEKS[0]!, { measure: 'total', direction: 'at_most', period: 'week', target: 10, ideal: 6 });
  seedMetrics(
    [m],
    [
      loggedOn('2026-11-23', [m, typed(v, 2.5)]),
      loggedOn('2026-11-25', [m, typed(v, 2.5)]), // 5: the ideal
      loggedOn('2026-11-30', [m, typed(v, 4)]),
      loggedOn('2026-12-02', [m, typed(v, 4)]), // 8: the goal
    ],
  );
  const chart = byWeek(m);
  expect(tally(chart)).toEqual([
    ['good', 'hit'],
    ['ok', 'hit'],
    ['empty', null], // this week: nothing yet, and open
  ]);
  expect(chart.pts[0]?.statusStr).toBe('★ Ideal');
  expect(cardOf(m)).toBe('Goal met in 2 of 2 weeks · ideal in 1');
  expect(seriesSummary(chart, 'week')).toContain('2 of 2 weeks at the goal or better');
});

test('missed, as the goal judged the week: its colour, and counted, though the weekly rate is over the line', () => {
  // "At least 20 a week", typed on three days: 18 in all, a rate of 42 a week.
  const m = new TestMetric({ name: 'Pages', summary: 'total' });
  const v = m.version(WEEKS[0]!, { unit: 'pages' });
  m.goal(WEEKS[0]!, { measure: 'total', period: 'week', target: 20 });
  const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
  seedMetrics(
    [m],
    days.map((d) => loggedOn(d, [m, typed(v, 6)])), // 18, then 24
  );
  const chart = byWeek(m);
  expect(tally(chart).slice(0, 2)).toEqual([
    ['low', 'miss'],
    ['ok', 'hit'],
  ]);
  expect(chart.pts[0]?.statusStr).toBe('! Goal missed');
  expect(cardOf(m)).toBe('Goal met in 1 of 2 weeks');
  expect(seriesSummary(chart, 'week')).toContain('1 of 2 weeks at the goal or better');
});

test('undecided, a required day left unanswered: no goal colour, one of the weeks but not a hit, and why', () => {
  const m = new TestMetric({ name: 'Sleep' });
  const v = m.version(WEEKS[0]!, { unit: 'h', required: 1 });
  m.goal(WEEKS[0]!, { measure: 'average', period: 'week', target: 7 });
  // Every day at 8, but Thursday 3 Dec left unanswered: the week's average could still go either way.
  const log = listDays(WEEKS[0]!, '2026-12-07')
    .filter((d) => d !== '2026-12-03')
    .map((d) => loggedOn(d, [m, typed(v, 8)]));
  seedMetrics([m], log);
  const chart = byWeek(m);
  expect(tally(chart)).toEqual([
    ['ok', 'hit'],
    ['neutral', 'miss'],
    ['neutral', null], // this week, still running
  ]);
  expect(chart.pts[1]?.statusStr).toBe('Undecided: a required day is still unanswered');
  expect(cardOf(m)).toBe('Goal met in 1 of 2 weeks');
  expect(seriesSummary(chart, 'week')).toContain('1 of 2 weeks at the goal or better');
});

test('open, or nothing to judge (a first week not met): no goal colour, and not counted', () => {
  // From Wednesday 25 Nov: that week, at 6, is cut short and not met, so it is not judged.
  const m = new TestMetric({ name: 'Diet' });
  const v = m.version('2026-11-25', { min: 0, max: 10 });
  m.goal('2026-11-25', { measure: 'average', period: 'week', target: 7 });
  const log = listDays('2026-11-25', '2026-12-07').map((d) => loggedOn(d, [m, typed(v, d < '2026-11-30' ? 6 : 8)]));
  seedMetrics([m], log);
  const chart = byWeek(m);
  expect(tally(chart)).toEqual([
    ['neutral', null], // nothing to judge
    ['ok', 'hit'],
    ['neutral', null], // open: this week, at 8 so far
  ]);
  expect(chart.pts.map((p) => p.statusStr)).toEqual(['', '✓ Goal met', 'In progress']);
  expect(cardOf(m)).toBe('Goal met in 1 of 1 week');
  expect(seriesSummary(chart, 'week')).toContain('1 of 1 week at the goal or better');
});

test('a goal that counts days: no daily line on the week chart, the days in its tooltip; the day chart keeps it', () => {
  // "7.5 h or more on at least 5 days a week".
  const m = new TestMetric({ name: 'Sleep' });
  const v = m.version(WEEKS[0]!, { unit: 'h' });
  m.goal(WEEKS[0]!, { target: 7.5, days_count: 5, days_limit: 'at_least', period: 'week' });
  // Week 1: five nights of 8 and two of 6 (an average of 7.43, under 7.5); week 2: four of 8 and three of 7 (7.57).
  const hours = [8, 8, 8, 8, 8, 6, 6, 8, 8, 8, 8, 7, 7, 7];
  seedMetrics(
    [m],
    listDays(WEEKS[0]!, '2026-12-06').map((d, i) => loggedOn(d, [m, typed(v, hours[i]!)])),
  );
  const chart = byWeek(m);
  expect(chart.pts.map((p) => p.line)).toEqual([null, null, null]);
  expect(tally(chart).slice(0, 2)).toEqual([
    ['ok', 'hit'],
    ['low', 'miss'],
  ]);
  expect(chart.pts[0]?.extra).toContain('5 of 5 days at 7.5 h or more');
  expect(chart.pts[1]?.extra).toContain('4 of 5 days at 7.5 h or more');
  expect(cardOf(m)).toBe('Goal met in 1 of 2 weeks');
  expect(seriesSummary(chart, 'week')).toContain('1 of 2 weeks at the goal or better');
  expect(legendItems([chart], 'week').map((x) => x.text)).toContain('✓ Goal met');
  // Day by day, each night against 7.5 h.
  const days = chartSeries(shownOf(m.def, TODAY)!, bucketsOf(WEEKS[0]!, '2026-11-29', 'day'), 'day');
  expect(days.pts[0]?.line).toEqual({ goal: 7.5, high: null, ideal: null, lower: false });
});

test('a mood metric over five weeks gets a trend line and marks the timeline’s events', () => {
  const buckets = bucketsOf('2026-11-02', '2026-12-07', 'day');
  const happy = chartSeries(shown('happy'), buckets, 'day');
  expect(happy.trend?.some((v) => v !== null)).toBe(true);
  const moved = happy.pts[18]!; // 20 November
  expect(moved.mark).toBe(true);
  expect(moved.extra).toContain('◆ Moved house');
  expect(chartSeries(shown('sleep'), buckets, 'day').pts.some((p) => p.mark)).toBe(false); // Body: no markers
});

test('a level named only with an emoji: the tooltip, the card’s count and the table say it as it is', () => {
  seedStore({ ...statsLog(), define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
  const day = chartSeries(shown('anger'), bucketsOf('2026-12-07', '2026-12-07', 'day'), 'day');
  expect(day.pts[0]?.valueStr).toBe('😠');
  expect(loggedCell(shown('anger'), '2026-12-07')).toEqual({ cls: 'yes', text: '😠', name: true });
  // The Stats card's count of each level: "2 🙂 · 1 😠 · 0 🤬".
  expect(statOf(shown('anger'), '2026-11-02', '2026-12-07').sub).toMatch(/^\d+ 🙂 · \d+ 😠 · \d+ 🤬$/);
});

test('a week of yes/no habits: its days, its goal and ideal lines, and the days that count', () => {
  const gym = chartSeries(shown('gym'), bucketsOf('2026-11-30', '2026-12-06', 'week'), 'week');
  expect(gym.pts[0]?.valueStr).toBe('2 days / week');
  expect(gym.pts[0]?.status).toBe('ok'); // 2 days, the ideal is 3
  expect(gym.pts[0]?.extra).toEqual(['goal 2 days / week or more · ideal 3 days / week', '7 of 7 days counted']);
  expect(legendItems([gym], 'week').map((x) => x.text)).toEqual([
    '★ Ideal',
    '✓ Goal met',
    '! Goal missed',
    'Rates count the days with a value: logged, or a default once the day is over.',
  ]);
});

test('the chart starts on the metric’s first day, and is empty when nothing counts', () => {
  const chart = overTime('2026-10-01', TODAY, [shown('sleep')], null);
  expect(chart?.start).toBe('2026-11-01');
  expect(chart?.gran).toBe('week');
  expect(overTime('2026-10-01', TODAY, [shown('screen')], null)).toBeNull();
});

test('a card’s figure, its change against the period before, and its small trend', () => {
  expect(splitMain(shown('gym'), '12 of 31 days')).toEqual(['12', 'of 31 days']);
  expect(splitMain(shown('screen'), '3 h 45 min')).toEqual(['3 h 45 min', '']);
  const sleep = shown('sleep');
  const s = statOf(sleep, '2026-12-07', TODAY);
  expect(deltaOf(sleep, s, previousRange('week', '2026-12-07', TODAY))).toEqual({
    text: '▲ +0.5 h',
    against: ' vs same days last week',
  });
  expect(deltaOf(sleep, s, null)).toBeNull();
  expect(sparkOf(shown('gym'), '2026-12-07', TODAY, 'day')).toEqual({
    kind: 'dots',
    points: [
      { v: 1, tip: '7 Dec: done' },
      { v: undefined, tip: '8 Dec: not logged' },
    ],
  });
  expect(sparkOf(shown('anger'), '2026-12-06', '2026-12-07', 'day')?.points).toEqual([
    { v: 0, tip: '6 Dec: None' },
    { v: 1, tip: '7 Dec: Moderate' },
  ]);
  expect(sparkOf(shown('happy'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('line');
  expect(sparkOf(shown('coffee'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('cols');
  expect(sparkOf(shown('screen'), '2026-11-02', '2026-12-07', 'week')).toBeNull();
});

test('by weekday: the share of days done, shaded within the row, and the weekday that stands out', () => {
  const w = weekdays('2026-11-02', '2026-12-07')!;
  expect(w.order).toEqual([0, 1, 2, 3, 4, 5, 6]);
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.s.key === metricId('gym'))!;
  expect(gym.cells.map((c) => c.text)).toEqual(['100%', '0%', '0%', '100%', '0%', '0%', '0%']);
  expect(gym.cells[0]).toMatchObject({ shade: 1, title: 'Gym on Mondays: 100% on average over 6 days' });
  expect(gym.cells[1]?.shade).toBe(0);
  expect(w.notes.find((n) => n.s.key === metricId('gym'))?.text).toBe(
    'has been most common on Mondays so far: 100% against 31% overall (6 Mondays).',
  );
  expect(w.hint).toBe(
    "Darker cells are that metric's higher weekdays; yes/no habits show the share of days done. Click a name to chart it.",
  );
  expect(weekdays(TODAY, TODAY)).toBeNull();
});

test('weeks start on the weekStart setting: in the chart’s week bars and the order of By weekday', () => {
  const keys = (from: string, to: string) => bucketsOf(from, to, 'week').map((b) => b.key);
  expect(keys('2026-12-05', TODAY)).toEqual(['2026-11-30', '2026-12-07']); // Sat, Sun | Mon, Tue
  setWeekStart('sunday');
  expect(keys('2026-12-05', TODAY)).toEqual(['2026-11-29', '2026-12-06']); // Sat | Sun, Mon, Tue
  expect(bucketsOf('2026-12-05', TODAY, 'week', 'monday').map((b) => b.key)).toEqual(['2026-11-30', '2026-12-07']);
  const w = weekdays('2026-11-02', '2026-12-07')!;
  expect(w.order).toEqual([6, 0, 1, 2, 3, 4, 5]);
  // cells stay by weekday (0 = Monday); only the order they are shown in changes
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.s.key === metricId('gym'))!;
  expect(gym.cells[0]?.title).toBe('Gym on Mondays: 100% on average over 6 days');
});

test('a month cell: not tracked yet, or the month’s value with how its goal did in the weeks it touches', () => {
  const [oct, nov] = bucketsOf('2026-10-01', '2026-11-30', 'month');
  const cell = (key: string, b = nov!) => {
    const s = shown(key);
    const start = startIn(s.def, '2026-10-01', '2026-11-30');
    return monthCell(s, b, start ? dayValues(s, start, '2026-11-30') : null);
  };
  expect(cell('screen', oct)).toEqual({
    kind: 'notyet',
    title: 'Screen time was not tracked yet in October 2026',
  });
  // Mondays and Thursdays: 2 days in each full week, the goal; 1 November, a Sunday, was left unanswered.
  expect(cell('gym')).toEqual({
    kind: 'value',
    status: 'ok',
    text: '✓ 2.2',
    title: 'Gym, November 2026: 2.2 days / week · Goal met in 5 of 5 weeks · ideal in 0 · 29 of 30 days counted',
  });
});

test('a day in Everything logged: ✓ for yes, the level’s name, the number; – for no and a default, · for blank', () => {
  expect(loggedCell(shown('gym'), '2026-12-07')).toEqual({ cls: 'yes', text: '✓' });
  expect(loggedCell(shown('gym'), '2026-12-06')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(shown('gym'), TODAY)).toEqual({ cls: 'none', text: '·' });
  expect(loggedCell(shown('coffee'), '2026-11-01')).toEqual({ cls: 'none', text: '–' }); // its default 0
  expect(loggedCell(shown('anger'), '2026-12-07')).toEqual({ cls: 'yes', text: 'Moderate', name: true }); // the user's
  expect(loggedCell(shown('anger'), '2026-12-06')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(shown('screen'), '2026-12-07')).toEqual({ cls: 'none', text: '·' });
  expect(loggedCell(shown('sleep'), '2026-12-07')).toEqual({ cls: '', text: '8' });
  seedStore({ log: [logged('2026-12-07', { screen: 3.75 })] });
  expect(loggedCell(shown('screen'), '2026-12-07')).toEqual({ cls: '', text: '3:45' });
});
