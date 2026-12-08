// The Log tab's rules: the values a day starts with, the controls' arithmetic, the "This week" line, the counts, what a
// save sends, and the status words.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { setConfig, setEntries, setWeekStart } from '../data';
import type { Metric } from '../types';
import { LOG_CONFIG } from './fixtures';
import {
  clamp,
  dayEyebrow,
  doneCount,
  draftFor,
  isSlider,
  saveStateText,
  sliderStart,
  snap,
  stepBy,
  toggleText,
  valuesToSave,
  weekLine,
} from './model';

const metric = (key: string): Metric => LOG_CONFIG.metrics.find((m) => m.key === key)!;

beforeEach(() => {
  setConfig(LOG_CONFIG);
  setEntries([]);
});

afterEach(() => {
  setWeekStart('monday');
});

test('a new day: yes/no as not done, emptyValue where there is one (the first level), everything else blank', () => {
  expect(draftFor(LOG_CONFIG.metrics, undefined)).toEqual({
    sleep: null,
    gym: false,
    coffee: 0,
    screen: null,
    happy: null,
    energy: null,
    anger: 0,
    read: false,
  });
});

test('a saved day: its values; an unanswered yes/no stays unanswered; a yes stored in a level reads as its level', () => {
  const draft = draftFor(LOG_CONFIG.metrics, { day: '2026-12-07', values: { sleep: 7.5, anger: true, read: true } });
  expect(draft).toMatchObject({ sleep: 7.5, gym: null, read: true, anger: 2, coffee: 0 });
  expect(draftFor([metric('anger')], { day: '2026-12-07', values: { anger: false } })).toEqual({ anger: 0 });
});

test('− and + move one step, blank counts as 0, decimals stay exact, and min and max hold', () => {
  expect(stepBy(metric('sleep'), 7.5, 1)).toBe(8);
  expect(stepBy(metric('sleep'), null, 1)).toBe(0.5);
  expect(stepBy(metric('coffee'), null, -1)).toBe(0);
  expect(stepBy(metric('coffee'), 20, 1)).toBe(20);
  const water: Metric = { key: 'water', label: 'Water', type: 'number', step: 0.1, stat: 'sum' };
  expect(stepBy(water, 0.2, 1)).toBe(0.3);
  expect(clamp(30, metric('sleep'))).toBe(24);
  expect(clamp(-1, metric('sleep'))).toBe(0);
});

test('fine ratings are sliders that snap to their steps and wait in the middle; whole ones are buttons', () => {
  expect(isSlider(metric('happy'))).toBe(true);
  expect(isSlider(metric('energy'))).toBe(false);
  expect(snap(metric('happy'), 5.1)).toBe(5);
  expect(snap(metric('happy'), 5.2)).toBe(5.25);
  expect(snap(metric('happy'), 11)).toBe(10);
  expect(sliderStart(metric('happy'))).toBe(5);
  expect(sliderStart({ ...metric('happy'), min: 1 })).toBe(5.5);
});

test("the yes/no button's words, the config's own when it has them", () => {
  expect(toggleText(metric('gym'), false)).toBe('Not done — tap if you did');
  expect(toggleText(metric('gym'), null)).toBe('Not done — tap if you did');
  expect(toggleText(metric('gym'), true)).toBe('✓ Done');
  expect(toggleText(metric('read'), true)).toBe('Read today');
});

test('Today, Yesterday, then days ago', () => {
  expect(dayEyebrow('2026-12-08', '2026-12-08')).toBe('Today');
  expect(dayEyebrow('2026-12-07', '2026-12-08')).toBe('Yesterday');
  expect(dayEyebrow('2026-11-28', '2026-12-08')).toBe('10 days ago');
});

test('the This week line counts the saved days of the week and the unsaved draft of the open day', () => {
  setEntries([
    { day: '2026-12-06', values: { sleep: 4, gym: true, coffee: 9 } }, // the Sunday before: another week
    { day: '2026-12-07', values: { sleep: 7, gym: true, coffee: 3 } },
  ]);
  const draft = { ...draftFor(LOG_CONFIG.metrics, undefined), sleep: 9, gym: true, coffee: 2 };
  expect(weekLine(metric('sleep'), '2026-12-08', draft).text).toBe('This week: average 8 h · target 8 h');
  expect(weekLine(metric('gym'), '2026-12-08', draft).text).toBe('This week: 2 days · target 3 days · floor 2 days');
  expect(weekLine(metric('coffee'), '2026-12-08', draft).text).toBe('This week: 5 cups · limit 14 cups');
  expect(weekLine(metric('happy'), '2026-12-08', draft).text).toBe('This week: no ratings yet');
  expect(weekLine(metric('screen'), '2026-12-08', { ...draft, screen: 3.75 }).text).toBe(
    'This week: average 3 h 45 min',
  );
  expect(weekLine(metric('sleep'), '2026-12-08', draft).stat.status).toBe('good');
});

test('with weeks starting on Sunday, the This week line counts from the Sunday', () => {
  setWeekStart('sunday');
  setEntries([
    { day: '2026-12-06', values: { sleep: 4, gym: true, coffee: 9 } }, // Sunday: now this week
    { day: '2026-12-07', values: { sleep: 7, gym: true, coffee: 3 } },
  ]);
  const draft = { ...draftFor(LOG_CONFIG.metrics, undefined), sleep: 10, gym: true, coffee: 2 };
  expect(weekLine(metric('sleep'), '2026-12-08', draft).text).toBe('This week: average 7 h · target 8 h');
  expect(weekLine(metric('gym'), '2026-12-08', draft).text).toBe('This week: 3 days · target 3 days · floor 2 days');
  expect(weekLine(metric('coffee'), '2026-12-08', draft).text).toBe('This week: 14 cups · limit 14 cups');
});

test('a category counts its done yes/no habits and filled-in values; some metrics opt out', () => {
  const draft = { ...draftFor(LOG_CONFIG.metrics, undefined), gym: true, read: true };
  const mood = LOG_CONFIG.metrics.filter((m) => m.category === 'mood');
  expect(doneCount(mood, draft)).toEqual({ done: 1, total: 3 }); // anger's first level counts; reading doesn't count
  const body = LOG_CONFIG.metrics.filter((m) => m.category === 'body');
  expect(doneCount(body, draft)).toEqual({ done: 2, total: 4 }); // gym and coffee's 0
});

test('a save names every metric of the config, blank as null, so an old page cannot blank a metric it lacks', () => {
  const values = valuesToSave(LOG_CONFIG.metrics, { sleep: 7, gym: false, coffee: 0, anger: 1 });
  expect(Object.keys(values).sort()).toEqual(LOG_CONFIG.metrics.map((m) => m.key).sort());
  expect(values).toMatchObject({ sleep: 7, gym: false, coffee: 0, anger: 1, happy: null, read: null });
});

test("the status line's words", () => {
  expect(saveStateText({ kind: 'none' })).toBe('Not logged yet');
  expect(saveStateText({ kind: 'stored', at: '2026-12-07T10:15:00' })).toBe('✓ Saved on 7 Dec at 10:15');
  expect(saveStateText({ kind: 'saving' })).toBe('Saving…');
  expect(saveStateText({ kind: 'saved', day: '2026-12-06', at: '2026-12-08T09:05:00' })).toBe(
    '✓ Saved for 6 Dec at 09:05',
  );
  expect(saveStateText({ kind: 'failed', message: "can't reach the tracker server" })).toBe(
    "Not saved: can't reach the tracker server",
  );
  expect(saveStateText({ kind: 'deleted' })).toBe('Deleted');
  expect(saveStateText({ kind: 'deleteFailed', message: 'busy' })).toBe('Not deleted: busy');
});
