// Today's formats into the new model and back: nothing lost, hand-made edge cases (times across the clock changes,
// keys no longer in the config, empty lists, deleted rows), and rows that match schema.sql column for column.
import { expect, test } from 'vitest';
import schema from './schema.sql?raw';
import { fromLegacy, localToUtc, toLegacy, utcToLocal } from './convert';
import type { Legacy, LegacyConfig, LegacyExport, Tables } from './types';

const ZONE = 'Europe/Madrid';

/** Ids a test can read: id-1, id-2, … */
const counter = () => {
  let n = 0;
  return () => 'id-' + ++n;
};

const CONFIG: LegacyConfig = {
  startDate: '2026-01-01',
  dayStartsAtHour: 4,
  categories: [
    { key: 'body', label: 'Body & health' },
    { key: 'mood', label: 'Mood' },
  ],
  metrics: [
    {
      key: 'sleep',
      label: 'Sleep',
      category: 'body',
      type: 'number',
      stat: 'countAtLeast',
      unit: 'h',
      threshold: 7.5,
      goal: { floor: 5, target: 7, per: 'week' },
      timeFormat: 'hm',
    },
    { key: 'gym', label: 'Gym', category: 'body', type: 'bool', stat: 'count', required: true, yesLabel: 'Went' },
    {
      key: 'anger',
      label: 'Anger',
      category: 'mood',
      type: 'level',
      stat: 'count',
      levels: ['None', 'Low', 'High'],
      fromYes: 1,
    },
    { key: 'read', label: 'Reading', category: 'hobbies', type: 'bool', stat: 'count' }, // a category not listed
    { key: 'mood', label: 'Mood', category: null, type: 'scale', stat: 'avg', min: 1, max: 10 },
  ],
  eventTags: [
    { key: 'health', label: 'Health' },
    { key: 'travel', label: 'Trips' },
  ],
  eventMarkersOn: ['mood'],
  myOwnNote: { kept: ['as', 'written'] }, // a field the app doesn't know
};

const EXPORT: LegacyExport = {
  exportedAt: '2026-12-08T21:45:10',
  entries: [
    {
      day: '2026-03-28',
      values: { sleep: 7.25, gym: true, anger: 0, read: false, mood: null },
      createdAt: '2026-03-28T23:10:00',
      updatedAt: '2026-03-29T09:15:30', // the morning after the clocks went forward
    },
    {
      day: '2026-10-24',
      values: { sleep: 8, gym: false, oldsteps: 4500 }, // oldsteps: a key no longer in the config
      createdAt: '2026-10-25T02:30:00', // the hour the clocks showed twice
      updatedAt: '2026-10-25T02:59:59',
    },
    {
      day: '2026-12-07',
      values: { sleep: null, gym: null, anger: 2, read: true, mood: 6.5, legacy_flag: true },
      createdAt: '2026-12-07T21:30:00',
      updatedAt: '2026-12-08T07:00:00',
    },
  ],
  events: [
    {
      id: 3,
      day: '2026-10-24',
      title: 'A trip',
      text: '',
      tags: ['travel'],
      createdAt: '2026-10-25T02:15:00',
      updatedAt: '2026-10-25T02:15:00',
    },
    {
      id: 7,
      day: '2026-10-24',
      title: '',
      text: 'Ünïcode, "quotes" and\nnew lines',
      tags: [],
      createdAt: '2026-07-01T12:00:00',
      updatedAt: '2026-12-01T08:00:00',
    },
    {
      id: 5,
      day: '2026-12-01',
      title: 'Cold',
      text: 'Stayed home.',
      tags: ['health', 'gone'],
      createdAt: '2026-12-01T19:00:00',
      updatedAt: '2026-12-01T19:00:00',
    },
  ],
  skippedMissingData: [
    { day: '2026-12-06', metric: 'gym' },
    { day: '2026-12-06', metric: 'retired' }, // a metric that no longer exists
  ],
  oldMonthlyGoals: [
    {
      month: '2026-05',
      goals: [{ text: 'Run 3 times a week', done: true }],
      reflection: 'Good month.',
      createdAt: '2026-05-01T10:00:00',
      updatedAt: '2026-05-31T22:00:00',
      reviewedAt: '2026-06-01T09:00:00',
    },
    {
      month: '2026-06',
      goals: { any: 'shape' },
      reflection: null,
      createdAt: '2026-06-01T10:00:00',
      updatedAt: '2026-06-01T10:00:00',
      reviewedAt: null,
    },
  ],
};

const SETTINGS = { style: 'graphite', mode: 'dark', accent: 'teal', language: 'es', weekStart: 'sunday' };

const LEGACY: Legacy = { export: EXPORT, config: CONFIG, settings: SETTINGS };
const convert = (legacy: Legacy = LEGACY, zone = ZONE) =>
  fromLegacy(legacy.export, legacy.config, legacy.settings, zone, counter());

test('there and back loses nothing: every day, value, event, skip, old goal, config field and setting', () => {
  const model = convert();
  expect(model.notes).toEqual([]);
  expect(toLegacy(model)).toEqual(LEGACY);
});

test('the rows: UUIDs, no user yet, UTC times, links by id, values as JSON and blanks as null', () => {
  const t = fromLegacy(EXPORT, CONFIG, SETTINGS, ZONE).tables;
  for (const rows of Object.values(t) as Tables[keyof Tables][])
    for (const row of rows) {
      expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(row.user_id).toBeNull();
      expect(row.created_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    }
  const body = t.categories.find((c) => c.key === 'body')!;
  const sleep = t.metrics.find((m) => m.key === 'sleep')!;
  expect(sleep).toMatchObject({
    label: 'Sleep',
    type: 'number',
    stat: 'countAtLeast',
    category_id: body.id,
    position: 0,
  });
  expect(JSON.parse(sleep.options)).toEqual({
    unit: 'h',
    threshold: 7.5,
    goal: { floor: 5, target: 7, per: 'week' },
    timeFormat: 'hm',
  });
  // a category the config doesn't list stays in the metric's options, as written
  expect(t.metrics.find((m) => m.key === 'read')).toMatchObject({
    category_id: null,
    options: '{"category":"hobbies"}',
  });
  const winter = t.metric_values.filter((v) => v.day === '2026-12-07');
  expect(winter.find((v) => v.metric_id === sleep.id)).toMatchObject({
    value: null,
    created_at: '2026-12-07T20:30:00Z',
  });
  expect(winter.find((v) => v.metric_id === t.metrics.find((m) => m.key === 'mood')!.id)?.value).toBe('6.5');
  expect(t.events.map((e) => e.legacy_id)).toEqual([3, 7, 5]);
  expect(t.user_settings.map((s) => s.key)).toEqual([
    'style',
    'mode',
    'accent',
    'language',
    'weekStart',
    'config.startDate',
    'config.dayStartsAtHour',
    'config.eventTags',
    'config.eventMarkersOn',
    'config.myOwnNote',
  ]);
  expect(t.month_goals_archive[1]).toMatchObject({ month: '2026-06', reflection: null, reviewed_at: null });
});

test('keys no longer in the config become deleted metrics, so their values and skips are kept', () => {
  const t = convert().tables;
  const gone = t.metrics.filter((m) => m.deleted_at !== null);
  expect(gone.map((m) => [m.key, m.type, m.deleted_at])).toEqual([
    ['oldsteps', 'number', '2026-12-08T20:45:10Z'],
    ['legacy_flag', 'bool', '2026-12-08T20:45:10Z'],
    ['retired', 'number', '2026-12-08T20:45:10Z'],
  ]);
  const back = toLegacy(convert());
  expect(back.config.metrics.map((m) => m.key)).toEqual(['sleep', 'gym', 'anger', 'read', 'mood']);
  expect(back.export.entries[1]?.values.oldsteps).toBe(4500);
});

test('times cross the clock changes: the doubled autumn hour is the first one, the skipped spring hour moves on', () => {
  expect(localToUtc('2026-12-08T21:30:00', ZONE)).toBe('2026-12-08T20:30:00Z'); // winter, UTC+1
  expect(localToUtc('2026-07-01T12:00:00', ZONE)).toBe('2026-07-01T10:00:00Z'); // summer, UTC+2
  // 25 October 2026: 03:00 summer time becomes 02:00 again, so 02:30 happened twice; the first was 00:30 UTC
  expect(localToUtc('2026-10-25T02:30:00', ZONE)).toBe('2026-10-25T00:30:00Z');
  expect(utcToLocal('2026-10-25T00:30:00Z', ZONE)).toBe('2026-10-25T02:30:00');
  expect(utcToLocal('2026-10-25T01:30:00Z', ZONE)).toBe('2026-10-25T02:30:00'); // the second time
  expect(localToUtc('2026-10-25T03:00:00', ZONE)).toBe('2026-10-25T02:00:00Z');
  // 29 March 2026: 02:00 became 03:00, so no clock showed 02:30. Read with winter's offset, it comes back as 03:30.
  expect(localToUtc('2026-03-29T02:30:00', ZONE)).toBe('2026-03-29T01:30:00Z');
  expect(utcToLocal('2026-03-29T01:30:00Z', ZONE)).toBe('2026-03-29T03:30:00');
  expect(localToUtc('2026-03-29T01:59:59', ZONE)).toBe('2026-03-29T00:59:59Z');
  expect(localToUtc('2026-03-29T03:00:00', ZONE)).toBe('2026-03-29T01:00:00Z');
  // other zones: behind UTC, half hours, and UTC itself
  expect(localToUtc('2026-11-01T01:30:00', 'America/New_York')).toBe('2026-11-01T05:30:00Z'); // twice there too
  expect(localToUtc('2026-12-08T21:30:00', 'Asia/Kolkata')).toBe('2026-12-08T16:00:00Z');
  expect(localToUtc('2026-12-31T23:59:59', 'UTC')).toBe('2026-12-31T23:59:59Z');
  expect(utcToLocal('2026-12-31T23:30:00Z', 'Pacific/Auckland')).toBe('2027-01-01T12:30:00');
});

test('a time in an unexpected form, or an unknown zone, stops the conversion with a message', () => {
  expect(() => localToUtc('2026-12-08 21:30:00', ZONE)).toThrow('is not a time as Life Stats writes it');
  expect(() => localToUtc('2026-12-08T21:30:00.123', ZONE)).toThrow('is not a time as Life Stats writes it');
  expect(() => utcToLocal('2026-12-08T21:30:00', ZONE)).toThrow('is not a UTC time');
  expect(() => convert(LEGACY, 'Mars/Olympus')).toThrow();
  const noStat = { ...CONFIG, metrics: [{ key: 'x', label: 'X', type: 'number' }] };
  expect(() => convert({ ...LEGACY, config: noStat })).toThrow('metric 1 in config.json needs a key, a label, a type');
  const twice = { ...CONFIG, metrics: [CONFIG.metrics[0]!, CONFIG.metrics[0]!] };
  expect(() => convert({ ...LEGACY, config: twice })).toThrow('two metrics in config.json have the key "sleep"');
  const odd = { ...CONFIG, categories: [{ key: 'body', label: 'Body', colour: 'red' }] };
  expect(() => convert({ ...LEGACY, config: odd })).toThrow('category 1 in config.json is not a { key, label }');
});

test('empty lists and missing fields come back as they were', () => {
  const bare: Legacy = {
    export: { exportedAt: '2026-12-08T10:00:00', entries: [], events: [], skippedMissingData: [], oldMonthlyGoals: [] },
    config: { metrics: [] },
    settings: {},
  };
  expect(toLegacy(convert(bare))).toEqual(bare);
  const emptyCategories = { ...bare, config: { metrics: [], categories: [] } };
  expect(toLegacy(convert(emptyCategories))).toEqual(emptyCategories);
});

test('a day saved with no values has nothing to keep: it is left out and said so', () => {
  const empty = { day: '2026-12-02', values: {}, createdAt: '2026-12-02T20:00:00', updatedAt: '2026-12-02T20:00:00' };
  const model = convert({ ...LEGACY, export: { ...EXPORT, entries: [...EXPORT.entries, empty] } });
  expect(model.notes).toEqual(['2026-12-02 was saved with no values at all, so it has nothing to keep']);
  expect(toLegacy(model)).toEqual(LEGACY);
});

test('deleted rows are left out of the old format, and an event the model added gets the next number', () => {
  const model = convert();
  const t = model.tables;
  const gymId = t.metrics.find((m) => m.key === 'gym')!.id;
  t.metric_values.find((v) => v.day === '2026-12-07' && v.metric_id === gymId)!.deleted_at = '2026-12-09T10:00:00Z';
  t.events.find((e) => e.legacy_id === 5)!.deleted_at = '2026-12-09T10:00:00Z';
  t.events.push({
    ...t.events[0]!,
    id: 'new',
    legacy_id: null,
    day: '2026-12-05',
    title: 'New',
    tags: '[]',
    created_at: '2026-12-09T10:00:00Z',
  });
  const back = toLegacy(model).export;
  expect(back.entries[2]?.values).not.toHaveProperty('gym');
  expect(back.events.map((e) => [e.id, e.day])).toEqual([
    [3, '2026-10-24'],
    [7, '2026-10-24'],
    [8, '2026-12-05'],
  ]);
});

test('every row has exactly the columns of its table in schema.sql', () => {
  const columns = new Map<string, string[]>();
  for (const [, name, body] of schema.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g))
    columns.set(
      name!,
      body!
        .split('\n')
        .map((line) => /^\s+(\w+)\s+[A-Z]/.exec(line)?.[1])
        .filter((c): c is string => c !== undefined),
    );
  const t = convert().tables;
  expect([...columns.keys()].sort()).toEqual(Object.keys(t).sort());
  for (const [name, rows] of Object.entries(t) as [string, Tables[keyof Tables]][]) {
    expect(rows.length, name).toBeGreaterThan(0);
    for (const row of rows) expect(Object.keys(row).sort(), name).toEqual([...columns.get(name)!].sort());
  }
});
