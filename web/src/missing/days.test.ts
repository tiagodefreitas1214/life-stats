// Which days count as missing data, from each metric's readings: a day before today on which the version in force is
// required and nothing is logged, newest first. A metric counts from its own first day, never on a paused day, and
// never while its version is optional; skipped values move to their own list. There is no start date setting.
import { beforeEach, expect, test, vi } from 'vitest';
import { dataStartDay, setLog, setSkipped } from '../data';
import { makeRows } from '../model/rows';
import { fakeToday } from '../testing/clock';
import { logged, seedStore, TEST_PROFILE, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { NOW } from '../testing/model';
import type { TestDefs } from '../testing/definitions';
import { missingDays, skippedDays } from './days';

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
