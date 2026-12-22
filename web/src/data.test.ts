// The store: every change goes through a setter, which keeps the lookups current and tells subscribers.
import { beforeEach, expect, test } from 'vitest';
import {
  dataStartDay,
  entries,
  events,
  firstLogged,
  isSkipped,
  judgedOf,
  putEntry,
  putLogDay,
  readingOn,
  readingsIn,
  readingsOf,
  removeEntry,
  setConfig,
  setEntries,
  setEvents,
  setSkipped,
  setWeekStart,
  storeVersion,
  subscribe,
} from './data';
import { fakeToday } from './testing/clock';
import { TEST_CONFIG } from './testing/config';
import { seedMetrics, seedStore } from './testing/fixtures';
import { TestMetric, loggedOn, typed } from './testing/metric';
import type { Metric } from './types';

const sleep: Metric = { key: 'sleep', label: 'Sleep', type: 'number', stat: 'avg' };
const day = (d: string, values: Record<string, number | boolean | null>) => ({ day: d, values });

beforeEach(() => seedStore());

test('every setter tells subscribers, and stopping a subscription stops it', () => {
  let told = 0;
  const stop = subscribe(() => told++);
  const before = storeVersion();
  setConfig(TEST_CONFIG);
  setEntries([day('2026-01-02', { sleep: 7 })]);
  putEntry(day('2026-01-03', { sleep: 8 }));
  removeEntry('2026-01-03');
  setEvents([]);
  setSkipped([]);
  expect(told).toBe(6);
  expect(storeVersion()).toBe(before + 6);
  stop();
  setEvents([]);
  expect(told).toBe(6);
});

test('a saved day and a deleted day move the first logged day of each metric', () => {
  setEntries([day('2026-01-05', { sleep: 7, gym: null })]);
  expect(firstLogged).toEqual({ sleep: '2026-01-05' });
  putEntry(day('2026-01-02', { sleep: 6, gym: true }));
  expect(firstLogged).toEqual({ sleep: '2026-01-02', gym: '2026-01-02' });
  expect(Object.keys(entries).sort()).toEqual(['2026-01-02', '2026-01-05']);
  removeEntry('2026-01-02');
  expect(firstLogged).toEqual({ sleep: '2026-01-05' });
  expect(Object.keys(entries)).toEqual(['2026-01-05']);
});

test('a change gives the store new objects, so a view can tell something changed', () => {
  setEntries([day('2026-01-02', { sleep: 7 })]);
  const before = entries;
  putEntry(day('2026-01-02', { sleep: 8 }));
  expect(entries).not.toBe(before);
  expect(entries['2026-01-02']?.values.sleep).toBe(8);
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

test('a save or a skip drops only what it changed; a new week start only the judgements', () => {
  const { a, b, bv } = twoMetrics();
  const readA = readingsOf(a.def);
  const judgedA = judgedOf(a.def);
  const judgedB = judgedOf(b.def);
  expect(judgedB.results.find((j) => j.start === '2026-12-03')?.verdict).toBe('met');
  putLogDay('2026-12-03', loggedOn('2026-12-03', [b, typed(bv, 4)]));
  expect(judgedOf(a.def)).toBe(judgedA); // kept as it was
  expect(judgedOf(b.def).results.find((j) => j.start === '2026-12-03')?.verdict).toBe('missed');
  setSkipped([{ day: '2026-12-04', metric: b.metric.id }]);
  expect(judgedOf(a.def)).toBe(judgedA);
  expect(readingOn(b.def, '2026-12-04').kind).toBe('skipped');
  setWeekStart('sunday');
  expect(readingsOf(a.def)).toBe(readA); // the readings stay
  expect(judgedOf(a.def)).not.toBe(judgedA); // weeks are judged again
});

test('a new day reads everything again, up to it', () => {
  const { b } = twoMetrics();
  expect(readingsOf(b.def).at(-1)?.day).toBe('2026-12-07');
  fakeToday('2026-12-08');
  expect(readingsOf(b.def).at(-1)?.day).toBe('2026-12-08');
});

test('events and skipped values are replaced whole', () => {
  setEvents([{ id: '1', day: '2026-01-02', title: 'Moved', text: '', tags: [] }]);
  expect(events.map((e) => e.id)).toEqual(['1']);
  setSkipped([{ day: '2026-01-02', metric: 'sleep' }]);
  expect(isSkipped('2026-01-02', sleep)).toBe(true);
  setSkipped([]);
  expect(isSkipped('2026-01-02', sleep)).toBe(false);
});
