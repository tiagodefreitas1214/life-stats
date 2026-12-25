// Which pairs of metrics are measured and shown, with no DOM: each metric's values over a range, every pair's
// correlation (the same day, or one metric against another the next day), the pair to explain, the findings worth
// reading first, and one pair ready to describe. The numbers come from maths.ts, the words from words.ts.
//
// A value is what Stats counts (a default once its day is over, a rating by percentage on the range shown, only the
// days measured like the shown version), but a day with nothing logged at all is left out: a day you didn't open the
// app says nothing about how two metrics move together, and defaults on it would link them by themselves.
import { loggedAtAll, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import { dayValues, startIn, type Shown } from '../stats';
import { plural } from '../util';
import {
  MIN_PAIR_DAYS,
  confidenceOf,
  pairValues,
  pearson,
  strength,
  type Column,
  type Confidence,
  type PairValues,
} from './maths';

/** The days of a range and each metric's values on them, read once per range. */
export interface Columns {
  days: string[];
  of: (s: Shown) => Column;
}

/** Each metric's values over `days` (consecutive), kept as they are read. */
export function columnsOf(days: string[]): Columns {
  const kept = new Map<string, Column>();
  const from = days[0];
  const to = days.at(-1);
  const logged = days.map(loggedAtAll);
  return {
    days,
    of(s) {
      let col = kept.get(s.key);
      if (!col) {
        const start = from && to ? startIn(s.def, from, to) : null;
        const out: (number | null)[] = new Array<number | null>(days.length).fill(null);
        if (start && to) {
          const dv = dayValues(s, start, to);
          const offset = days.indexOf(start);
          dv.v.forEach((v, i) => {
            if (logged[offset + i]) out[offset + i] = v;
          });
        }
        kept.set(s.key, (col = out));
      }
      return col;
    },
  };
}

/** One pair; with a lag, `a` is read on a day and `b` on the next. */
export interface Cell {
  a: Shown;
  b: Shown;
  n: number;
  r: number | null;
  /** Enough days with both logged, and both changed. */
  ok: boolean;
  conf: Confidence | null;
}

/** A pair with a correlation to show. */
export type RealCell = Cell & { r: number; conf: Confidence };

export const cellKey = (a: Shown, b: Shown) => a.key + '|' + b.key;

/** Two metrics in the order they are read: how the second went on the days with more of the first. */
export interface Pair {
  a: Shown;
  b: Shown;
}

/** What picking a pair does. */
export type Pick = (pair: Pair) => void;

/**
 * Every pair, keyed 'keyA|keyB'. On the same day each pair once (the lower triangle of the metrics in category
 * order); with a lag every metric against every one, itself included.
 */
export function cellsFor(ms: Shown[], cols: Columns, lag: number): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (let i = lag ? 0 : 1; i < ms.length; i++) {
    for (let j = 0; j < (lag ? ms.length : i); j++) {
      const a = ms[j]!,
        b = ms[i]!;
      const p = pairValues(cols.of(a), cols.of(b), cols.days, lag);
      const r = pearson(p.xs, p.ys);
      const ok = p.n >= MIN_PAIR_DAYS && r !== null;
      cells.set(cellKey(a, b), { a, b, n: p.n, r, ok, conf: ok ? confidenceOf(r, p.n) : null });
    }
  }
  return cells;
}

/** The pairs with something to show, a metric against itself (next day) left out. */
export const realCells = (cells: Map<string, Cell>): RealCell[] =>
  [...cells.values()].filter((c): c is RealCell => c.ok && c.a !== c.b);

/**
 * Why no pair can be measured yet: there are fewer than two metrics, or how many more days a pair needs with both
 * logged. Null once one has enough of them, though both may not have changed yet.
 */
export function pairsNeed(ms: Shown[], cells: Map<string, Cell>): { metrics: true } | { days: number } | null {
  if (ms.length < 2) return { metrics: true };
  const most = Math.max(0, ...[...cells.values()].filter((c) => c.a !== c.b).map((c) => c.n));
  return most >= MIN_PAIR_DAYS ? null : { days: MIN_PAIR_DAYS - most };
}

const byStrength = (x: RealCell, y: RealCell) => Math.abs(y.r) - Math.abs(x.r);

/** A link clear enough to say: not likely to be chance, and strong enough to have a direction. */
export const isClear = (r: number, conf: Confidence | null) => conf !== 'chance' && strength(r) !== 'no';

/** A link of the list, in the order its sentence says it. */
export type Finding = RealCell & Pair;

export interface Findings {
  /** Nothing is clear: the strongest links are shown anyway, each could be chance. */
  nothingClear: boolean;
  /** The strongest first; `together` and `opposite` are the same ones by direction. */
  top: Finding[];
  together: Finding[];
  opposite: Finding[];
  hint: string;
}

/**
 * On the same day a link has no order of its own. It is said with the metric whose links are asked for second ("More
 * Sleep, more Energy" among Energy's), else a yes or no first ("Days with Gym: more Energy"), else by category. The next
 * day, the day before comes first.
 */
export function inOrder<T extends Pair>(c: T, lag: number, only: string | null): T {
  const yes = (s: Shown) => s.summary === 'yes';
  const turned = only === null ? yes(c.b) && !yes(c.a) : c.a.key === only;
  return !lag && turned ? { ...c, a: c.b, b: c.a } : c;
}

/**
 * The handful of links worth reading first: the clearest six, at most two from within one category (two mood
 * ratings are expected to be related), split by direction. With `only`, the links of that metric, and as many from its
 * own category as there are: they were asked for. null when no pair had enough days.
 */
export function findingsOf(all: RealCell[], lag = 0, only: string | null = null): Findings | null {
  const real = only === null ? all : all.filter((c) => c.a.key === only || c.b.key === only);
  if (!real.length) return null;
  let found = real.filter((c) => isClear(c.r, c.conf)).sort(byStrength);
  const nothingClear = !found.length;
  if (nothingClear) found = real.slice().sort(byStrength).slice(0, 3);
  const top: Finding[] = [];
  let same = 0;
  for (const c of found) {
    const expected = only === null && c.a.cat.key === c.b.cat.key;
    if (expected && same >= 2) continue;
    if (expected) same++;
    top.push(inOrder(c, lag, only));
    if (top.length === 6) break;
  }
  return {
    nothingClear,
    top,
    together: top.filter((c) => c.r > 0),
    opposite: top.filter((c) => c.r < 0),
    hint: t('corr.findingsHint', {
      pairs: plural(real.length, 'pair'),
      k: Math.max(1, Math.round(real.length * 0.05)),
    }),
  };
}

/** The pair that is explained: the one picked, in its order, while its metrics are there; else the clearest link. */
export function pairShown(ms: Shown[], pair: [string, string] | null, findings: Findings | null): Pair | null {
  const [a, b] = (pair ?? []).map((id) => ms.find((s) => s.key === id));
  return a && b ? { a, b } : (findings?.top[0] ?? null);
}

/** Whether `c` is the pair explained: on the same day, in either order. */
export const isPair = (c: Pair, on: Pair | null, lag: number): boolean =>
  !!on && ((c.a.key === on.a.key && c.b.key === on.b.key) || (!lag && c.a.key === on.b.key && c.b.key === on.a.key));

/**
 * A square's colour: the palette's main one when they move together, its second one when they move opposite; deeper
 * when stronger, faded when it could be chance. Never past 42%, so the number on it reads (e2e/colors.spec.ts).
 */
export const corrFill = (r: number, faded: boolean) =>
  'color-mix(in oklab, var(--' +
  (r < 0 ? 'second' : 'main') +
  ') ' +
  Math.round(Math.abs(r) * (faded ? 17 : 42)) +
  '%, var(--card))';

/** The grid's columns grouped by category: each category's name spans its own metrics. */
export function catSpans(cols: Shown[]): { cat: CategoryWithSlot; n: number }[] {
  const spans: { cat: CategoryWithSlot; n: number }[] = [];
  for (const m of cols) {
    const cat = m.cat,
      last = spans[spans.length - 1];
    if (last && last.cat.key === cat.key) last.n++;
    else spans.push({ cat, n: 1 });
  }
  return spans;
}

/** Two yes/no habits: for days with and without the first, how many had the second, and the share. */
export function twoByTwo(xs: number[], ys: number[]): { yes: number; no: number; pct: string }[] {
  const count = (x: number, y: number) => xs.filter((v, i) => v === x && ys[i] === y).length;
  return [1, 0].map((x) => {
    const yes = count(x, 1),
      all = yes + count(x, 0);
    return { yes, no: all - yes, pct: all ? Math.round((yes / all) * 100) + '%' : '–' };
  });
}

/** One pair, ready to describe: `a` is the grouping side, `b` the side described. */
export interface PairFacts extends PairValues {
  a: Shown;
  b: Shown;
  r: number | null;
  lag: number;
  color: string;
  /** The metric read on the earlier day. */
  first: Shown;
  second: Shown;
}

/**
 * One pair, ready to describe. For yes/no × number the yes/no metric becomes the grouping side.
 * With a lag, the label of the metric read on the other day says so.
 */
export function pairFacts(ma: Shown, mb: Shown, cols: Columns, lagIn: number): PairFacts {
  let a = ma,
    b = mb,
    lag = lagIn;
  if (a.version.type !== 'bool' && b.version.type === 'bool') {
    [a, b] = [b, a];
    lag = -lag;
  }
  const { xs, ys, n, ds, ts } = pairValues(cols.of(a), cols.of(b), cols.days, lag);
  const r = pearson(xs, ys);
  const f: PairFacts = {
    a,
    b,
    xs,
    ys,
    n,
    r,
    lag,
    ds,
    ts,
    color: b.color,
    first: lag < 0 ? b : a,
    second: lag < 0 ? a : b,
  };
  if (lag) {
    const word = (name: string) => t(lag > 0 ? 'corr.nextDayOf' : 'corr.dayBeforeOf', { name });
    f.b = { ...b, name: word(b.name), short: word(b.short) };
  }
  return f;
}
