// The drawing of a pair, planned with no DOM (docs/specs/design/stats-patterns.md, "How your metrics move together"):
// the second metric up the height, over the first one's answers as columns, or along its numbers as a line of a few
// groups with the middle half of their days as a band; or one dot for each day, packed side by side, so no day hides
// another. PairChart.tsx turns the plan into SVG.
import { answerAt, FEW, type Group } from '../correlations/groups';
import { widthOf } from './linePlan';
import { niceStep, scaleOf, smooth, ticksOf, type Point } from './scale';

/** One metric's axis: its limits, whether it adds up (so it starts at 0), and how its numbers are written. */
export interface PairAxis {
  min: number | null;
  max: number | null;
  zero: boolean;
  /** Its days are whole numbers, cups or times: no half between two on the axis. */
  whole: boolean;
  tick: (v: number) => string;
}

export interface PairInput {
  width: number;
  /** The text size setting. */
  text: number;
  groups: readonly Group[];
  /** The first metric's answers, a column for each; null along its numbers. */
  answers: readonly number[] | null;
  /** The value over each group, short. */
  over: (g: Group) => string;
  /** The groups show the share of their days, from none of them to all. */
  share: boolean;
  x: PairAxis;
  y: PairAxis;
  /** Every day, for a dot each; null for the groups alone. */
  days: { xs: readonly number[]; ys: readonly number[]; rows: readonly number[] | null } | null;
}

export interface PairPlace {
  /** Its middle, and how high its value is; null where the height is answers. */
  x: number;
  y: number | null;
  /** The middle half of its days, or a share's bar from the floor. */
  band: { x: number; y: number; w: number; h: number } | null;
  /** Too few days to trust: drawn pale. */
  few: boolean;
  over: { y: number; text: string } | null;
}

export interface PairPlan {
  width: number;
  height: number;
  x0: number;
  x1: number;
  top: number;
  base: number;
  ticksY: { y: number; text: string }[];
  ticksX: { x: number; text: string }[];
  /** The second metric's answers, each a row: where it starts, and where its name goes. */
  rows: { y: number; name: number }[];
  places: PairPlace[];
  /** Through the groups along a number, with the band round it; '' over columns. */
  curve: string;
  band: string;
  /** Half the width of a column's mark. */
  half: number;
  dots: string;
  dot: number;
}

const HEIGHT = 300;
/** A row of answers is at least this high: its name, and under it a few lines of dots. */
const ROW = 58;
/** A dot, with its room round it; and how small it may get before the days run into each other. */
const DOT = 7.5;
const SMALLEST = 1.2;

export function pairPlan(o: PairInput): PairPlan {
  const { width: W, text, groups, answers, share, days } = o;
  const rows = days?.rows ?? null;
  const top = 10;
  const H = rows ? Math.max(HEIGHT, rows.length * ROW * Math.max(1, text * 0.9) + 40) : HEIGHT;
  const base = H - (answers ? 4 : 12 + 14 * text);

  // Up the height: a share from none to all of the days, else what is drawn, in round numbers.
  const drawn = [
    ...groups.map((g) => g.value),
    ...(days && !rows ? days.ys : groups.flatMap((g) => (g.half ? [g.half.lo, g.half.hi] : []))),
  ];
  const up = share && !rows ? { lo: 0, hi: 1, step: 0.25 } : scaleOf(drawn.length ? drawn : [0, 1], o.y);
  const rowHeight = rows ? (base - top) / rows.length : 0;
  const nameHeight = 20 * text;
  const y = (v: number) =>
    rows
      ? base - (answerAt(rows, v) + 0.5) * rowHeight + nameHeight / 2
      : base - ((v - up.lo) / (up.hi - up.lo)) * (base - top);
  const ticksY = rows ? [] : ticksOf(up).map((v) => ({ y: y(v), text: share ? Math.round(v * 100) + '%' : o.y.tick(v) })); // prettier-ignore

  const x0 = rows ? 0 : Math.round(Math.max(26, ...ticksY.map((q) => widthOf(q.text, text) + (share ? 16 : 10))));
  const x1 = W - 4;
  // Across: a column for each answer, or the numbers there are, with room for the first and the last.
  const slot = (x1 - x0) / Math.max(1, answers?.length ?? 1);
  const all = days ? days.xs : groups.map((g) => g.at);
  const [from, to] = [Math.min(...all), Math.max(...all)];
  const pad = Math.min(22, (x1 - x0) * 0.06);
  const x = (v: number) =>
    answers ? x0 + (answerAt(answers, v) + 0.5) * slot : x0 + pad + ((v - from) / (to - from || 1)) * (x1 - x0 - 2 * pad); // prettier-ignore

  const half = answers ? Math.min(44, slot * 0.34) : 0;
  const places = groups.map((g): PairPlace => {
    const [px, at] = [x(g.at), rows ? null : y(g.value)];
    let band: PairPlace['band'] = null;
    if (answers && at !== null && !days) {
      const [high, low] = g.half ? [y(g.half.hi), y(g.half.lo)] : [at, base];
      if (low > high) band = { x: px - half, y: high, w: 2 * half, h: low - high };
    }
    const text2 = o.over(g);
    const fits = answers && !days && at !== null && widthOf(text2, text) <= slot - 4;
    const highest = Math.min(at ?? 0, band?.y ?? Infinity);
    // Over the mark, or under its line where that would leave the picture.
    const over = fits ? { y: highest - 9 < top + 4 * text ? at + 18 * text : highest - 9, text: text2 } : null;
    return { x: px, y: at, band, few: g.n < FEW, over };
  });

  let curve = '';
  let band = '';
  if (!answers && !rows) {
    curve = smooth(places.map((p): Point => [p.x, p.y!]));
    if (!days && groups.every((g) => g.half)) {
      const high = groups.map((g, i): Point => [places[i]!.x, y(g.half!.hi)]);
      const low = groups.map((g, i): Point => [places[i]!.x, y(g.half!.lo)]).reverse();
      band = smooth(high) + smooth(low).replace('M', 'L') + 'Z';
    }
  }

  const { d: dots, size: dot } = days
    ? dotsOf(
        days.xs.map((v, i): Point => [x(v), y(days.ys[i]!)]),
        answers ? slot * 0.86 : 0,
        rows ? rowHeight - nameHeight - 6 : 0,
      )
    : { d: '', size: 0 };

  return {
    width: W,
    height: H,
    x0,
    x1,
    top,
    base,
    ticksY,
    ticksX: answers ? [] : numbersAcross(from, to, x, o.x, (x1 - x0) / (64 * text)),
    rows: rows ? rows.map((_, i) => ({ y: base - (i + 1) * rowHeight, name: base - (i + 1) * rowHeight + 15 * text })) : [], // prettier-ignore
    places,
    curve,
    band,
    half,
    dots,
    dot,
  };
}

/** The round numbers between two ends, no more than fit; the ends themselves when nothing round is between them. */
function numbersAcross(from: number, to: number, x: (v: number) => number, { tick, whole }: PairAxis, most: number) {
  if (to <= from) return [{ x: x(from), text: tick(from) }];
  const step = Math.max(whole ? 1 : 0, niceStep((to - from) / Math.max(2, Math.min(7, Math.floor(most)))));
  const at = ticksOf({ lo: from, hi: to, step });
  return (at.length > 1 ? at : [from, to]).map((v) => ({ x: x(v), text: tick(v) }));
}

/** The room along one axis: its places are far enough apart to pack days in, or they are read to the nearest dot. */
function placesOn(at: readonly number[], given: number): { room: number; to: (v: number) => number } {
  if (given) return { room: Math.max(DOT, given), to: (v) => v };
  const sorted = [...new Set(at.map((v) => Math.round(v * 10) / 10))].sort((a, b) => a - b);
  const gap = Math.min(...sorted.slice(1).map((v, i) => v - sorted[i]!));
  if (gap >= 2 * DOT) return { room: Math.min(120, gap * 0.8), to: (v) => v };
  return { room: DOT, to: (v) => Math.round(v / DOT) * DOT };
}

/**
 * A dot for each day: the days of one place are packed in rows round it, in the room it has, all the dots of the same
 * size, so a bigger block is more days. Along two crowded axes, where a place has no room of its own, they are a small
 * spiral round their own point.
 */
function dotsOf(points: readonly Point[], givenX: number, givenY: number): { d: string; size: number } {
  const [across, down] = [placesOn(points.map((p) => p[0]), givenX), placesOn(points.map((p) => p[1]), givenY)]; // prettier-ignore
  const crowded = across.room === DOT && down.room === DOT;
  const blocks = new Map<string, { at: Point; n: number }>();
  for (const [px, py] of points) {
    const at: Point = crowded ? [px, py] : [across.to(px), down.to(py)];
    const key = Math.round(at[0]) + ' ' + Math.round(at[1]);
    const block = blocks.get(key);
    if (block) block.n++;
    else blocks.set(key, { at, n: 1 });
  }
  let d = '';
  const put = (x: number, y: number) => (d += `M${x.toFixed(1)} ${y.toFixed(1)}h.01`);
  if (crowded) {
    for (const { at, n } of blocks.values()) {
      const out = Math.min(3.4, 11 / Math.sqrt(n));
      for (let i = 0; i < n; i++) put(at[0] + out * Math.sqrt(i) * Math.cos(i * 2.4), at[1] + out * Math.sqrt(i) * Math.sin(i * 2.4)); // prettier-ignore
    }
    return { d, size: DOT - 1.5 };
  }
  // The largest dots with which the fullest place still fits.
  const most = Math.max(0, ...[...blocks.values()].map((b) => b.n));
  const fit = (size: number) => [Math.max(1, Math.floor(across.room / size)), Math.max(1, Math.floor(down.room / size))] as const; // prettier-ignore
  let size = DOT;
  while (size > SMALLEST && fit(size)[0] * fit(size)[1] < most) size *= 0.96;
  const [wide, high] = fit(size);
  for (const { at, n } of blocks.values()) {
    const columns = Math.min(wide, Math.max(Math.ceil(n / high), Math.ceil(Math.sqrt((n * across.room) / down.room))));
    const lines = Math.ceil(n / columns);
    for (let i = 0; i < n; i++) {
      const line = Math.floor(i / columns);
      const here = line === lines - 1 ? n - line * columns : columns;
      put(at[0] + ((i % columns) - (here - 1) / 2) * size, at[1] + (line - (lines - 1) / 2) * size);
    }
  }
  return { d, size: size * 0.8 };
}
