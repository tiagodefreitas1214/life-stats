// The goal ring: the design's worked examples, one test each, and the edges the rules name. Every goal the creator can
// make, and random ones, are in ring.goals.test.ts.
import { describe, expect, test } from 'vitest';
import type { Day } from '../model/types';
import { ringAt as ring } from '../testing/goals';
import { everyDay, logOf, TestMetric, typed } from '../testing/metric';
import { addDays, eachDay } from './calendar';
import type { MetricDef } from './defs';
import type { DayLog, LoggedValue } from './reading';
import { ringOf, type RingState } from './ring';

type Entries = Record<Day, LoggedValue | DayLog>;

/** The ring of `day` as `today` sees it, from everything logged by then. */
const ringAt = (def: MetricDef, log: ReadonlyMap<Day, DayLog>, day: Day, today = day) =>
  ring(def, log, day, today, START);

/** A metric that began long before the days tested, so every period in them is whole. */
const START = '2026-08-01';
function metric(v: Parameters<TestMetric['version']>[1], g: Parameters<TestMetric['goal']>[1], from = START) {
  const m = new TestMetric();
  const version = m.version(from, v);
  m.goal(from, g);
  return { m, version };
}

// The week of Monday 12 to Sunday 18 October 2026.
const [MON, TUE, WED, THU, FRI, SAT, SUN] = eachDay('2026-10-12', '2026-10-18') as [Day, Day, Day, Day, Day, Day, Day];
const WEEK = [MON, TUE, WED, THU, FRI, SAT, SUN];

/** Each day's state while the week runs, with what is in `values` logged by then (null: nothing that day). */
function states(m: TestMetric, version: Parameters<typeof typed>[0], values: (number | null)[]): (RingState | null)[] {
  return values.map((_, i) => {
    const today = WEEK[i]!;
    const entries: Entries = {};
    values.slice(0, i + 1).forEach((v, j) => {
      if (v !== null) entries[WEEK[j]!] = typed(version, v);
    });
    return ringAt(m.def, logOf(entries), today)!.state;
  });
}

describe('the examples of the design', () => {
  test('5 h of study a week, with an ideal of 8 h, from Monday to Sunday', () => {
    const { m, version } = metric(
      { unit: 'h', decimals: 1, when_blank: 'blank' },
      { measure: 'total', period: 'week', target: 5, ideal: 8 },
    );
    const logged = [1, null, null, null, 2, 2.5, 2.5];
    expect(states(m, version, logged)).toEqual(['going', 'going', 'behind', 'far', 'going', 'met', 'ideal']);
    const entries: Entries = { [MON]: typed(version, 1), [FRI]: typed(version, 2), [SAT]: typed(version, 2.5) };
    const at = (day: Day) => ringAt(m.def, logOf(entries), day)!;
    expect(at(WED)).toMatchObject({ shape: 'fill', value: 1, target: 5, fill: 0.2, closed: false });
    expect(at(FRI)).toMatchObject({ value: 3, fill: 0.6, closed: false, ideal: { fill: 3 / 8, closed: false } });
    expect(at(SAT)).toMatchObject({ value: 5.5, fill: 1, closed: true, ideal: { closed: false } });
    entries[SUN] = typed(version, 2.5);
    expect(at(SUN)).toMatchObject({ value: 8, fill: 1, closed: true, ideal: { fill: 1, closed: true } });
  });

  test('3 days a week with nothing done, and Sunday with 2', () => {
    const { m, version } = metric(
      { type: 'bool' },
      { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
    );
    expect(states(m, version, [null, null, null, null, null, null])).toEqual([
      'going', // Monday
      'going', // Tuesday, 6 days left
      'going', // Wednesday: a whole day is not asked for yet
      'behind', // Thursday, 4 left
      'far', // Friday, it needs all three
      'missed', // Saturday, 2 left
    ]);
    const entries = { [MON]: typed(version, 1), [TUE]: typed(version, 1) };
    const sunday = ringAt(m.def, logOf(entries), SUN)!;
    expect(sunday).toMatchObject({ state: 'behind', value: 2, target: 3, daysLeft: 1, fill: 2 / 3 });
  });

  test('“3 days a week”: one day is enough until Friday, and two from Saturday', () => {
    const { m, version } = metric(
      { type: 'bool' },
      { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
    );
    expect(states(m, version, [1, null, null, null, null, null])).toEqual([
      'going',
      'going',
      'going',
      'going',
      'going',
      'far', // Saturday: 1 done, 2 to do, 2 days left
    ]);
  });

  test('at most 14 coffees a week: the pace counts today, and the ring empties', () => {
    const { m, version } = metric(
      { unit: 'cups', decimals: 0, input: 'increment', increment: 1 },
      { direction: 'at_most', measure: 'total', period: 'week', target: 14 },
    );
    expect(states(m, version, [2, 2, 3, 1, 6, 1])).toEqual(['going', 'going', 'behind', 'going', 'far', 'missed']);
    const over = ringAt(m.def, logOf(everyDay(MON, 6, (_, i) => typed(version, [2, 2, 3, 1, 6, 1][i]!))), SAT)!;
    expect(over).toMatchObject({ shape: 'drain', fill: 0, left: 0, over: 1, closed: false });
    const monday = ringAt(m.def, logOf({ [MON]: typed(version, 2) }), MON)!;
    expect(monday).toMatchObject({ fill: 12 / 14, left: 12, over: null });
  });

  test('the only one allowed, used on Monday, isn’t a warning: none left', () => {
    const { m, version } = metric(
      { type: 'bool' },
      { target: 1, days_count: 1, days_limit: 'at_most', period: 'week' },
    );
    expect(states(m, version, [1, null, null, null, null, null, null]).slice(0, 5)).toEqual(Array(5).fill('going'));
    expect(ringAt(m.def, logOf({ [MON]: typed(version, 1) }), TUE)).toMatchObject({ left: 0, fill: 0, over: null });
    expect(ringAt(m.def, logOf({ [MON]: typed(version, 1), [TUE]: typed(version, 1) }), TUE)).toMatchObject({
      state: 'missed',
      over: 1,
    });
  });

  test('a limit of 0 has a full ring until something is logged', () => {
    const { m, version } = metric({ unit: 'g' }, { direction: 'at_most', measure: 'total', period: 'week', target: 0 });
    expect(ringAt(m.def, new Map(), WED)).toMatchObject({ fill: 1, state: 'going', closed: false });
    expect(ringAt(m.def, logOf({ [TUE]: typed(version, 1) }), WED)).toMatchObject({
      fill: 0,
      state: 'missed',
      over: 1,
    });
  });

  test('2.5 L a day on average: it grows with each day logged, and closes only when the week is over', () => {
    const { m, version } = metric(
      { unit: 'L', decimals: 1, when_blank: 'blank' },
      { measure: 'average', period: 'week', target: 2.5, ideal: 3 },
    );
    const entries = everyDay(MON, 7, () => typed(version, 3));
    const upTo = (day: Day, today = day) =>
      ringAt(m.def, logOf(Object.fromEntries(Object.entries(entries).filter(([d]) => d <= day))), day, today)!;
    expect(upTo(MON)).toMatchObject({ fill: 1 / 7, state: 'going', idealSoFar: true, closed: false });
    expect(upTo(SUN)).toMatchObject({ fill: 1, state: 'going', idealSoFar: true, closed: false });
    expect(upTo(SUN, '2026-10-19')).toMatchObject({ state: 'ideal', closed: true, ideal: { closed: true } });
  });

  test('an average below the goal: finished days decide, and today counts only when it helps', () => {
    const { m, version } = metric(
      { unit: 'L', decimals: 1, when_blank: 'blank' },
      { measure: 'average', period: 'week', target: 2 },
    );
    // Monday can't make anybody late; Tuesday 0.5 so far leaves Monday's 2; Wednesday's 0.5 brings it under.
    expect(states(m, version, [1, null])).toEqual(['going', 'far']);
    expect(states(m, version, [2, 0.5, null])).toEqual(['going', 'going', 'behind']);
    expect(states(m, version, [1, 3])).toEqual(['going', 'going']);
  });

  test('an average with a limit: behind, far behind over by half, not reached when it can’t come back', () => {
    const { m, version } = metric(
      { unit: 'h', decimals: 1, when_blank: 'blank' },
      { direction: 'at_most', measure: 'average', period: 'week', target: 2 },
    );
    // The budget is 14 h: at most 2 h on average can come back while 14 are not used.
    expect(states(m, version, [2.5, 2, 4.5, 3, 2.5])).toEqual(['behind', 'behind', 'far', 'far', 'missed']);
    const wednesday = ringAt(m.def, logOf({ [MON]: typed(version, 1), [WED]: typed(version, 3) }), WED)!;
    // Tuesday, with nothing logged, took its 2 h away: 14 − 1 − 2 − 3 of 14 are left.
    expect(wednesday).toMatchObject({ shape: 'drain', fill: 8 / 14, left: 8, state: 'going' });
  });

  test('a rating from −5 to 5 is never read by its raw number', () => {
    const { m, version } = metric(
      { type: 'scale', min: -5, max: 5, when_blank: 'blank' },
      { measure: 'average', period: 'week', target: 0 },
    );
    // −1 is 80% of the way from −5 to 0; −3 is 40%, half of the pace or less.
    expect(states(m, version, [-1, null])).toEqual(['going', 'behind']);
    expect(states(m, version, [-3, null])).toEqual(['going', 'far']);
    expect(ringAt(m.def, logOf({ [MON]: typed(version, -1) }), TUE)!.fill).toBeCloseTo(0.8 / 7);
    const limit = metric(
      { type: 'scale', min: -5, max: 5, when_blank: 'blank' },
      { direction: 'at_most', measure: 'average', period: 'week', target: -5 },
    );
    // A budget of 0: full until something above the lowest value, and then empty.
    const at = (v: number) => ringAt(limit.m.def, logOf({ [MON]: typed(limit.version, v) }), TUE)!;
    expect(at(-5)).toMatchObject({ fill: 1, state: 'going' });
    expect(at(-4)).toMatchObject({ fill: 0, state: 'missed' });
  });

  test('1 h outdoors every day: a part for each day, and today’s fills', () => {
    const { m, version } = metric(
      { unit: 'h', decimals: 2, when_blank: 'blank' },
      { direction: 'at_least', target: 1, ideal: 2 },
    );
    const log = logOf({
      [MON]: typed(version, 1),
      [TUE]: typed(version, 2),
      [WED]: typed(version, 0.5),
      [FRI]: typed(version, 0.25),
    });
    const friday = ringAt(m.def, log, FRI)!;
    expect(friday.shape).toBe('parts');
    expect(friday.parts.map((p) => [p.state, p.fill])).toEqual([
      ['met', 1],
      ['ideal', 1],
      ['missed', 1],
      [null, 0], // Thursday was left blank
      [null, 0.25],
      [null, 0],
      [null, 0],
    ]);
    expect(friday).toMatchObject({ state: 'going', value: 0.25, target: 1, met: 2, judged: 3, closed: false });
    expect(ringAt(m.def, log, WED, FRI)).toMatchObject({ state: 'missed', value: 0.5 });
    expect(ringAt(m.def, log, THU, FRI)).toMatchObject({ state: null, why: 'empty' });
  });

  test('Monday, Wednesday and Friday: three parts, and “not today” has no sign', () => {
    const { m, version } = metric({ type: 'bool' }, { target: 1, weekdays: 21 });
    const log = logOf({ [MON]: typed(version, 1) });
    expect(ringAt(m.def, log, TUE)).toMatchObject({ state: null, why: 'notAsked', met: 1, judged: 1 });
    const wednesday = ringAt(m.def, log, WED)!;
    expect(wednesday.parts.map((p) => p.day)).toEqual([MON, WED, FRI]);
    expect(wednesday.state).toBe('going');
    const all = logOf({ [MON]: typed(version, 1), [WED]: typed(version, 1), [FRI]: typed(version, 1) });
    expect(ringAt(m.def, all, FRI)).toMatchObject({ state: 'met', closed: true, fill: 1 });
  });

  test('a paused or a skipped day has no part', () => {
    const { m, version } = metric({ type: 'bool' }, { target: 1 });
    m.pause(TUE, WED);
    const log = logOf({ [MON]: typed(version, 1), [THU]: { skipped: true } });
    const friday = ringAt(m.def, log, FRI)!;
    expect(friday.parts.map((p) => p.day)).toEqual([MON, FRI, SAT, SUN]);
    expect(ringAt(m.def, log, WED)).toMatchObject({ state: null, why: 'paused' });
    expect(ringAt(m.def, log, THU)).toMatchObject({ state: null, why: 'skipped' });
  });

  test('a daily limit passed on the first day is not reached, with how much over', () => {
    const { m, version } = metric({ unit: 'h' }, { direction: 'at_most', target: 2 }, SAT);
    const ring = ringAt(m.def, logOf({ [SAT]: typed(version, 3.5) }), SAT)!;
    expect(ring).toMatchObject({ state: 'missed', over: 1.5, left: 0 });
    expect(ring.parts.map((p) => p.day)).toEqual([SAT, SUN]);
  });

  test('70 to 75 kg: a needle over the zone, behind at most, by the last value', () => {
    const { m, version } = metric(
      { unit: 'kg', decimals: 1, when_blank: 'last' },
      { direction: 'between', target: 70, target_high: 75 },
    );
    const at = (value: number, day = MON, today = MON) =>
      ringAt(m.def, logOf({ [MON]: typed(version, value) }), day, today)!;
    expect(at(72.5)).toMatchObject({ shape: 'needle', state: 'met', needle: 0.5, value: 72.5 });
    expect(at(70).needle).toBeCloseTo(1 / 3);
    expect(at(500)).toMatchObject({ state: 'behind', needle: 1, over: 425 });
    expect(at(500, MON, WED)).toMatchObject({ state: 'missed' }); // a day that is over
    expect(at(72, WED, WED)).toMatchObject({ state: 'going', value: 72 });
    expect(at(69, WED, WED)).toMatchObject({ state: 'behind', value: 69 });
    expect(ringAt(m.def, new Map(), WED)).toMatchObject({ state: null, needle: null, value: null });
  });

  test('1,800 to 2,200 kcal added in taps: below the zone at noon is only on its way', () => {
    const { m, version } = metric(
      { unit: 'kcal', input: 'increment', increment: 100 },
      { direction: 'between', target: 1800, target_high: 2200 },
    );
    const at = (value: number) =>
      ringAt(m.def, logOf({ [MON]: typed(version, 500), [TUE]: typed(version, value) }), TUE)!;
    expect(at(600).state).toBe('going');
    expect(at(2000).state).toBe('met');
    expect(at(2500).state).toBe('behind');
    expect(ringAt(m.def, logOf({ [MON]: typed(version, 500) }), TUE)).toMatchObject({ state: 'going', value: null });
  });

  test('none at all: the days since the last time, towards 1, 7, 30, 90 and 365, and never red', () => {
    const { m, version } = metric({ type: 'bool', required: 0 }, { direction: 'none' });
    const log = logOf({ [MON]: typed(version, 1) });
    const after = (days: number) => ringAt(m.def, log, addDays(MON, days))!;
    expect(after(0)).toMatchObject({ state: null, why: 'slip', value: 0, target: 1, fill: 0 });
    expect(after(1)).toMatchObject({ state: 'met', value: 1, target: 1, closed: true });
    expect(after(2)).toMatchObject({ state: 'going', value: 2, target: 7, fill: 2 / 7 });
    expect(after(8)).toMatchObject({ value: 8, target: 30 });
    expect(after(400)).toMatchObject({ value: 400, target: 365, fill: 1, state: 'met' });
    // Never slipped: since the first day.
    expect(ringAt(m.def, new Map(), '2026-08-04')).toMatchObject({ value: 3, target: 7 });
  });

  test('none at all, required: no number over a day nobody answered', () => {
    const { m, version } = metric({ type: 'bool', required: 1 }, { direction: 'none' }, MON);
    expect(ringAt(m.def, logOf({ [MON]: typed(version, 0) }), WED)).toMatchObject({ state: null, why: 'undecided' });
    expect(ringAt(m.def, logOf({ [MON]: typed(version, 0), [TUE]: typed(version, 0) }), WED)!.state).toBe('going');
  });

  test('every 4 days: not done yet, towards the next, due today, late, far behind', () => {
    const { m, version } = metric({ type: 'bool' }, { target: 1, every_days: 4 });
    expect(ringAt(m.def, new Map(), MON)).toMatchObject({ state: null, why: 'notYet', fill: 0, value: null });
    const log = logOf({ [MON]: typed(version, 1) });
    const after = (days: number) => ringAt(m.def, log, addDays(MON, days))!;
    expect(after(0)).toMatchObject({ state: 'met', closed: true, due: FRI });
    expect(after(1)).toMatchObject({ state: 'going', fill: 0.25, due: FRI, late: 0 });
    expect(after(4)).toMatchObject({ state: 'going', fill: 1, closed: false, due: FRI, late: 0 });
    expect(after(5)).toMatchObject({ state: 'behind', due: FRI, late: 1 });
    expect(after(6)).toMatchObject({ state: 'behind', late: 2 }); // half of N, not more
    expect(after(7)).toMatchObject({ state: 'far', late: 3 });
  });

  test('every 4 days: a skipped day moves the due day, as the judgement has it', () => {
    const { m, version } = metric({ type: 'bool' }, { target: 1, every_days: 4 });
    const log = logOf({ [MON]: typed(version, 1), [WED]: { skipped: true } });
    expect(ringAt(m.def, log, FRI)).toMatchObject({ state: 'going', due: SAT, value: 3 });
    expect(ringAt(m.def, log, SUN)).toMatchObject({ state: 'behind', due: SAT, late: 1 });
  });

  test('a goal made on a Saturday never opens with “not reached”: the main colour, until it is met', () => {
    const { m, version } = metric(
      { type: 'bool' },
      { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' },
      SAT,
    );
    const next = addDays(SUN, 1);
    expect(ringAt(m.def, new Map(), SUN)).toMatchObject({ state: null, why: 'first', wholeFrom: next, fill: 0 });
    const both = logOf({ [SAT]: typed(version, 1), [SUN]: typed(version, 1) });
    expect(ringAt(m.def, both, SUN)).toMatchObject({ state: null, why: 'first', fill: 2 / 3 });
    const one = metric({ type: 'bool' }, { target: 1, days_count: 1, days_limit: 'at_least', period: 'week' }, SAT);
    expect(ringAt(one.m.def, logOf({ [SAT]: typed(one.version, 1) }), SAT)!.state).toBe('met');
  });

  test('a pause breaks its week, also one set for the days to come', () => {
    const { m } = metric({ unit: 'km' }, { measure: 'total', period: 'week', target: 20 });
    m.pause(SAT, null);
    expect(ringAt(m.def, new Map(), THU)).toMatchObject({ state: null, why: 'broken', wholeFrom: null });
    m.pauses[0]!.to_day = SUN;
    expect(ringAt(m.def, new Map(), THU)).toMatchObject({ why: 'broken', wholeFrom: addDays(SUN, 1) });
  });

  test('a skipped day asks for nothing, so the pace is lower; a limit is never tighter for it', () => {
    const { m, version } = metric({ unit: 'km', when_blank: 'blank' }, { measure: 'total', period: 'week', target: 7 });
    const skipped = { [MON]: { skipped: true }, [TUE]: { skipped: true } };
    expect(ringAt(m.def, logOf({ [WED]: typed(version, 1) }), THU)!.state).toBe('far');
    expect(ringAt(m.def, logOf({ ...skipped, [WED]: typed(version, 1) }), THU)!.state).toBe('going');
    const limit = metric(
      { unit: 'cups', input: 'increment' },
      { direction: 'at_most', measure: 'total', period: 'week', target: 7 },
    );
    const four = logOf({ ...skipped, [THU]: typed(limit.version, 4) });
    expect(ringAt(limit.m.def, four, THU)!.state).toBe('going');
  });

  test('a goal changed in the middle of the week is the one the week is judged by', () => {
    const { m, version } = metric({ unit: 'km' }, { measure: 'total', period: 'week', target: 20 });
    m.goal(WED, { measure: 'total', period: 'week', target: 10 });
    const log = logOf({ [MON]: typed(version, 10) });
    expect(ringAt(m.def, log, MON, THU)).toMatchObject({ target: 10, state: 'met' });
    // From a week to each day: nobody judges the week that changed.
    const day = metric({ unit: 'km' }, { measure: 'total', period: 'week', target: 20 });
    day.m.goal(WED, { target: 3 });
    expect(ringAt(day.m.def, logOf({ [MON]: typed(day.version, 30) }), MON, THU)).toMatchObject({
      state: null,
      why: 'changed',
    });
    expect(ringAt(day.m.def, new Map(), THU)!.parts.map((p) => p.day)).toEqual([WED, THU, FRI, SAT, SUN]);
  });

  test('31 days a month, in a month of 30: it needs all its days', () => {
    const { m } = metric({ type: 'bool' }, { target: 1, days_count: 31, days_limit: 'at_least', period: 'month' });
    expect(ringAt(m.def, new Map(), '2026-09-01')).toMatchObject({ target: 30, state: 'going' });
    expect(ringAt(m.def, new Map(), '2026-09-02')).toMatchObject({ state: 'missed' });
  });

  test('100 a week, with at most 10 a day, can never be met: not reached from the first day', () => {
    const { m } = metric({ unit: 'min', max: 10 }, { measure: 'total', period: 'week', target: 100 });
    expect(ringAt(m.def, new Map(), MON)!.state).toBe('missed');
  });

  test('no goal, no ring; nor before the first day, nor on a day to come', () => {
    const m = new TestMetric();
    m.version(START);
    expect(ringAt(m.def, new Map(), MON)).toBeNull();
    const { m: goal } = metric({}, { target: 1 });
    expect(ringAt(goal.def, new Map(), '2026-07-01', MON)).toBeNull();
    expect(ringOf(goal.def, TUE, MON, { readings: [] })).toBeNull();
  });
});
