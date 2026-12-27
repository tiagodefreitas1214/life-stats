// The number the main chart is about: large, with what it is, the change against the period before, and how the goal
// did, never said twice.
import { beforeEach, describe, expect, test } from 'vitest';
import type { Day } from '../model/types';
import { shownOf, statusIcon, statusWord, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { statsLog } from './fixtures';
import { headlineOf } from './headline';
import { previousRange, shownRange, type RangeAt, type RangeShown } from './range';

const TODAY = '2026-12-08'; // a Tuesday
const START = '2026-11-01';
const range = (at: Partial<RangeAt>): RangeShown =>
  shownRange({ range: 'month', at: '', from: '', to: '', ...at }, TODAY, START)!;
const THIS_MONTH = range({});
const NOVEMBER = range({ at: '2026-11-01' });

const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const head = (s: Shown, r: RangeShown, start: Day | null = START) => headlineOf(s, r, previousRange(r, TODAY, start));

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

describe('the number', () => {
  test('an average says how many days it is over; a total, its rate; days done, of how many', () => {
    expect(head(shown('happy'), NOVEMBER)).toMatchObject({
      figure: '6.45',
      rest: '/ 10',
      about: 'November 2026 · a day on average, over 29 days',
    });
    const coffee = head(shown('coffee'), NOVEMBER);
    expect([coffee.figure, coffee.rest]).toEqual(['58', 'cups']);
    expect(coffee.about).toMatch(/^November 2026 · in total, /);
    const gym = head(shown('gym'), NOVEMBER);
    expect([gym.figure, gym.rest]).toEqual(['9', 'of 29 days']);
    // Its streak is with the records on a card, and beside the chart where there are none.
    expect(gym.sub).toBe('');
    expect(gym.about).toContain('best streak 5 weeks');
  });

  test('the change is against the same days while a range still runs, and is not there for all time', () => {
    expect(head(shown('sleep'), THIS_MONTH).change?.against).toBe(' vs the same days last month');
    expect(head(shown('sleep'), NOVEMBER).change).toBeNull(); // October is before the data
    expect(head(shown('sleep'), range({ range: 'all' })).change).toBeNull();
  });

  test('nothing in the range is said, with no number made up', () => {
    seedStore({ ...statsLog([]) });
    const h = head(shown('sleep'), THIS_MONTH);
    expect(h.figure + ' ' + h.rest).toMatch(/^(–|—|Nothing logged)/);
    expect(h.change).toBeNull();
  });
});

describe('the goal', () => {
  /** "At least 2 a day", with these values from Monday 23 November. */
  const metric = (goal: Parameters<TestMetric['goal']>[1], values: number[]) => {
    const m = new TestMetric({ name: 'Water', summary: 'total' });
    const v = m.version('2026-11-23', { unit: 'L' });
    m.goal('2026-11-23', goal);
    seedMetrics(
      [m],
      values.map((x, i) => loggedOn(addDays('2026-11-23', i), [m, typed(v, x)])),
    );
    return shownOf(m.def, TODAY)!;
  };
  const twoWeeks = range({ range: 'custom', from: '2026-11-23', to: '2026-12-06' });
  const oneWeek = range({ range: 'custom', from: '2026-11-23', to: '2026-11-29' });

  test('in words, how it went, and its sign: the word is said once', () => {
    const weekly = { measure: 'total', period: 'week', target: 10 } as const;
    const met = head(metric(weekly, Array(14).fill(2)), twoWeeks).goal!;
    expect(met).toMatchObject({ text: 'Goal: 10 L or more a week', said: false });
    expect(met.how).toBe('28 of 20 L');
    expect(met.mark).toEqual({ status: 'ok', open: false, side: 'below' });
    expect(head(metric(weekly, Array(14).fill(2)), oneWeek).goal).toMatchObject({ how: 'Goal met in 1 of 1 week', said: true }); // prettier-ignore
    // Below it, the sign's word isn't in the text, so both are said.
    const short = head(metric(weekly, Array(14).fill(1)), twoWeeks).goal!;
    expect(short).toMatchObject({ how: '14 of 20 L', said: false });
    expect(short.mark!.status).toBe('low');
  });

  test('two picked dates say their total and its average a day, as their goal is for so many days', () => {
    const weekly = { measure: 'total', period: 'week', target: 5, ideal: 8 } as const;
    const s = metric(weekly, Array(16).fill(1.5));
    const h = head(s, twoWeeks);
    expect([h.figure, h.rest, h.sub]).toEqual(['21', 'L', 'in total, 1.5 L per day on average']);
    expect(h.goal!.how).toBe('21 of 10 L · ideal 16 L');
    // A month says it by week, as its goal does.
    expect(head(s, NOVEMBER).sub).toBe('in total, 10.5 L per week on average');
  });

  test('without a goal there is none, and one that can’t be told has no sign', () => {
    expect(head(shown('happy'), NOVEMBER)).toMatchObject({ goal: null, ring: null });
    const monthly = metric({ measure: 'total', period: 'month', target: 1000 }, Array(8).fill(2));
    const h = head(monthly, range({ range: 'custom', from: '2026-11-24', to: '2026-11-29' })).goal!;
    expect(h.mark).toBeNull();
  });
});

describe('"none at all"', () => {
  /** Smoke-free from 23 November, but for these days. */
  const smoke = (slips: string[], strict: 0 | 1 = 0) => {
    const m = new TestMetric({ name: 'Smoke', better: 'lower' });
    const v = m.version('2026-11-23', { type: 'bool', required: 1 });
    m.goal('2026-11-23', { direction: 'none', strict });
    seedMetrics(
      [m],
      listDays('2026-11-23', TODAY).map((d) => loggedOn(d, [m, typed(v, slips.includes(d) ? 1 : 0)])),
    );
    return shownOf(m.def, TODAY)!;
  };

  test('up to today: the days since the last slip, or since it began, with the slips of the range', () => {
    const one = head(smoke(['2026-12-02']), THIS_MONTH);
    expect([one.figure, one.rest]).toEqual(['6 days', 'since the last slip']);
    expect(one.about).toMatch(/^December 2026 · 1 slip · best \d+ days$/);
    expect(one.change).toBeNull();
    // The slips are under the number already: the goal says only what it is.
    expect(one.goal).toMatchObject({ how: '' });
    const none = head(smoke([]), THIS_MONTH);
    expect([none.figure, none.rest]).toEqual(['16 days', 'without a slip']);
    expect(none.about).toContain('No slips');
  });

  test('a range that is over says its slips, not how long ago they were', () => {
    const s = smoke(['2026-11-25', '2026-11-26', '2026-12-02']);
    expect(head(s, NOVEMBER)).toMatchObject({ figure: '2', rest: 'slips', about: 'November 2026' });
    expect(head(smoke(['2026-12-02']), NOVEMBER)).toMatchObject({ figure: 'No slips', rest: '' });
  });

  test('the slips that broke it are said once, by the goal, with the sign of too much', () => {
    const h = head(smoke(['2026-12-02', '2026-12-04']), THIS_MONTH);
    expect(h.goal).toMatchObject({ how: '2 slips', said: true, mark: { status: 'low', side: 'slip' } });
    expect(statusIcon(h.goal!.mark!.status, false, h.goal!.mark!.side)).toBe('circle-exclamation-point');
    expect(h.sub).toMatch(/^best \d+ days$/);
    // Of a month that is over they are its number already.
    const over = head(smoke(['2026-11-25', '2026-11-26']), NOVEMBER);
    expect([over.figure, over.rest, over.goal!.how]).toEqual(['2', 'slips', '']);
    expect(statusWord(over.goal!.mark!.status, false, over.goal!.mark!.side)).toBe('Goal not met');
  });
});
