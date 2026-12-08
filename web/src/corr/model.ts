// How your metrics move together, with no DOM: every pair's correlation over a range (the same day, or one metric
// against another the next day), the pair to explain, the findings worth reading first, and the words and numbers
// of one pair's explanation. The statistics themselves are in correlate.ts.
import {
  CONF_LABEL,
  MIN_PAIR_DAYS,
  confidenceOf,
  fmtR,
  linkWords,
  pairValues,
  partial,
  pearson,
  strength,
  type Confidence,
  type PairFacts,
} from '../correlate';
import { nameOf, type CategoryWithSlot } from '../data';
import type { Metric } from '../types';
import { isWeekend, mean, numText, plural } from '../util';
import { niceStep } from '../charts/timeSeriesPlan';

/** One pair; with a lag, `a` is read on a day and `b` on the next. */
export interface Cell {
  a: Metric;
  b: Metric;
  n: number;
  r: number | null;
  /** Enough days with both logged, and both changed. */
  ok: boolean;
  conf: Confidence | null;
}

/** A pair with a correlation to show. */
export type RealCell = Cell & { r: number; conf: Confidence };

export const cellKey = (a: Metric, b: Metric) => a.key + '|' + b.key;

/**
 * Every pair, keyed 'keyA|keyB'. On the same day each pair once (the lower triangle of the metrics in category
 * order); with a lag every metric against every one, itself included.
 */
export function cellsFor(ms: Metric[], days: string[], lag: number): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (let i = lag ? 0 : 1; i < ms.length; i++) {
    for (let j = 0; j < (lag ? ms.length : i); j++) {
      const a = ms[j]!,
        b = ms[i]!;
      const p = pairValues(a, b, days, lag);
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

const byStrength = (x: RealCell, y: RealCell) => Math.abs(y.r) - Math.abs(x.r);

/** The pair you clicked stays selected across range changes; otherwise the clearest one. */
export function selectedCell(cells: Map<string, Cell>, real: RealCell[], pair: [string, string] | null): Cell | null {
  const picked = pair && (cells.get(pair.join('|')) || cells.get(pair[1] + '|' + pair[0]));
  if (picked) return picked;
  return real.filter((c) => c.conf !== 'chance').sort(byStrength)[0] || real.slice().sort(byStrength)[0] || null;
}

export interface Findings {
  /** Nothing is clear: the strongest links are shown anyway, each could be chance. */
  nothingClear: boolean;
  together: RealCell[];
  opposite: RealCell[];
  hint: string;
}

/**
 * The handful of links worth reading first: the clearest six, at most two from within one category (two mood
 * ratings are expected to be related), split by direction. null when no pair had enough days.
 */
export function findingsOf(real: RealCell[]): Findings | null {
  if (!real.length) return null;
  let found = real.filter((c) => c.conf !== 'chance' && strength(c.r) !== 'no').sort(byStrength);
  const nothingClear = !found.length;
  if (nothingClear) found = real.slice().sort(byStrength).slice(0, 3);
  const top: RealCell[] = [];
  let same = 0;
  for (const c of found) {
    const expected = c.a.category === c.b.category;
    if (expected && same >= 2) continue;
    if (expected) same++;
    top.push(c);
    if (top.length === 6) break;
  }
  return {
    nothingClear,
    together: top.filter((c) => c.r > 0),
    opposite: top.filter((c) => c.r < 0),
    hint:
      plural(real.length, 'pair') +
      ' were compared. With that many, around ' +
      Math.max(1, Math.round(real.length * 0.05)) +
      ' would look like a pattern by pure chance, so a single result is a hint to watch, not a conclusion. ' +
      'None of these show that one thing causes the other.',
  };
}

/** A finding's title: "Sleep & Happiness", "Sleep → Happiness next day". */
export const findingTitle = (c: Cell, lag: number) =>
  nameOf(c.a) + (lag ? ' → ' : ' & ') + nameOf(c.b) + (lag ? ' next day' : '');

/** A square of the All pairs grid, in words. */
export function cellTitle(c: Cell, lag: number): string {
  return (
    nameOf(c.a) +
    (lag ? ' → next day ' : ' × ') +
    nameOf(c.b) +
    ': ' +
    (c.n < MIN_PAIR_DAYS
      ? 'only ' + plural(c.n, 'day') + ' with both logged'
      : c.r === null
        ? 'one of them never changed in this range'
        : 'r = ' +
          fmtR(c.r) +
          ' (' +
          linkWords(c.r) +
          '), ' +
          plural(c.n, 'day') +
          ' — ' +
          CONF_LABEL[c.conf!].toLowerCase())
  );
}

/** A square's colour: blue-ish or red-ish by direction, deeper when stronger, faded when it could be chance. */
export const corrFill = (r: number, faded: boolean) =>
  'color-mix(in oklab, var(--' +
  (r < 0 ? 'neg' : 'pos') +
  ') ' +
  Math.round(Math.abs(r) * (faded ? 20 : 55)) +
  '%, var(--surface))';

/** The grid's columns grouped by category: each category's name spans its own metrics. */
export function catSpans(
  cols: Metric[],
  catOf: (m: Metric) => CategoryWithSlot,
): { cat: CategoryWithSlot; n: number }[] {
  const spans: { cat: CategoryWithSlot; n: number }[] = [];
  for (const m of cols) {
    const cat = catOf(m),
      last = spans[spans.length - 1];
    if (last && last.cat === cat) last.n++;
    else spans.push({ cat, n: 1 });
  }
  return spans;
}

/** One line of "What it could mean"; a check is what the trend and weekend checks found. */
export interface Meaning {
  text: string;
  check?: boolean;
}

/** Possible readings of a link, never stated as fact, plus what the trend and weekend checks found. */
export function meaningsOf(f: PairFacts, conf: Confidence): Meaning[] {
  const { xs, ys, n, lag, ds, ts } = f;
  const r = f.r ?? 0;
  const A = f.first.label,
    B = f.second.label;
  if (strength(r) === 'no' || conf === 'chance') {
    return [
      {
        text:
          'Nothing reliable shows up here yet. That is not proof that ' +
          A +
          ' and ' +
          B +
          ' are unrelated, only that ' +
          plural(n, 'day') +
          ' cannot show a link.',
      },
      { text: 'If you expected one, keep logging and look again in a few weeks.' },
    ];
  }
  const items = lag
    ? [
        A + ' came first, which fits ' + A + ' affecting ' + B + ' the day after. The order alone does not prove it.',
        'Both may follow something that lasted several days: a stressful week, a trip, being ill.',
      ]
    : [
        A + ' may affect ' + B + '.',
        B + ' may affect ' + A + '.',
        'Something else may drive both: a busy or stressful week, weekends, being ill, travel, the weather.',
      ];
  items.push('It may be coincidence. ' + plural(n, 'day') + ' is a small sample.');
  const out: Meaning[] = items.map((text) => ({ text }));

  // Check 1: did both simply drift over the weeks?
  const rxt = pearson(xs, ts),
    ryt = pearson(ys, ts);
  if (rxt !== null && ryt !== null && Math.abs(rxt) >= 0.4 && Math.abs(ryt) >= 0.4) {
    const rp = partial(r, rxt, ryt);
    if (rp !== null) {
      out.push({
        check: true,
        text:
          'Checked: both drifted over this period. Allowing for that drift, the link is ' +
          fmtR(rp) +
          ' (' +
          linkWords(rp) +
          ') instead of ' +
          fmtR(r) +
          '.',
      });
    }
  }
  // Check 2: is it just weekends against weekdays?
  const w = ds.map((d) => (isWeekend(d) ? 1 : 0));
  const rxw = pearson(xs, w),
    ryw = pearson(ys, w);
  if (rxw !== null && ryw !== null && n >= 14) {
    const rp = partial(r, rxw, ryw);
    if (rp !== null) {
      out.push({
        check: true,
        text:
          Math.abs(rp) < Math.abs(r) / 2
            ? 'Checked: much of this follows weekends against weekdays, where both differ. Looking within each, the link drops to ' +
              fmtR(rp) +
              '.'
            : 'Checked: weekends do not explain it. Allowing for weekday against weekend, the link is still ' +
              fmtR(rp) +
              '.',
      });
    }
  }
  return out;
}

/** "How big": the direction, r, and for two numbers how much more of one went with one more of the other. */
export function sizeText(f: PairFacts, direction: string, slope: number): string {
  const { a, b } = f;
  const r = f.r ?? 0;
  let size = direction + ' r = ' + fmtR(r) + ', where 0 means no link and ±1 means perfectly in step.';
  if (a.type !== 'bool' && b.type !== 'bool' && strength(r) !== 'no') {
    const one = a.unit ? '1 ' + a.unit : a.type === 'scale' ? '1 point' : '1';
    size +=
      ' On average, ' +
      one +
      ' more ' +
      a.label +
      ' went along with ' +
      numText(b, Math.abs(slope)) +
      (slope > 0 ? ' more ' : ' less ') +
      b.label +
      '.';
  }
  return size;
}

/** "Days with Gym ✓: Happiness averages 7.6 (12 days). Days without: 6.9 (6 days)." */
export function groupSentence(g: Metric, v: Metric, gs: number[], vs: number[]): string {
  const yes = vs.filter((_, i) => gs[i] === 1),
    no = vs.filter((_, i) => gs[i] === 0);
  const part = (arr: number[]) =>
    arr.length ? numText(v, mean(arr)!) + ' (' + plural(arr.length, 'day') + ')' : 'no days';
  const gap = yes.length && no.length ? ' A difference of ' + numText(v, Math.abs(mean(yes)! - mean(no)!)) + '.' : '';
  return (
    'Days with ' + g.label + ' ✓: ' + v.label + ' averages ' + part(yes) + '. Days without: ' + part(no) + '.' + gap
  );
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

/** Axis range and ticks: a rating's full min–max, otherwise rounded around the data. */
export function axisFor(m: Metric, vals: number[]): { lo: number; hi: number; ticks: number[] } {
  const isScale = m.type === 'scale';
  let lo = isScale ? (m.min ?? 0) : Math.min(...vals),
    hi = isScale ? (m.max ?? 10) : Math.max(...vals);
  const step = niceStep(Math.max(hi - lo, 1) / 5);
  if (!isScale) {
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    if (hi === lo) hi = lo + step;
  }
  const ticks: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) ticks.push(k * step);
  return { lo, hi, ticks };
}

/** Days with the same two values share one dot, drawn bigger. */
export function groupPoints(xs: number[], ys: number[]): { x: number; y: number; n: number }[] {
  const map = new Map<string, { x: number; y: number; n: number }>();
  xs.forEach((x, i) => {
    const y = ys[i]!;
    const k = x + '|' + y;
    const p = map.get(k) || { x, y, n: 0 };
    p.n++;
    map.set(k, p);
  });
  return [...map.values()];
}
