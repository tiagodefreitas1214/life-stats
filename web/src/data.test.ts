// The store: every change goes through a setter, which keeps the lookups current and tells subscribers.
import { beforeEach, expect, test } from 'vitest';
import {
  DEFS,
  dataStartDay,
  deletedYearGoals,
  events,
  goalReading,
  judgedOf,
  loggedDay,
  loggedDays,
  putLogDay,
  putMetric,
  putYearGoal,
  readingOn,
  readingsIn,
  readingsOf,
  setDefinitions,
  setEvents,
  setLog,
  setSkipped,
  setYearGoals,
  storeVersion,
  subscribe,
  yearGoals,
} from './data';
import { fakeToday } from './testing/clock';
import { defOf, logged, seedMetrics, seedStore } from './testing/fixtures';
import { metricId } from './testing/local';
import { TestMetric, loggedOn, typed } from './testing/metric';
import { goalRows, yearGoal } from './testing/yearGoals';

beforeEach(() => seedStore());

test('every setter tells subscribers, and stopping a subscription stops it', () => {
  let told = 0;
  const stop = subscribe(() => told++);
  const before = storeVersion();
  setDefinitions(DEFS!);
  setLog([logged('2026-11-02', { sleep: 7 })]);
  putLogDay('2026-11-03', logged('2026-11-03', { sleep: 8 }));
  putLogDay('2026-11-03', null);
  setEvents([]);
  setSkipped([]);
  setYearGoals({ goals: [], deleted: [] });
  expect(told).toBe(7);
  expect(storeVersion()).toBe(before + 7);
  stop();
  setEvents([]);
  expect(told).toBe(7);
});

test('a saved day and a deleted day change the logged days, and the readings of what they changed', () => {
  setLog([logged('2026-11-05', { sleep: 7 })]);
  const sleep = defOf('sleep');
  const before = readingsOf(sleep);
  putLogDay('2026-11-02', logged('2026-11-02', { sleep: 6, gym: 1 }));
  expect(loggedDays().sort()).toEqual(['2026-11-02', '2026-11-05']);
  expect(loggedDay('2026-11-02')?.values[metricId('sleep')]?.value).toBe(6);
  expect(readingsOf(sleep)).not.toBe(before); // new objects, so a view can tell something changed
  expect(readingOn(sleep, '2026-11-02').value).toBe(6);
  putLogDay('2026-11-02', null);
  expect(loggedDays()).toEqual(['2026-11-05']);
  expect(readingOn(sleep, '2026-11-02').kind).toBe('unanswered'); // required, and nothing logged
});

// ------------------------------------------------------------ the kept readings and judgements

/** Two metrics from 1 December, each with a goal of at least 5 a day; B logged on the 3rd. */
function twoMetrics() {
  fakeToday('2026-12-07');
  const a = new TestMetric({ name: 'A' });
  const av = a.version('2026-12-01', { type: 'number' });
  a.goal('2026-12-01', { measure: 'day', direction: 'at_least', target: 5, period: 'day' });
  const b = new TestMetric({ name: 'B' });
  const bv = b.version('2026-12-01', { type: 'number' });
  b.goal('2026-12-01', { measure: 'day', direction: 'at_least', target: 5, period: 'day' });
  seedMetrics([a, b], [loggedOn('2026-12-03', [b, typed(bv, 5)])]);
  return { a, av, b, bv };
}

test('a save before the start moves it, and every metric then reads from there, each reading on its own day', () => {
  const { a, av, b } = twoMetrics();
  expect(dataStartDay()).toBe('2026-12-01');
  expect(readingsOf(b.def)[0]?.day).toBe('2026-12-01');
  putLogDay('2026-11-25', loggedOn('2026-11-25', [a, typed(av, 3)]));
  expect(dataStartDay()).toBe('2026-11-25');
  expect(readingsOf(b.def)[0]?.day).toBe('2026-11-25'); // B itself didn't change: its readings were read again
  expect(readingsIn(b.def, '2026-12-03', '2026-12-04').map((r) => [r.day, r.kind, r.value])).toEqual([
    ['2026-12-03', 'logged', 5],
    ['2026-12-04', 'blank', null],
  ]);
  expect(readingOn(b.def, '2026-12-03').value).toBe(5);
  // Deleting that day moves the start back.
  putLogDay('2026-11-25', null);
  expect(dataStartDay()).toBe('2026-12-01');
  expect(readingsOf(a.def)[0]?.day).toBe('2026-12-01');
});

test('readings outside the kept ones are read afresh: before the start, and days still to come', () => {
  const { b } = twoMetrics();
  const r = readingsIn(b.def, '2026-11-29', '2026-12-09');
  expect(r.map((x) => x.day)).toEqual([
    '2026-11-29',
    '2026-11-30',
    ...['01', '02', '03', '04', '05', '06', '07', '08', '09'].map((d) => '2026-12-' + d),
  ]);
  expect(r.map((x) => x.kind)).toEqual([
    'before',
    'before',
    'blank',
    'blank',
    'logged',
    'blank',
    'blank',
    'blank',
    'blank',
    'later',
    'later',
  ]);
});

test('a save or a skip drops only what it changed', () => {
  const { a, b, bv } = twoMetrics();
  const judgedA = judgedOf(a.def);
  const judgedB = judgedOf(b.def);
  expect(judgedB.results.find((j) => j.start === '2026-12-03')?.verdict).toBe('met');
  putLogDay('2026-12-03', loggedOn('2026-12-03', [b, typed(bv, 4)]));
  expect(judgedOf(a.def)).toBe(judgedA); // kept as it was
  expect(judgedOf(b.def).results.find((j) => j.start === '2026-12-03')?.verdict).toBe('missed');
  setSkipped([{ day: '2026-12-04', metric: b.metric.id }]);
  expect(judgedOf(a.def)).toBe(judgedA);
  expect(readingOn(b.def, '2026-12-04').kind).toBe('skipped');
});

test('a metric created or changed takes its place by position; only it is read again, unless the start moves', () => {
  const { a, b } = twoMetrics();
  const readA = readingsOf(a.def);
  const judgedA = judgedOf(a.def);
  const readB = readingsOf(b.def);
  const changed = { ...b.def, metric: { ...b.def.metric, name: 'B2' } };
  const told = storeVersion();
  putMetric(changed);
  expect(storeVersion()).toBeGreaterThan(told);
  expect(DEFS?.metrics.map((d) => d.metric.name)).toEqual(['A', 'B2']);
  expect(readingsOf(a.def)).toBe(readA);
  expect(judgedOf(a.def)).toBe(judgedA);
  expect(readingsOf(changed)).not.toBe(readB);
  // A new metric that starts earlier moves where the data starts: every metric reads from there.
  const c = new TestMetric({ name: 'C', position: -1 });
  c.version('2026-11-20', { type: 'bool' });
  putMetric(c.def);
  expect(DEFS?.metrics.map((d) => d.metric.name)).toEqual(['C', 'A', 'B2']);
  expect(dataStartDay()).toBe('2026-11-20');
  expect(readingsOf(a.def)[0]?.day).toBe('2026-11-20');
});

test('a new day reads everything again, up to it', () => {
  const { b } = twoMetrics();
  expect(readingsOf(b.def).at(-1)?.day).toBe('2026-12-07');
  fakeToday('2026-12-08');
  expect(readingsOf(b.def).at(-1)?.day).toBe('2026-12-08');
});

test('events and skipped values are replaced whole', () => {
  setEvents([{ id: '1', day: '2026-11-02', title: 'Moved', text: '', tags: [], kind: 'note', goal: null }]);
  expect(events.map((e) => e.id)).toEqual(['1']);
  setSkipped([{ day: '2026-11-02', metric: metricId('sleep') }]);
  expect(readingOn(defOf('sleep'), '2026-11-02').kind).toBe('skipped');
  setSkipped([]);
  expect(readingOn(defOf('sleep'), '2026-11-02').kind).toBe('unanswered');
});

// ------------------------------------------------------------ the year goals

test('what a year goal says is worked out once, and again only for the one that changed or on another day', () => {
  fakeToday('2027-07-17');
  const next = goalRows();
  const books = yearGoal('sum', { name: 'Books', target: 12 }, [], next);
  const km = yearGoal('sum', { name: 'Km', target: 300 }, [], next);
  seedStore({ yearGoals: [books, km] });
  const [a, b] = yearGoals();
  const [readA, readB] = [goalReading(a!), goalReading(b!)];
  expect(readA).toMatchObject({ now: 0, asked: 12, group: 'active' });
  expect(goalReading(a!)).toBe(readA);
  const more = yearGoal('sum', {}, [['2027-07-17', 1]]).entries.map((e) => ({ ...e, goal_id: a!.goal.id }));
  putYearGoal({ ...a!, entries: more });
  expect(yearGoals().map((g) => [g.goal.name, goalReading(g).now])).toEqual([
    ['Books', 1],
    ['Km', 0],
  ]);
  expect(goalReading(yearGoals()[1]!)).toBe(readB);
  // A new day is another thing said of the same rows: these are behind by then.
  fakeToday('2027-07-18');
  expect(goalReading(yearGoals()[1]!)).not.toBe(readB);
});

test('a goal just made goes in its place, and a restored one leaves the deleted ones', () => {
  const next = goalRows();
  const [first, second] = [yearGoal('once', {}, [], next), yearGoal('once', {}, [], next)];
  seedStore({ yearGoals: [second] });
  setYearGoals({
    goals: [...yearGoals()],
    deleted: [{ goal: { ...first, tag: null }, deletedAt: '2027-02-01T08:00:00.000Z', eraseDueAt: null }],
  });
  expect(deletedYearGoals()).toHaveLength(1);
  putYearGoal({ ...first, tag: null });
  expect(yearGoals().map((g) => g.goal.id)).toEqual([first.goal.id, second.goal.id]);
  expect(deletedYearGoals()).toEqual([]);
});
