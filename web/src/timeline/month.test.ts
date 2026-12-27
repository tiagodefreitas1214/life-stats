// A month in numbers: its days and the ones it is compared with, and the metrics in view before all are opened.
import { beforeEach, expect, test } from 'vitest';
import { dataStartDay } from '../data';
import { fakeToday } from '../testing/clock';
import type { TestDefs } from '../testing/definitions';
import { logged, seedStore } from '../testing/fixtures';
import { chooseMonth, currentRange } from '../stats/place';
import { deltaOf } from '../stats/cards';
import { previousRange } from '../stats/range';
import { shownOf, statOf } from '../stats';
import { DEFS as LIVE } from '../data';
import { daysTitle, IN_VIEW, inView, monthDays } from './month';

test('a month that is over is read whole, against the whole month before', () => {
  const at = monthDays('2026-11', '2026-12-07', '2026-01-01')!;
  expect(at.days).toEqual(['2026-11-01', '2026-11-30']);
  expect(at.before).toEqual(['2026-10-01', '2026-10-31']);
  expect(at.prev).toMatchObject({ from: '2026-10-01', to: '2026-10-31' });
  expect([daysTitle(at.days), daysTitle(at.before!)]).toEqual(["Nov '26", "Oct '26"]);
});

test('the one still running is read against the same days of the month before, and the heads say which', () => {
  const at = monthDays('2026-12', '2026-12-07', '2026-01-01')!;
  expect(at.days).toEqual(['2026-12-01', '2026-12-07']);
  expect(at.before).toEqual(['2026-11-01', '2026-11-07']);
  expect([daysTitle(at.days), daysTitle(at.before!)]).toEqual(['1 – 7 Dec', '1 – 7 Nov']);
  // A shorter month before gives the days it has; on its first day, one is read against one.
  expect(monthDays('2026-03', '2026-03-30', '2026-01-01')!.before).toEqual(['2026-02-01', '2026-02-28']);
  const first = monthDays('2026-12', '2026-12-01', '2026-01-01')!;
  expect(first.before).toEqual(['2026-11-01', '2026-11-01']);
  expect(daysTitle(first.days)).toBe('1 Dec');
});

test('near where the data starts: the days there are, and no change against a month with only some of them', () => {
  const started = monthDays('2026-11', '2026-12-07', '2026-10-20')!;
  expect(started.before).toEqual(['2026-10-20', '2026-10-31']);
  expect(started.prev).toBeNull();
  expect(daysTitle(started.before!)).toBe('20 – 31 Oct');
  const first = monthDays('2026-10', '2026-12-07', '2026-10-20')!;
  expect(first).toEqual({ days: ['2026-10-20', '2026-10-31'], before: null, prev: null });
  // An event from before the log: nothing to say about its month.
  expect(monthDays('2026-09', '2026-12-07', '2026-10-20')).toBeNull();
  expect(monthDays('2026-09', '2026-12-07', null)).toBeNull();
});

const metric = (key: string, more: object = {}, version: object = { type: 'number', unit: 'h' }) => ({
  key,
  category: 'body',
  metric: { name: key, summary: 'average', ...more },
  version,
});
const TRACKED: TestDefs = {
  start: '2026-01-01',
  categories: [['body', 'Body']],
  metrics: [
    metric('first'),
    metric('gone', { state: 'archived', priority: 'high' }),
    metric('quiet'), // nothing logged in November
    metric('second'),
    metric('main', { priority: 'high' }),
    metric('third'),
  ],
} as TestDefs;

beforeEach(() => fakeToday('2026-12-07'));

const seed = (keys: string[]) =>
  seedStore({
    defs: TRACKED,
    log: [
      logged('2026-10-02', { quiet: 3, ...Object.fromEntries(keys.map((k) => [k, 2])) }),
      logged('2026-11-02', Object.fromEntries(keys.map((k) => [k, 4]))),
    ],
  });
const names = (month: string) =>
  inView(monthDays(month, '2026-12-07', dataStartDay())!).map((one) => one.def.metric.name);

test('in view: the important ones first, then the user’s order, only with something logged that month', () => {
  seed(['first', 'gone', 'second', 'main', 'third']);
  expect(IN_VIEW).toBe(3);
  expect(names('2026-11')).toEqual(['main', 'first', 'second']);
  // One no longer in use comes after them all, important or not: a month from when it was in use still has it.
  seed(['first', 'gone']);
  expect(names('2026-11')).toEqual(['first', 'gone']);
  seed([]);
  expect(names('2026-11')).toEqual([]);
});

test('a figure and its change are the ones Stats has for that month', () => {
  seed(['first', 'second', 'main', 'third']);
  const at = monthDays('2026-11', '2026-12-07', dataStartDay())!;
  const [main] = inView(at);
  const def = LIVE!.metrics.find((d) => d.metric.name === 'main')!;
  chooseMonth(def, '2026-11-15');
  const range = currentRange();
  const shown = shownOf(def, range.to)!;
  const stat = statOf(shown, range.from, range.to);
  expect(main!.main).toBe(stat.main);
  expect(main!.change).toEqual(deltaOf(shown, stat, previousRange(range, '2026-12-07', dataStartDay())));
  expect(main!.change!.text).toBe('+2 h');
});
