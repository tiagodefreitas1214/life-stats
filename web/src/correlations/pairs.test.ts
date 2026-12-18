// Which pairs are measured and shown: every pair over a range, the one explained, the findings that come first, a
// square's colour, the grid's category names, and two yes/no habits as a table.
import { beforeEach, expect, test } from 'vitest';
import { catOf, groupedMetrics } from '../data';
import { TEST_CONFIG } from '../testing/config';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, TO, corrLog } from './fixtures';
import { catSpans, cellsFor, corrFill, findingsOf, realCells, selectedCell, twoByTwo, type RealCell } from './pairs';
import { findingTitle } from './words';

const metric = (key: string) => TEST_CONFIG.metrics.find((m) => m.key === key)!;
const days = listDays(FROM, TO);
const ms = () => groupedMetrics().flatMap((g) => g.metrics);

beforeEach(() => seedStore(corrLog()));

test('on the same day each pair is measured once; with a lag every metric against every one', () => {
  const same = cellsFor(ms(), days, 0);
  expect(same.size).toBe((8 * 7) / 2);
  expect(same.get('sleep|happy')).toMatchObject({ n: 21, r: 1, ok: true, conf: 'solid' });
  expect(same.get('happy|sleep')).toBeUndefined();
  expect(same.get('sleep|coffee')).toMatchObject({ n: 21, r: null, ok: false }); // coffee never changed
  expect(same.get('sleep|screen')).toMatchObject({ n: 0, ok: false });
  const next = cellsFor(ms(), days, 1);
  expect(next.size).toBe(64);
  expect(next.get('sleep|sleep')?.n).toBe(20); // each day against the next
  expect(realCells(next).some((c) => c.a === c.b)).toBe(false);
});

test('the pair you picked is explained, in either order; otherwise the clearest one', () => {
  const cells = cellsFor(ms(), days, 0);
  const real = realCells(cells);
  expect(selectedCell(cells, real, ['happy', 'sleep'])).toBe(cells.get('sleep|happy'));
  expect(selectedCell(cells, real, ['sleep', 'screen'])).toBe(cells.get('sleep|screen'));
  const clearest = selectedCell(cells, real, null);
  expect(Math.abs(clearest?.r ?? 0)).toBe(1);
});

test('findings: the clearest links by direction, at most two from within one category', () => {
  const real = realCells(cellsFor(ms(), days, 0));
  const f = findingsOf(real)!;
  expect(f.nothingClear).toBe(false);
  const all = [...f.together, ...f.opposite];
  expect(all.length).toBeLessThanOrEqual(6);
  expect(all.filter((c) => c.a.category === c.b.category).length).toBeLessThanOrEqual(2);
  expect(f.together.every((c) => c.r > 0) && f.opposite.every((c) => c.r < 0)).toBe(true);
  expect(f.together.map((c) => findingTitle(c, 0))).toContain('Sleep & Happiness');
  expect(f.hint).toMatch(new RegExp('^' + real.length + ' pairs were compared\\. With that many, around 1 would'));
  expect(findingsOf([])).toBeNull();
});

test('when nothing is clear, the three strongest are shown anyway', () => {
  const weak = (r: number): RealCell => ({ a: metric('sleep'), b: metric('happy'), n: 8, r, ok: true, conf: 'chance' });
  const f = findingsOf([weak(0.2), weak(-0.5), weak(0.3), weak(0.1)])!;
  expect(f.nothingClear).toBe(true);
  expect([...f.together, ...f.opposite].map((c) => c.r).sort()).toEqual([-0.5, 0.2, 0.3]);
});

test("a square's colour: by direction, deeper when stronger, faded when it could be chance", () => {
  expect(corrFill(-0.5, false)).toBe('color-mix(in oklab, var(--neg) 28%, var(--surface))');
  expect(corrFill(0.5, true)).toBe('color-mix(in oklab, var(--pos) 10%, var(--surface))');
});

test('category names span their own columns', () => {
  const spans = catSpans(ms().slice(0, -1), catOf);
  expect(spans.map((s) => [s.cat.key, s.n])).toEqual([
    ['body', 4],
    ['mood', 3],
  ]);
});

test('two yes/no habits: with and without the first, how many had the second, and the share', () => {
  expect(twoByTwo([1, 1, 1, 0], [1, 0, 1, 0])).toEqual([
    { yes: 2, no: 1, pct: '67%' },
    { yes: 0, no: 1, pct: '0%' },
  ]);
  expect(twoByTwo([1], [1])[1]).toEqual({ yes: 0, no: 0, pct: '–' });
});
