// Which days are to fill in, from each metric's readings: a day before today on which the version in force is
// required and nothing is logged, newest first. A metric counts from its own first day, never on a paused day, and
// never while its version is optional; skipped values move to their own list. There is no start date setting. The days
// with nothing logged at all, in runs, and their count for a range (step 5.11b, Clarification 10).
import { beforeEach, expect, test, vi } from 'vitest';
import { dataStartDay, loggedAtAll, readingOn, setLog, setSkipped } from '../data';
import { columnsOf } from '../correlations/pairs';
import { shownOf } from '../stats';
import { lastOfMonth, listDays } from '../util';
import { makeRows } from '../model/rows';
import { fakeToday } from '../testing/clock';
import { defOf, logged, seedStore, TEST_PROFILE, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { NOW } from '../testing/model';
import type { TestDefs } from '../testing/definitions';
import { daysToFill, missingDays, nothingLoggedIn, nothingLoggedRuns, skippedDays, skippedWhole, toFill } from './days';

const DEFS: TestDefs = {
  start: '2026-12-01',
  dayStartsAtHour: 4,
  metrics: [
    { key: 'sleep', metric: { name: 'Sleep' }, version: { type: 'number', required: 1 } },
    { key: 'gym', metric: { name: 'Gym' }, version: { type: 'bool', required: 1 } },
    { key: 'mood', metric: { name: 'Mood' }, version: { type: 'scale', min: 1, max: 10 } },
  ],
};

/** Sleep optional at first and required from the 3rd; the gym tracked from the 5th. */
function define(rows: EditableRows) {
  versionOf(rows, 'sleep').required = 0;
  rows.versions.push(makeRows(TEST_PROFILE, NOW).version(metricId('sleep'), '2026-12-03', { required: 1 }));
  versionOf(rows, 'gym').valid_from = '2026-12-05';
}

const shown = (list: { day: string; metrics: { label: string }[] }[]) =>
  list.map((x) => x.day + ' ' + x.metrics.map((m) => m.label).join(','));

beforeEach(() => {
  fakeToday('2026-12-07');
  seedStore({ defs: DEFS, define });
});

test('up to yesterday, newest first: a metric from its first day, while required; optional ones never', () => {
  expect(shown(missingDays())).toEqual([
    '2026-12-06 Sleep,Gym',
    '2026-12-05 Sleep,Gym',
    '2026-12-04 Sleep',
    '2026-12-03 Sleep',
  ]);
});

test('a logged value is not missing; a blank one on a saved day is', () => {
  setLog([logged('2026-12-06', { sleep: 7, gym: 1 }), logged('2026-12-05', { sleep: 7.5, mood: 4 })]);
  expect(shown(missingDays())).toEqual(['2026-12-05 Gym', '2026-12-04 Sleep', '2026-12-03 Sleep']);
});

test('before the day starts (4 am), yesterday is still today and does not count yet', () => {
  vi.setSystemTime(new Date(2026, 11, 7, 3));
  expect(shown(missingDays())[0]).toBe('2026-12-05 Sleep,Gym');
});

test('skipped values leave the missing list and make up the skipped one', () => {
  setSkipped([
    { day: '2026-12-06', metric: metricId('gym') },
    { day: '2026-12-04', metric: metricId('sleep') },
  ]);
  expect(shown(missingDays())).toEqual(['2026-12-06 Sleep', '2026-12-05 Sleep,Gym', '2026-12-03 Sleep']);
  expect(shown(skippedDays())).toEqual(['2026-12-06 Gym', '2026-12-04 Sleep']);
});

test('a paused day is never asked for', () => {
  seedStore({
    defs: DEFS,
    define: (rows) => {
      define(rows);
      rows.pauses.push(makeRows(TEST_PROFILE, NOW).pause(metricId('sleep'), '2026-12-04', { to_day: '2026-12-05' }));
    },
  });
  expect(shown(missingDays())).toEqual(['2026-12-06 Sleep,Gym', '2026-12-05 Gym', '2026-12-03 Sleep']);
});

test('the start is worked out from the data: a day logged before every first day moves it, and asks for nothing', () => {
  expect(dataStartDay()).toBe('2026-12-01');
  setLog([logged('2026-11-20', { sleep: 6 })]);
  expect(dataStartDay()).toBe('2026-11-20');
  expect(shown(missingDays()).at(-1)).toBe('2026-12-03 Sleep');
  seedStore({ defs: { metrics: [] } });
  expect(dataStartDay()).toBeNull();
  expect(missingDays()).toEqual([]);
});

test('a whole day skipped: one mark, every metric with nothing logged reads skipped, and a logged value wins', () => {
  setLog([logged('2026-12-05', { sleep: 7.5 })]);
  setSkipped([
    { day: '2026-12-05', metric: null },
    { day: '2026-12-06', metric: null },
  ]);
  expect(readingOn(defOf('gym'), '2026-12-05').kind).toBe('skipped');
  expect(readingOn(defOf('sleep'), '2026-12-05')).toMatchObject({ kind: 'logged', value: 7.5 });
  expect(shown(missingDays())).toEqual(['2026-12-04 Sleep', '2026-12-03 Sleep']);
  // Listed once each, apart from the values skipped one by one.
  expect(skippedWhole()).toEqual(['2026-12-06', '2026-12-05']);
  expect(skippedDays()).toEqual([]);
  // Asked for again: each metric reads as before.
  setSkipped([{ day: '2026-12-05', metric: null }]);
  expect(readingOn(defOf('gym'), '2026-12-06').kind).toBe('unanswered');
  expect(shown(missingDays())[0]).toBe('2026-12-06 Sleep,Gym');
});

test('a metric skipped alone and with the whole day: asked for again alone, it is still skipped with the day', () => {
  setSkipped([
    { day: '2026-12-06', metric: null },
    { day: '2026-12-06', metric: metricId('gym') },
  ]);
  expect(shown(skippedDays())).toEqual(['2026-12-06 Gym']);
  setSkipped([{ day: '2026-12-06', metric: null }]);
  expect(readingOn(defOf('gym'), '2026-12-06').kind).toBe('skipped');
  expect(skippedDays()).toEqual([]);
});

test('a dot of the Log’s calendar for each day the list has, and for no other, whatever is skipped, paused or archived', () => {
  /** The list on the Log, day by day. */
  const listed = () => {
    const { some, runs } = toFill();
    return [...some.map((x) => x.day), ...runs.flatMap((r) => listDays(r.from, r.to))].sort();
  };
  const dots = (from: string, to: string) => [...daysToFill(from, to)].sort();
  const pause = (rows: EditableRows, key: string, from: string, to: string) =>
    rows.pauses.push(makeRows(TEST_PROFILE, NOW).pause(metricId(key), from, { to_day: to }));
  seedStore({
    defs: DEFS,
    define: (rows) => {
      define(rows);
      pause(rows, 'sleep', '2026-12-04', '2026-12-04');
    },
    log: [logged('2026-12-02', { mood: 5 }), logged('2026-12-04', { mood: 5 }), logged('2026-12-05', { sleep: 7 })],
  });
  // The 2nd: Sleep was optional. The 4th: it is paused, and something was logged. The 5th: the gym is left.
  expect(listed()).toEqual(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-06']);
  expect(dots('2026-12-01', '2026-12-31')).toEqual(listed());
  // "Nothing to add" skips a day whole, and one answer can be skipped alone.
  setSkipped([
    { day: '2026-12-03', metric: null },
    { day: '2026-12-05', metric: metricId('gym') },
  ]);
  expect(dots('2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-06']);
  expect(dots('2026-12-01', '2026-12-31')).toEqual(listed());
  // Only the days asked for, and never today nor a day before the data starts.
  expect(dots('2026-12-02', '2026-12-05')).toEqual([]);
  expect(dots('2026-11-01', '2026-11-30')).toEqual([]);
  expect([...daysToFill('2026-12-06', '2027-01-31')]).toEqual(['2026-12-06']);
});

test('by months, the dots of five random logs are the list, day by day', () => {
  let seed = 7;
  const chance = (share: number) => (seed = (seed * 48271) % 2147483647) / 2147483647 < share;
  for (let n = 0; n < 5; n++) {
    fakeToday('2026-12-07');
    const all = listDays('2026-09-01', '2026-12-07');
    const some = (share: number) => all.filter(() => chance(share));
    seedStore({
      defs: { ...DEFS, start: '2026-09-01' },
      define: (rows) => {
        const pauses = makeRows(TEST_PROFILE, NOW);
        for (const key of ['sleep', 'gym', 'mood'])
          for (const from of some(0.02)) rows.pauses.push(pauses.pause(metricId(key), from, { to_day: from }));
        if (n % 2) rows.metrics.find((m) => m.id === metricId('gym'))!.state = 'archived';
      },
      log: some(0.6).map((day) =>
        logged(day, {
          ...(chance(0.6) ? { sleep: 7 } : {}),
          ...(chance(0.6) ? { gym: 1 } : {}),
          ...(chance(0.5) ? { mood: 5 } : {}),
        }),
      ),
      skipped: [
        ...some(0.08).map((day) => ({ day, metric: null })),
        ...some(0.08).map((day) => ({ day, metric: metricId('sleep') })),
      ],
    });
    const { some: left, runs: nothing } = toFill();
    const list = new Set([...left.map((x) => x.day), ...nothing.flatMap((r) => listDays(r.from, r.to))]);
    expect(list.size).toBeGreaterThan(10);
    for (const month of ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
      expect([...daysToFill(month + '-01', lastOfMonth(month + '-01'))].sort()).toEqual(
        [...list].filter((d) => d.startsWith(month)).sort(),
      );
  }
});

const runs = () => nothingLoggedRuns().map((r) => `${r.from}..${r.to} ${r.days}`);

test('days with nothing logged at all, in runs, newest first, from where the data starts to yesterday', () => {
  setLog([logged('2026-12-04', { mood: 5 })]);
  expect(runs()).toEqual(['2026-12-05..2026-12-06 2', '2026-12-01..2026-12-03 3']);
  // A day skipped whole is not listed: the run splits around it.
  setSkipped([{ day: '2026-12-02', metric: null }]);
  expect(runs()).toEqual(['2026-12-05..2026-12-06 2', '2026-12-03..2026-12-03 1', '2026-12-01..2026-12-01 1']);
  // Neither is a day with one metric's value skipped: that day still has nothing logged.
  setSkipped([{ day: '2026-12-02', metric: metricId('sleep') }]);
  expect(runs()).toEqual(['2026-12-05..2026-12-06 2', '2026-12-01..2026-12-03 3']);
});

test('a day with every metric in use paused is not listed; one with a metric still asked for is', () => {
  const pause = (key: string, from: string, to: string) => (rows: EditableRows) =>
    rows.pauses.push(makeRows(TEST_PROFILE, NOW).pause(metricId(key), from, { to_day: to }));
  seedStore({
    defs: DEFS,
    define: (rows) => {
      define(rows);
      // The 6th: all three paused. The 3rd and 4th: the gym isn't tracked yet, so the other two are all in use.
      pause('sleep', '2026-12-03', '2026-12-06')(rows);
      pause('mood', '2026-12-03', '2026-12-06')(rows);
      pause('gym', '2026-12-06', '2026-12-06')(rows);
    },
    log: [logged('2026-12-02', { mood: 5 })],
  });
  expect(runs()).toEqual(['2026-12-05..2026-12-05 1', '2026-12-01..2026-12-01 1']);
});

test("Stats' count of days with nothing logged is the correlations' count of days left out", () => {
  const walk = { key: 'walk', metric: { name: 'Walk' }, version: { type: 'bool' as const } };
  seedStore({
    defs: { ...DEFS, metrics: [...DEFS.metrics, walk] },
    define,
    log: [logged('2026-12-02', { mood: 5 }), logged('2026-12-04', { sleep: 7 }), logged('2026-12-05', { gym: 1 })],
    skipped: [{ day: '2026-12-06', metric: null }],
  });
  const days = listDays('2026-12-01', '2026-12-06');
  // The walk is optional, with No as its default: a value every day but on the days with nothing logged at all.
  const column = columnsOf(days).of(shownOf(defOf('walk'), '2026-12-06')!);
  const leftOut = column.filter((v) => v === null).length;
  expect(leftOut).toBe(3);
  expect(nothingLoggedIn('2026-12-01', '2026-12-06')).toEqual({ nothing: leftOut, of: 6, quiet: 1 });
  expect(days.filter((d) => !loggedAtAll(d))).toEqual(['2026-12-01', '2026-12-03', '2026-12-06']);
});

test("Stats' count covers only the range's days from where the data starts to yesterday, as the list on the Log does", () => {
  setLog([logged('2026-12-04', { mood: 5 })]);
  // A range from before the data starts (the 1st) to today (the 7th): the 1st to the 6th count, and the 4th is logged.
  expect(nothingLoggedIn('2026-11-20', '2026-12-07')).toEqual({ nothing: 5, of: 6, quiet: 0 });
  expect(nothingLoggedRuns().reduce((n, run) => n + run.days, 0)).toBe(5);
  // Only today, or only days before the data starts: nothing to count, so Stats shows no line.
  expect(nothingLoggedIn('2026-12-07', '2026-12-07')).toEqual({ nothing: 0, of: 0, quiet: 0 });
  expect(nothingLoggedIn('2026-11-20', '2026-11-30')).toEqual({ nothing: 0, of: 0, quiet: 0 });
  // Before 4 am the 6th is still today, so it doesn't count yet.
  vi.setSystemTime(new Date(2026, 11, 7, 3));
  expect(nothingLoggedIn('2026-11-20', '2026-12-07')).toEqual({ nothing: 4, of: 5, quiet: 0 });
});

test('on the first day of a new log, nothing is counted', () => {
  seedStore({ defs: { ...DEFS, start: '2026-12-07' } });
  expect(dataStartDay()).toBe('2026-12-07');
  expect(nothingLoggedIn('2026-12-01', '2026-12-07')).toEqual({ nothing: 0, of: 0, quiet: 0 });
});
