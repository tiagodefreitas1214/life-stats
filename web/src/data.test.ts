// The store: every change goes through a setter, which keeps the lookups current and tells subscribers.
import { beforeEach, expect, test } from 'vitest';
import {
  entries,
  events,
  firstLogged,
  isSkipped,
  putEntry,
  removeEntry,
  setConfig,
  setEntries,
  setEvents,
  setSkipped,
  storeVersion,
  subscribe,
} from './data';
import { TEST_CONFIG } from './testing/config';
import { seedStore } from './testing/fixtures';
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

test('events and skipped values are replaced whole', () => {
  setEvents([{ id: '1', day: '2026-01-02', title: 'Moved', text: '', tags: [] }]);
  expect(events.map((e) => e.id)).toEqual(['1']);
  setSkipped([{ day: '2026-01-02', metric: 'sleep' }]);
  expect(isSkipped('2026-01-02', sleep)).toBe(true);
  setSkipped([]);
  expect(isSkipped('2026-01-02', sleep)).toBe(false);
});
