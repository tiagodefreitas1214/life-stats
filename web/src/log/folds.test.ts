// What a category counts and when it is finished: the metrics that wait for an answer (required, or blank without
// one), never a yes or no or a +1 that already counts as no or 0 without a tap.
import { beforeEach, expect, test } from 'vitest';
import { setSkipped } from '../data';
import { fakeToday } from '../testing/clock';
import { defOf, logged, seedMetrics, seedStore, versionOf } from '../testing/fixtures';
import { extremes } from '../testing/extremes';
import { levelId, metricId } from '../testing/local';
import { TestMetric } from '../testing/metric';
import { countOf, isFinished, waits } from './folds';
import { cardOf, type Card, type Draft } from './model';

const DAY = '2026-12-08';
const cards = (...keys: string[]): Card[] => keys.map((k) => cardOf(defOf(k), DAY)!);
const BODY = ['sleep', 'gym', 'coffee', 'screen'];
const n = (value: number) => ({ value });

beforeEach(() => {
  fakeToday(DAY);
  seedStore();
});

test('what waits for an answer: a required metric, and an optional one that stays blank without one', () => {
  const waiting = ['sleep', 'gym', 'coffee', 'screen', 'happy', 'anger', 'read'].filter((k) =>
    waits(cards(k)[0]!.version),
  );
  // Coffee starts at 0, Anger at "None", and Reading counts as no: none of them holds its category open.
  expect(waiting).toEqual(['sleep', 'gym', 'screen', 'happy']);
});

test('the count: the answered ones of those that wait, in the draft or stored', () => {
  expect(countOf(cards(...BODY), {})).toEqual({ done: 0, total: 3 });
  expect(countOf(cards(...BODY), { [metricId('gym')]: n(0), [metricId('coffee')]: n(2) })).toEqual({
    done: 1,
    total: 3,
  });
  seedStore({ log: [logged(DAY, { sleep: 7, gym: 1, screen: 2 })] });
  expect(countOf(cards(...BODY), {})).toEqual({ done: 3, total: 3 });
  // Cleared again in the draft: not answered any more.
  expect(countOf(cards(...BODY), { [metricId('sleep')]: null })).toEqual({ done: 2, total: 3 });
});

test('a category where nothing waits counts none', () => {
  expect(countOf(cards('coffee', 'anger', 'read'), {})).toEqual({ done: 0, total: 0 });
});

test('finished: everything that waits is answered, whatever the ones with a default say', () => {
  const draft: Draft = { [metricId('sleep')]: n(7), [metricId('gym')]: n(0) };
  expect(isFinished(cards(...BODY), {})).toBe(false);
  expect(isFinished(cards(...BODY), draft)).toBe(false);
  expect(isFinished(cards(...BODY), { ...draft, [metricId('screen')]: n(2) })).toBe(true);
});

test('with only defaults in it, it is finished once every one of them was touched', () => {
  const some = cards('coffee', 'anger', 'read');
  const draft: Draft = { [metricId('coffee')]: n(1), [metricId('read')]: n(0) };
  expect(isFinished(some, {})).toBe(false);
  expect(isFinished(some, draft)).toBe(false);
  expect(isFinished(some, { ...draft, [metricId('anger')]: { level: levelId('anger', 'None') } })).toBe(true);
});

test('a skipped metric is no longer waited for, nor counted; nothing answered nor skipped is never finished', () => {
  setSkipped([{ day: DAY, metric: metricId('sleep') }]);
  expect(countOf(cards(...BODY), {})).toEqual({ done: 0, total: 2 });
  expect(isFinished(cards('sleep', 'gym'), { [metricId('gym')]: n(1) })).toBe(true);
  expect(isFinished(cards('sleep'), {})).toBe(true);
  expect(isFinished(cards('gym'), {})).toBe(false);
  expect(isFinished([], {})).toBe(false);
});

test('a paused metric holds nothing open and folds nothing; logged all the same, it counts', () => {
  const metric = (paused: boolean) => {
    const m = new TestMetric();
    m.version('2026-12-01', { type: 'bool', required: 1 });
    if (paused) m.pause('2026-12-05', null);
    return m;
  };
  const [on, off] = [metric(false), metric(true)];
  seedMetrics([on, off]);
  const both = [on, off].map((m) => cardOf(m.def, DAY)!);
  expect(countOf(both, {})).toEqual({ done: 0, total: 1 });
  expect(isFinished(both, {})).toBe(false);
  expect(isFinished(both, { [on.metric.id]: n(1) })).toBe(true);
  // Paused whole: it stays as it is, before the user does anything.
  expect(isFinished([both[1]!], {})).toBe(false);
  expect(countOf(both, { [off.metric.id]: n(1) })).toEqual({ done: 1, total: 2 });
});

test('a metric made required later waits from that day only', () => {
  seedStore({
    define: (rows) => {
      const first = versionOf(rows, 'coffee');
      rows.versions.push({
        ...first,
        id: first.id.replace(/^./, 'f'),
        valid_from: '2026-12-08',
        required: 1,
        when_blank: 'blank',
      });
      Object.assign(first, { valid_to: '2026-12-07' });
    },
  });
  expect(waits(cardOf(defOf('coffee'), '2026-12-07')!.version)).toBe(false);
  expect(waits(cardOf(defOf('coffee'), DAY)!.version)).toBe(true);
});

test('at the limits of what the app allows, the count never says more than there are', () => {
  const some = extremes(DAY);
  seedMetrics(some.map((x) => x.m));
  const all = some.map((x) => cardOf(x.m.def, DAY)!);
  expect(countOf(all, {}).done).toBe(0);
  const everything: Draft = Object.fromEntries(
    all.map((c) => [c.def.metric.id, c.levels.length ? { level: c.levels[0]!.id } : n(1)]),
  );
  const { done, total } = countOf(all, everything);
  expect(total).toBe(all.filter((c) => waits(c.version)).length);
  expect(done).toBe(total);
  expect(isFinished(all, everything)).toBe(true);
});
