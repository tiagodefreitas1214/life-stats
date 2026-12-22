// Which pairs are measured and shown: every pair over a range, the one explained, the findings that come first, a
// square's colour, the grid's category names, and two yes/no habits as a table.
import { beforeEach, expect, test } from 'vitest';
import { shownOf } from '../stats';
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
  realCells,
  selectedCell,
  twoByTwo,
  type RealCell,
} from './pairs';
import { findingTitle } from './words';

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

test('the pair you picked is explained, in either order; otherwise the clearest one', () => {
  const cells = cellsFor(ms(), cols(), 0);
  const real = realCells(cells);
  const id = metricId;
  expect(selectedCell(cells, real, [id('happy'), id('sleep')])).toBe(cells.get(pairKey('sleep', 'happy')));
  expect(selectedCell(cells, real, [id('sleep'), id('screen')])).toBe(cells.get(pairKey('sleep', 'screen')));
  const clearest = selectedCell(cells, real, null);
  expect(Math.abs(clearest?.r ?? 0)).toBe(1);
});

test('findings: the clearest links by direction, at most two from within one category', () => {
  const real = realCells(cellsFor(ms(), cols(), 0));
  const f = findingsOf(real)!;
  expect(f.nothingClear).toBe(false);
  const all = [...f.together, ...f.opposite];
  expect(all.length).toBeLessThanOrEqual(6);
  expect(all.filter((c) => c.a.cat.key === c.b.cat.key).length).toBeLessThanOrEqual(2);
  expect(f.together.every((c) => c.r > 0) && f.opposite.every((c) => c.r < 0)).toBe(true);
  expect(f.together.map((c) => findingTitle(c, 0))).toContain('Sleep & Happiness');
  expect(f.hint).toMatch(new RegExp('^' + real.length + ' pairs were compared\\. With that many, around 1 would'));
  expect(findingsOf([])).toBeNull();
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
  expect(corrFill(-0.5, false)).toBe('color-mix(in oklab, var(--neg) 28%, var(--surface))');
  expect(corrFill(0.5, true)).toBe('color-mix(in oklab, var(--pos) 10%, var(--surface))');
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

test('two yes/no habits: with and without the first, how many had the second, and the share', () => {
  expect(twoByTwo([1, 1, 1, 0], [1, 0, 1, 0])).toEqual([
    { yes: 2, no: 1, pct: '67%' },
    { yes: 0, no: 1, pct: '0%' },
  ]);
  expect(twoByTwo([1], [1])[1]).toEqual({ yes: 0, no: 0, pct: '–' });
});
