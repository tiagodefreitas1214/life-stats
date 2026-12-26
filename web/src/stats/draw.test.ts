// The main chart's legend and the numbers it hands to the line: only the marks that are on it, in the metric's own words.
import { beforeEach, describe, expect, test } from 'vitest';
import type { Day } from '../model/types';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, picked, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { calendarOf } from './calendar';
import {
  amountInput,
  amountLegend,
  amountUnit,
  axisWords,
  dotLegend,
  lineInput,
  lineLegend,
  type LegendItem,
} from './draw';
import { between, statsLog } from './fixtures';
import { mainSeries, type AmountSeries, type LineSeries } from './series';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const of = (m: TestMetric): Shown => shownOf(m.def, TODAY)!;
const texts = (items: LegendItem[]) => items.map((i) => i.text);

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

/** A number from Monday 23 November, one value a day. */
function daily(goal: Parameters<TestMetric['goal']>[1] | null, version: Parameters<TestMetric['version']>[1] = {}) {
  const m = new TestMetric({ name: 'Weight' });
  const v = m.version('2026-11-23', { unit: 'kg', ...version });
  if (goal) m.goal('2026-11-23', goal);
  seedMetrics(
    [m],
    listDays('2026-11-23', TODAY).map((d, i) => loggedOn(d, [m, typed(v, 70 + (i % 3))])),
  );
  return of(m);
}
const chart = (list: Shown[], from: Day, gran: 'day' | 'week' | 'month' = 'day') =>
  mainSeries(between(from, TODAY), list, gran) as LineSeries;
const capsules = (s: Shown, from: Day, gran: 'day' | 'week' = 'day') =>
  mainSeries(between(from, TODAY), [s], gran) as AmountSeries;

describe('what the line’s marks mean', () => {
  test('each kind of goal in its own two words, and the ideal only with one', () => {
    const say = (goal: Parameters<TestMetric['goal']>[1]) =>
      texts(lineLegend(chart([daily(goal)], '2026-12-07'), false)).slice(1); // after the line's own name
    expect(say({ target: 71 })).toEqual(['Below the goal', 'Goal met']);
    expect(say({ target: 71, ideal: 72 })).toEqual(['Below the goal', 'Goal met', 'Ideal']);
    expect(say({ direction: 'at_most', target: 71 })).toEqual(['Past the limit', 'Within the limit']);
    expect(say({ direction: 'between', target: 70, target_high: 71 })).toEqual(['Outside', 'Inside']);
  });

  test('first what the line is and what is behind it, larger; then the events of the Timeline', () => {
    const s = daily(null);
    const say = (from: Day, gran: 'day' | 'week' | 'month' = 'day', events = false) =>
      lineLegend(chart([s], from, gran), events).map((i) => [i.text, i.swatch.kind, !!i.lead]);
    expect(say('2026-12-07')).toEqual([['Each day', 'line', true]]); // too few for an average
    expect(say('2026-11-23', 'day', true)).toEqual([
      ['7-day average', 'line', true],
      ['Each day', 'shape', true],
      ['From your Timeline', 'event', false],
    ]);
    const spread = ['From the lowest to the highest day', 'spread', true];
    expect(say('2026-11-23', 'week')).toEqual([['Average of each week', 'line', true], spread]);
    expect(say('2026-11-23', 'month')).toEqual([['Average of each month', 'line', true], spread]);
  });

  test('a goal by month: the line has one colour, and the month its own mark', () => {
    const s = daily({ measure: 'average', period: 'month', target: 71 });
    const main = chart([s], '2026-11-23');
    expect(texts(lineLegend(main, false))).toEqual(['7-day average', 'Each day', 'The month’s average']);
    expect(lineInput(main.list[0]!, true).zoned).toBe(false);
  });

  test('two metrics are named, in the colours of their lines, with no word of either goal', () => {
    const main = chart([shown('sleep'), shown('gym')], '2026-11-16');
    expect(lineLegend(main, false)).toEqual([
      { text: 'Sleep', user: true, swatch: { kind: 'line', tone: 'main' } },
      { text: 'Gym', user: true, swatch: { kind: 'line', tone: 'compared' } },
    ]);
    expect(main.list.map((x) => axisWords(x, false, 800))).toEqual(['Sleep, hours', 'Gym, days done a week']);
  });
});

test('over an axis, a long name is cut to its half of the chart, and left out where there is no room', () => {
  const m = new TestMetric({ name: 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte' });
  const v = m.version('2026-11-23', { unit: 'h' });
  seedMetrics([m], [loggedOn('2026-12-01', [m, typed(v, 2)])]);
  const x = chart([of(m), of(m)], '2026-11-23').list[0]!;
  expect(axisWords(x, true, 300)).toBe('hours'); // alone, its name is already over the chart
  for (const [width, text] of [
    [800, 1],
    [300, 1],
    [300, 1.15],
  ] as const) {
    const said = axisWords(x, false, width, text);
    expect(said).toMatch(/^Donau[^ ]*…, hours$/);
    expect(said.length * 6.7 * text).toBeLessThanOrEqual(width / 2);
  }
  expect(axisWords(x, false, 120)).toBe('hours');
});

describe('the numbers of the line', () => {
  test('a rating keeps its own ends; beside another, an amount starts at 0 and days in a week are 7 at most', () => {
    const input = (key: string) => lineInput(chart([shown(key), shown('sleep')], '2026-11-16', 'week').list[0]!, false);
    expect(input('happy')).toMatchObject({ min: 0, max: 10, zero: false });
    expect(input('coffee')).toMatchObject({ min: 0, max: null, zero: true });
    expect(input('gym')).toMatchObject({ min: 0, max: 7, zero: true });
    expect(input('sleep')).toMatchObject({ min: 0, zero: false }); // it starts near its values, and never below 0
  });

  test('a week or a month with nothing measured has no lowest day, and never a 0', () => {
    const m = new TestMetric({ name: 'Weight' });
    const v = m.version('2026-11-02', { unit: 'kg' });
    seedMetrics([m], [loggedOn('2026-11-03', [m, typed(v, 74)]), loggedOn('2026-11-18', [m, typed(v, 73)])]);
    const { spread } = lineInput(chart([of(m)], '2026-11-02', 'week').list[0]!, true);
    expect(spread!.slice(0, 3)).toEqual([{ lo: 74, hi: 74 }, null, { lo: 73, hi: 73 }]);
  });

  test('the words of its goal, in the metric’s own numbers', () => {
    const hours = daily({ target: 7.25, ideal: 7.5 }, { unit: 'h', time_format: 'hm' });
    expect(lineInput(chart([hours], '2026-12-07').list[0]!, true).labels).toEqual({
      goal: 'goal 7:15',
      high: '',
      ideal: 'ideal 7:30',
    });
    const between = daily({ direction: 'between', target: 70, target_high: 71 });
    expect(lineInput(chart([between], '2026-12-07').list[0]!, true).labels).toMatchObject({
      goal: 'from 70',
      high: 'up to 71',
    });
    expect(lineInput(chart([daily(null)], '2026-12-07').list[0]!, true).labels.goal).toBe('');
  });
});

describe('what the capsules mean, and their numbers', () => {
  /** Cups a day since Monday 23 November: 0, 1, 2 and again. */
  const cups = (goal: Parameters<TestMetric['goal']>[1] | null, unit: string | null = 'cups') => {
    const m = new TestMetric({ name: 'Coffee', summary: 'total' });
    const v = m.version('2026-11-23', { unit });
    if (goal) m.goal('2026-11-23', goal);
    seedMetrics(
      [m],
      listDays('2026-11-23', TODAY).map((d, i) => loggedOn(d, [m, typed(v, i % 3)])),
    );
    return of(m);
  };
  const legend = (goal: Parameters<TestMetric['goal']>[1] | null, marks = { events: false, changes: false }) =>
    amountLegend(capsules(cups(goal), '2026-11-23').amounts!, marks);
  const said = (items: LegendItem[]) => items.filter((i) => i.swatch.kind !== 'zero').map((i) => i.text);

  test('each side of the goal, the strong one last; the ideal’s line only with one', () => {
    expect(said(legend({ target: 1 }))).toEqual(['Below the goal', 'Goal met']);
    expect(said(legend({ target: 1, ideal: 2 }))).toEqual(['Below the goal', 'Goal met', 'Ideal']);
    expect(said(legend({ direction: 'at_most', target: 1 }))).toEqual(['Within the limit', 'Past the limit']);
    expect(said(legend({ direction: 'between', target: 1, target_high: 2 }))).toEqual(['Where you want to be']);
    expect(said(legend(null))).toEqual([]);
    // A goal by week judges no single day: its strong days are only the larger ones, and there is nothing to explain.
    expect(said(legend({ measure: 'total', period: 'week', target: 5 }))).toEqual([]);
  });

  test('a 0 is explained only where there is one, and so are the Timeline’s events', () => {
    expect(texts(legend(null, { events: true, changes: false }))).toEqual([
      'A 0: an empty day has no mark',
      'From your Timeline',
    ]);
    const weeks = capsules(cups(null), '2026-11-23', 'week').amounts!;
    expect(texts(amountLegend(weeks, { events: false, changes: false }))).toEqual([]);
  });

  test('its lines in words, its axis whole where every value is, and what it is measured in', () => {
    const input = (s: Shown, gran: 'day' | 'week' = 'day') => {
      const main = capsules(s, '2026-11-23', gran);
      return amountInput(main, main.amounts!);
    };
    expect(input(cups({ target: 1, ideal: 2 }))).toMatchObject({
      whole: true,
      most: null,
      words: { goal: 'goal 1 cups a day', ideal: 'ideal 2 cups' },
    });
    const units = [cups(null), cups(null, null), cups(null, 'h')].map((s) => amountUnit(s, TODAY));
    expect(units).toEqual(['cups', 'times', 'hours']);
    seedStore(statsLog());
    expect(input(shown('gym'), 'week')).toMatchObject({ most: 7, words: { goal: 'goal 2 days a week' } });
    expect(amountUnit(shown('gym'), TODAY)).toBe('days done');
  });
});

describe('what the dots mean', () => {
  const legend = (s: Shown) => dotLegend(s, calendarOf(s, '2026-12-01', TODAY, '2026-12-31'), TODAY);

  test('the answers in the metric’s own words, marked as the user’s', () => {
    const m = new TestMetric({ name: 'Tidy' });
    const v = m.version('2026-11-30', { type: 'bool', yes_label: 'Tidied', no_label: 'Left it' });
    seedMetrics([m], [loggedOn('2026-12-01', [m, typed(v, 1)]), loggedOn('2026-12-02', [m, typed(v, 0)])]);
    expect(legend(of(m)).map((i) => [i.text, !!i.user])).toEqual([
      ['Tidied', true],
      ['Left it', true],
    ]);
  });

  test('each level from the first, as full as its days, by its name; under "none at all" they are the slips', () => {
    const levels = (goal: boolean, blank: 'default' | 'blank') => {
      const m = new TestMetric({ name: 'Alcohol' });
      const all = ['None', 'Low', 'High'].map((name, i) => m.level(name, { score: i }));
      const v = m.version('2026-11-30', {
        type: 'level',
        when_blank: blank,
        ...(blank === 'default' ? { default_level_id: all[0]!.id } : {}),
      });
      if (goal) m.goal('2026-11-30', { direction: 'none' });
      seedMetrics(
        [m],
        [0, 1, 2].map((l, i) => loggedOn(addDays('2026-12-01', i), [m, picked(v, all[l]!)])),
      );
      return legend(of(m)).map((i) => {
        const { dot, size } = i.swatch as { dot: string; size: number };
        return [i.text, dot, Math.round(size * 100) / 100];
      });
    };
    const each = [
      ['None', 'level', 0],
      ['Low', 'level', 0.41],
      ['High', 'level', 1],
    ];
    expect(levels(false, 'blank')).toEqual(each);
    expect(levels(false, 'default')).toEqual(each); // what a blank day counts as changes no circle
    expect(levels(true, 'default')).toEqual([
      ['A day without', 'clean', 0],
      ['Low', 'slip', 0.41],
      ['High', 'slip', 1],
    ]);
  });

  test('a yes or no under "none at all": the day without, and the slip in its own colour', () => {
    const m = new TestMetric({ name: 'Smoked' });
    const v = m.version('2026-12-01', { type: 'bool' });
    m.goal('2026-12-01', { direction: 'none', target: null });
    seedMetrics([m], [loggedOn('2026-12-02', [m, typed(v, 1)])]);
    expect(legend(of(m)).map((i) => [i.text, i.swatch])).toEqual([
      ['A day without', { kind: 'dot', dot: 'clean', size: 0 }],
      ['1 slip', { kind: 'dot', dot: 'slip', size: 1 }],
    ]);
  });

  test('a goal of "none at all" that ended on the way: its slips have their colour, and the levels theirs', () => {
    const m = new TestMetric({ name: 'Alcohol' });
    const [, some] = ['None', 'Some'].map((name) => m.level(name));
    const v = m.version('2026-11-30', { type: 'level', when_blank: 'default' });
    m.goal('2026-11-30', { direction: 'none', target: null });
    m.goal('2026-12-04', { target: null }); // it ended here
    const days = ['2026-12-01', '2026-12-04'].map((d) => loggedOn(d, [m, picked(v, some!)]));
    seedMetrics([m], days);
    expect(texts(legend(of(m)))).toEqual(['A day without', 'None', 'Some', '1 slip']);
  });

  test('what isn’t in the range isn’t explained', () => {
    expect(texts(legend(shown('gym')))).not.toContain('Skipped');
  });
});
