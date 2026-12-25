// Which pairs are measured and shown: every pair over a range, the one explained, the findings that come first, a
// square's colour, and the grid's category names.
import { beforeEach, expect, test } from 'vitest';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, logged, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { addDays, listDays } from '../util';
import { FROM, TO, allShown, corrLog, pairKey, shownAt } from './fixtures';
import {
  catSpans,
  cellsFor,
  columnsOf,
  corrFill,
  findingsOf,
  inOrder,
  isPair,
  pairFacts,
  pairShown,
  realCells,
  type Pair,
  type RealCell,
} from './pairs';

const cols = () => columnsOf(listDays(FROM, TO));
const ms = allShown;

beforeEach(() => seedStore(corrLog()));

test('on the same day each pair is measured once; with a lag every metric against every one', () => {
  const same = cellsFor(ms(), cols(), 0);
  expect(same.size).toBe((8 * 7) / 2);
  expect(same.get(pairKey('sleep', 'happy'))).toMatchObject({ n: 21, r: 1, ok: true, conf: 'solid' });
  expect(same.get(pairKey('happy', 'sleep'))).toBeUndefined();
  expect(same.get(pairKey('sleep', 'coffee'))).toMatchObject({ n: 21, r: null, ok: false }); // coffee never changed
  expect(same.get(pairKey('sleep', 'screen'))).toMatchObject({ n: 0, ok: false });
  const next = cellsFor(ms(), cols(), 1);
  expect(next.size).toBe(64);
  expect(next.get(pairKey('sleep', 'sleep'))?.n).toBe(20); // each day against the next
  expect(realCells(next).some((c) => c.a === c.b)).toBe(false);
});

const names = (p: Pair | null | undefined) => p && [p.a.name, p.b.name];

test('the pair you picked is explained, in your order, also the same metric twice; otherwise the clearest link', () => {
  const all = ms();
  const findings = findingsOf(realCells(cellsFor(all, cols(), 0)));
  const shown = (a: string, b: string) => names(pairShown(all, [metricId(a), metricId(b)], findings));
  expect(shown('happy', 'sleep')).toEqual(['Happiness', 'Sleep']);
  expect(shown('sleep', 'screen')).toEqual(['Sleep', 'Screen time']); // never logged together: it is explained too
  expect(shown('sleep', 'sleep')).toEqual(['Sleep', 'Sleep']);
  const clearest = pairShown(all, null, findings);
  expect(clearest).toBe(findings!.top[0]);
  expect(Math.abs(findings!.top[0]!.r)).toBe(1);
  expect(pairShown(all, [metricId('sleep'), 'gone'], findings)).toBe(clearest);
  expect(pairShown(all, null, null)).toBeNull();
});

test('a link has a yes or no first, the metric asked for second, and the day before first the next day', () => {
  const pair = { a: shownAt('sleep'), b: shownAt('gym') };
  expect(names(inOrder(pair, 0, null))).toEqual(['Gym', 'Sleep']);
  expect(names(inOrder(pair, 0, metricId('gym')))).toEqual(['Sleep', 'Gym']);
  expect(names(inOrder(pair, 0, metricId('sleep')))).toEqual(['Gym', 'Sleep']);
  expect(names(inOrder(pair, 1, null))).toEqual(['Sleep', 'Gym']);
  expect(names(inOrder(pair, 1, metricId('sleep')))).toEqual(['Sleep', 'Gym']);
  const turned = { a: pair.b, b: pair.a };
  expect(isPair(pair, turned, 0)).toBe(true); // the same link on the same day
  expect(isPair(pair, turned, 1)).toBe(false); // another one the next day
  expect(isPair(pair, null, 0)).toBe(false);
});

test('findings: the clearest links by direction, at most two from within one category', () => {
  const real = realCells(cellsFor(ms(), cols(), 0));
  const f = findingsOf(real)!;
  expect(f.nothingClear).toBe(false);
  const all = [...f.together, ...f.opposite];
  expect(all.length).toBeLessThanOrEqual(6);
  expect(all.filter((c) => c.a.cat.key === c.b.cat.key).length).toBeLessThanOrEqual(2);
  expect(f.together.every((c) => c.r > 0) && f.opposite.every((c) => c.r < 0)).toBe(true);
  expect(f.together.map(names)).toContainEqual(['Sleep', 'Happiness']);
  expect(f.hint).toMatch(new RegExp('^' + real.length + ' pairs were compared\\. With that many, around 1 would'));
  expect(findingsOf([])).toBeNull();
});

test('the links of one metric: only its own, with it second, and none left out for its category', () => {
  const real = realCells(cellsFor(ms(), cols(), 0));
  const f = findingsOf(real, 0, metricId('happy'))!;
  expect(f.top.length).toBeGreaterThan(0);
  expect(f.top.every((c) => c.b.name === 'Happiness')).toBe(true);
  const like = (b: Shown, r: number): RealCell => ({ a: shownAt('happy'), b, n: 40, r, ok: true, conf: 'solid' });
  const mood = [0.9, 0.8, 0.7, 0.6].map((r) => like(shownAt('energy'), r));
  expect(findingsOf(mood)!.top).toHaveLength(2); // of all the metrics, two from within one category
  expect(findingsOf(mood, 0, metricId('happy'))!.top).toHaveLength(4);
  expect(findingsOf(real, 0, metricId('screen'))).toBeNull(); // never logged
});

test('when nothing is clear, the three strongest are shown anyway', () => {
  const weak = (r: number): RealCell => ({
    a: shownAt('sleep'),
    b: shownAt('happy'),
    n: 8,
    r,
    ok: true,
    conf: 'chance',
  });
  const f = findingsOf([weak(0.2), weak(-0.5), weak(0.3), weak(0.1)])!;
  expect(f.nothingClear).toBe(true);
  expect([...f.together, ...f.opposite].map((c) => c.r).sort()).toEqual([-0.5, 0.2, 0.3]);
});

test("a square's colour: by direction, deeper when stronger, faded when it could be chance", () => {
  expect(corrFill(-0.5, false)).toBe('color-mix(in oklab, var(--second) 21%, var(--card))');
  expect(corrFill(0.5, true)).toBe('color-mix(in oklab, var(--main) 9%, var(--card))');
});

test('category names span their own columns', () => {
  const spans = catSpans(ms().slice(0, -1));
  expect(spans.map((s) => [s.cat.label, s.n])).toEqual([
    ['Body', 4],
    ['Mood', 3],
  ]);
});

test('days with nothing logged at all are left out: two +1 metrics that both read 0 on them link no more', () => {
  fakeToday('2027-01-10');
  const plusOne = (key: string, name: string) => ({
    key,
    metric: { name, summary: 'total' as const },
    version: { type: 'number' as const, input: 'increment' as const, increment: 1, when_blank: 'default' as const },
  });
  const start = '2026-11-01';
  // 60 days; on 10 of them both were tapped, with no link between them. On the other 50 both read their default 0.
  const a = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5];
  const b = [1, 2, 3, 4, 5, 5, 4, 3, 2, 1]; // r = 0 on these days; with the 50 empty ones it would be +0.79
  seedStore({
    defs: { start, metrics: [plusOne('cups', 'Cups'), plusOne('glasses', 'Glasses')] },
    log: a.map((n, i) => logged(addDays(start, i * 6), {}, { cups: n, glasses: b[i]! })),
  });
  const days = listDays(start, addDays(start, 59));
  const shown = ['cups', 'glasses'].map((k) => shownOf(defOf(k), days.at(-1)!)!);
  const cell = cellsFor(shown, columnsOf(days), 0).get(pairKey('cups', 'glasses'));
  expect(cell?.n).toBe(10);
  expect(Math.abs(cell?.r ?? 1)).toBeLessThan(0.1);
  expect(findingsOf(realCells(new Map([[pairKey('cups', 'glasses'), cell!]])))?.nothingClear).toBe(true);
});

test('a pair keeps its order, whatever its kinds; the next day, the first is read on the day before', () => {
  const pair = { a: shownAt('sleep'), b: shownAt('gym') };
  const same = pairFacts(pair, cols(), 0);
  expect([same.a.name, same.b.name, same.n, same.lag]).toEqual(['Sleep', 'Gym', 21, 0]);
  expect([same.ds[0], same.xs[0], same.ys[0]]).toEqual([FROM, 6, 1]);
  const next = pairFacts(pair, cols(), 1);
  expect([next.n, next.ds[0], next.xs[0], next.ys[0]]).toEqual([20, FROM, 6, 0]); // Gym of the second day
});
