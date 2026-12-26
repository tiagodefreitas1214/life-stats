// What one day, week or month of the main chart says: its value, how its goal went, why it has none, and the
// Timeline. A week's result is always the goal's own, whatever the line shows.
import { beforeEach, describe, expect, test } from 'vitest';
import { readingOn } from '../data';
import { shownOf, statOf, statusWord, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, defOf, logged, seedMetrics, seedStore, versionOf, wordlessLevels } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { between, statsDays, statsLog } from './fixtures';
import { blankReason, dayPlace, placeRead, spoken, type PlaceRead } from './read';
import { mainSeries, type LineSeries } from './series';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const word = (m: { status: Parameters<typeof statusWord>[0]; open: boolean; side: 'below' | 'over' | 'off' }) =>
  statusWord(m.status, m.open, m.side);

/** A place's words: its value and result, then each line with its own. */
const say = (p: PlaceRead) =>
  p.metrics.map((m) => [
    m.value.text + (m.mark ? ' | ' + word(m.mark) : ''),
    ...m.lines.map((l) => l.text + (l.mark ? ' | ' + word(l.mark) : '')),
  ]);
const day = (key: string, d: string) => say(dayPlace([shown(key)], d))[0];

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

describe('one day', () => {
  test('a yes or no by the week says the answer, and how that week goes', () => {
    expect(day('gym', '2026-12-03')).toEqual(['Done', 'That week: 2 days | Goal met']);
    expect(day('gym', '2026-12-04')).toEqual(['Not done', 'That week: 2 days | Goal met']);
    expect(day('gym', '2026-12-07')).toEqual(['Done', 'That week: 1 day | In progress']);
  });

  test('a daily goal judges the day itself, with the word for its own side', () => {
    const m = new TestMetric({ name: 'Coffee', summary: 'total' });
    const v = m.version('2026-12-01', { unit: 'cups' });
    m.goal('2026-12-01', { direction: 'at_most', target: 2 });
    seedMetrics([m], [loggedOn('2026-12-01', [m, typed(v, 2)]), loggedOn('2026-12-02', [m, typed(v, 3)])]);
    const s = shownOf(m.def, TODAY)!;
    expect(say(dayPlace([s], '2026-12-01'))).toEqual([['2 cups | Goal met']]);
    expect(say(dayPlace([s], '2026-12-02'))).toEqual([['3 cups | Past the limit']]);
  });

  test('without a goal, what its week comes to; under "none at all", a slip is said and nothing else', () => {
    const free = new TestMetric({ name: 'Walks', summary: 'total' });
    const v = free.version('2026-11-30', { unit: 'km' });
    const quit = new TestMetric({ name: 'Smoke' });
    const q = quit.version('2026-11-30', { type: 'bool' });
    quit.goal('2026-11-30', { direction: 'none' });
    seedMetrics(
      [free, quit],
      [
        loggedOn('2026-11-30', [free, typed(v, 4)], [quit, typed(q, 0)]),
        loggedOn('2026-12-02', [free, typed(v, 6.5)], [quit, typed(q, 1)]),
      ],
    );
    const at = (m: TestMetric, d: string) => say(dayPlace([shownOf(m.def, TODAY)!], d))[0];
    expect(at(free, '2026-12-02')).toEqual(['6.5 km', 'That week: 10.5 km']);
    expect(at(quit, '2026-11-30')).toEqual(['Not done']);
    expect(at(quit, '2026-12-02')).toEqual(['Done', '1 slip']);
  });

  test('a level is said by its own name, an emoji too', () => {
    seedStore({ ...statsLog(), define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
    expect(dayPlace([shown('anger')], '2026-12-07').metrics[0]!.value).toEqual({ text: '😠', user: true });
  });

  test('it opens in the Log, unless it hasn’t come; and says what the Timeline has, where its category shows it', () => {
    expect(dayPlace([shown('happy')], '2026-11-20')).toMatchObject({ day: '2026-11-20', events: ['Moved house'] });
    expect(dayPlace([shown('sleep')], '2026-11-20').events).toEqual([]); // Body: no markers
    expect(dayPlace([shown('happy')], '2026-12-09').day).toBeNull();
  });
});

// ------------------------------------------------------------ a week that is the goal's own period

/** The two full weeks before TODAY's (23 Nov and 30 Nov), and TODAY's own. */
const WEEKS = ['2026-11-23', '2026-11-30', '2026-12-07'];
const byWeek = (m: TestMetric) => {
  const chart = mainSeries(between(WEEKS[0]!, TODAY), [shownOf(m.def, TODAY)!], 'week')!;
  return WEEKS.map((_, i) => say(placeRead(chart, i))[0]!);
};

describe('one week', () => {
  test('met, and met with the ideal, as the goal judged it, whatever the line says', () => {
    // "At most 10 a week, ideal 6", typed on two days of each: the weekly rate (5 ÷ 2 × 7) is over the line.
    const m = new TestMetric({ name: 'Spend', summary: 'total' });
    const v = m.version(WEEKS[0]!, { unit: '€' });
    m.goal(WEEKS[0]!, { measure: 'total', direction: 'at_most', period: 'week', target: 10, ideal: 6 });
    const amounts = { '2026-11-23': 2.5, '2026-11-25': 2.5, '2026-11-30': 4, '2026-12-02': 4 };
    seedMetrics(
      [m],
      Object.entries(amounts).map(([d, x]) => loggedOn(d, [m, typed(v, x)])),
    );
    const weeks = byWeek(m);
    expect(weeks[0]![0]).toMatch(/\| Ideal$/);
    expect(weeks[1]![0]).toMatch(/\| Goal met$/);
    expect(weeks[0]).toContain('limit 10 € · ideal 6 €');
    expect(weeks[2]![0]).toBe('Nothing logged | In progress');
  });

  test('not reached, with what it came to, though its rate is over the line', () => {
    // "At least 20 a week", typed on three days: 18 in all, a rate of 42 a week.
    const m = new TestMetric({ name: 'Pages', summary: 'total' });
    const v = m.version(WEEKS[0]!, { unit: 'pages' });
    m.goal(WEEKS[0]!, { measure: 'total', period: 'week', target: 20 });
    const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
    seedMetrics(
      [m],
      days.map((d) => loggedOn(d, [m, typed(v, 6)])), // 18, then 24
    );
    expect(byWeek(m).map((w) => w[0]!.split(' | ')[1])).toEqual(['Not reached', 'Goal met', 'In progress']);
  });

  test('undecided, a required day left unanswered: no result, and why', () => {
    const m = new TestMetric({ name: 'Sleep' });
    const v = m.version(WEEKS[0]!, { unit: 'h', required: 1 });
    m.goal(WEEKS[0]!, { measure: 'average', period: 'week', target: 7 });
    // Every day at 8, but Thursday 3 Dec left unanswered: the week's average could still go either way.
    const log = listDays(WEEKS[0]!, '2026-12-07')
      .filter((d) => d !== '2026-12-03')
      .map((d) => loggedOn(d, [m, typed(v, 8)]));
    seedMetrics([m], log);
    const weeks = byWeek(m);
    expect(weeks[0]![0]).toBe('8 h | Goal met');
    expect(weeks[1]).toContain('Undecided: a required day is still unanswered');
    expect(weeks[1]![0]).toBe('8 h');
    expect(weeks[2]![0]).toBe('8 h | In progress');
  });

  test('a goal that counts days says how many, and draws no line of its own on the averages', () => {
    // "7.5 h or more on at least 5 days a week": five nights of 8 and two of 6, then four of 8 and three of 7.
    const m = new TestMetric({ name: 'Sleep' });
    const v = m.version(WEEKS[0]!, { unit: 'h' });
    m.goal(WEEKS[0]!, { target: 7.5, days_count: 5, days_limit: 'at_least', period: 'week' });
    const hours = [8, 8, 8, 8, 8, 6, 6, 8, 8, 8, 8, 7, 7, 7];
    seedMetrics(
      [m],
      listDays(WEEKS[0]!, '2026-12-06').map((d, i) => loggedOn(d, [m, typed(v, hours[i]!)])),
    );
    const weeks = byWeek(m);
    expect(weeks[0]).toContain('5 of 5 days at 7.5 h or more');
    expect(weeks[1]).toContain('4 of 5 days at 7.5 h or more');
    expect(weeks.slice(0, 2).map((w) => w[0]!.split(' | ')[1])).toEqual(['Goal met', 'Not reached']);
    expect(weeks[0]).toContain('lowest 6 · highest 8');
    const chart = mainSeries(between(WEEKS[0]!, TODAY), [shownOf(m.def, TODAY)!], 'week') as LineSeries;
    expect(chart.list[0]!.goals).toEqual([null, null, null]);
    const daily = mainSeries(between(WEEKS[0]!, TODAY), [shownOf(m.def, TODAY)!], 'day') as LineSeries;
    expect(daily.list[0]!.goals[0]).toEqual({ goal: 7.5, high: null, ideal: null, lower: false });
  });

  test('a yes or no: its days, and the goal and the ideal it is read against', () => {
    const chart = mainSeries(between('2026-11-30', '2026-12-06'), [shown('gym')], 'week')!; // one week alone has only days
    expect(chart.gran).toBe('day');
    const weeks = mainSeries(between('2026-11-23', TODAY), [shown('gym')], 'week')!;
    expect(say(placeRead(weeks, 1))[0]).toEqual(['2 days | Goal met', 'goal 2 days · ideal 3 days']);
    expect(placeRead(weeks, 1)).toMatchObject({ title: '1st week of December', dates: '30 Nov – 6 Dec', day: null });
  });
});

test('two metrics are each said by name, and a screen reader hears one sentence', () => {
  const chart = mainSeries(between('2026-11-09', TODAY), [shown('sleep'), shown('gym')], null)!;
  const place = placeRead(chart, 3); // Thursday 12 November
  expect(spoken(place, word)).toMatch(/^Thursday 12 November\. Sleep: \d h.*\. Gym: Done\. Last 7 days: 2 days/);
});
