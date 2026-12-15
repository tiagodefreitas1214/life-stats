// The correlation panel's rules: which pairs are measured, which one is explained, which findings come first, and
// the words and numbers of one pair.
import { beforeEach, expect, test } from 'vitest';
import { pairFacts } from '../correlate';
import { catOf, groupedMetrics } from '../data';
import { TEST_CONFIG } from '../testing/config';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, TO, corrLog } from './fixtures';
import {
  axisFor,
  catSpans,
  cellTitle,
  cellsFor,
  corrFill,
  findingTitle,
  findingsOf,
  groupPoints,
  groupSentence,
  meaningsOf,
  realCells,
  selectedCell,
  twoByTwo,
  type RealCell,
} from './model';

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

test('a square of the grid in words, and its colour', () => {
  const cells = cellsFor(ms(), days, 0);
  expect(cellTitle(cells.get('sleep|happy')!, 0)).toBe(
    'Sleep × Happiness: r = +1.00 (a very strong positive link), 21 days — fairly consistent',
  );
  expect(cellTitle(cells.get('sleep|coffee')!, 0)).toBe('Sleep × Coffee: one of them never changed in this range');
  expect(cellTitle(cells.get('sleep|screen')!, 1)).toBe('Sleep → next day Screen time: only 0 days with both logged');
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

test('what a link could mean: possible readings, never facts, and the weekend check', () => {
  const f = pairFacts(metric('sleep'), metric('happy'), days, 0);
  const meanings = meaningsOf(f, 'solid');
  expect(meanings.slice(0, 4).map((m) => m.text)).toEqual([
    'Sleep may affect Happiness.',
    'Happiness may affect Sleep.',
    'Something else may drive both: a busy or stressful week, weekends, being ill, travel, the weather.',
    'It may be coincidence. 21 days is a small sample.',
  ]);
  expect(meanings.slice(4).every((m) => m.check)).toBe(true);
  const next = meaningsOf(pairFacts(metric('sleep'), metric('happy'), days, 1), 'solid');
  expect(next[0]?.text).toBe(
    'Sleep came first, which fits Sleep affecting Happiness the day after. The order alone does not prove it.',
  );
  expect(meaningsOf(f, 'chance').map((m) => m.text)).toEqual([
    'Nothing reliable shows up here yet. That is not proof that Sleep and Happiness are unrelated, only that 21 days ' +
      'cannot show a link.',
    'If you expected one, keep logging and look again in a few weeks.',
  ]);
});

test('a yes/no habit against a number, and two yes/no habits', () => {
  expect(groupSentence(metric('gym'), metric('sleep'), [1, 1, 0], [8, 6, 7])).toBe(
    'Days with Gym ✓: Sleep averages 7 h (2 days). Days without: 7 h (1 day). A difference of 0 h.',
  );
  expect(groupSentence(metric('gym'), metric('sleep'), [1], [8])).toBe(
    'Days with Gym ✓: Sleep averages 8 h (1 day). Days without: no days.',
  );
  expect(twoByTwo([1, 1, 1, 0], [1, 0, 1, 0])).toEqual([
    { yes: 2, no: 1, pct: '67%' },
    { yes: 0, no: 1, pct: '0%' },
  ]);
  expect(twoByTwo([1], [1])[1]).toEqual({ yes: 0, no: 0, pct: '–' });
});

test('axes: a rating’s full range, otherwise rounded around the data; same values share a dot', () => {
  const rating = axisFor(metric('happy'), [4, 6]);
  expect([rating.lo, rating.hi]).toEqual([0, 10]);
  expect(rating.ticks.map(String)).toEqual(['0', '2', '4', '6', '8', '10']); // the first is -0, drawn as 0
  expect(axisFor(metric('sleep'), [5.5, 8.2])).toEqual({ lo: 5, hi: 9, ticks: [5, 6, 7, 8, 9] });
  expect(axisFor(metric('coffee'), [2, 2])).toEqual({ lo: 2, hi: 2.2, ticks: [2, 2.2] }); // one step wide
  expect(groupPoints([1, 1, 2], [3, 3, 3])).toEqual([
    { x: 1, y: 3, n: 2 },
    { x: 2, y: 3, n: 1 },
  ]);
});
