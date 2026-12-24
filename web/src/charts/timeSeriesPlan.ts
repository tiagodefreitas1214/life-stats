// The over-time chart's plan, with no DOM: columns or a line over day / week / month buckets, drawn at the real
// pixel width so text stays readable on a phone, with the goal and the ideal as dashed lines that step where the
// goal changed, and the days the measurement changed marked. It answers with the shapes in the order they are
// painted, which TimeSeries.tsx turns into SVG, and the geometry the crosshair and the keyboard need.
import type { Status } from '../stats';
import { fmt, textPx } from '../util';

/** One bucket of the chart. */
export interface SeriesPoint {
  /** null: nothing logged in the bucket. */
  v: number | null;
  /** The lowest and highest day in the bucket (averages over a week or a month). */
  lo: number | null;
  hi: number | null;
  status: Status;
  /** The x label. */
  short: string;
  /** A timeline event falls in it: a small diamond along the base. */
  mark: boolean;
  /** A weekend day: shaded. */
  weekend: boolean;
  /** The first day of a month: always labelled. */
  major: boolean;
}

export interface TimeSeriesInput {
  kind: 'line' | 'columns';
  points: SeriesPoint[];
  /** The goal per bucket (null where there is none), the upper bound of "between", and the ideal target. */
  goal: (number | null)[];
  high: (number | null)[];
  ideal: (number | null)[];
  /** The words at the end of the lines: "goal 2.5 L", "ideal 3 L". */
  goalLabel: string;
  idealLabel: string;
  /** Where the measurement changed: a dashed line at the start of bucket `i`, with its words. */
  changes: { i: number; label: string }[];
  /** A smoothed line (7-day average) over the marks; null per bucket where there is too little to average. */
  trend: (number | null)[] | null;
  /** The series colour; marks with a goal status take the status colour. */
  color: string;
  yLabel: string;
  width: number;
  height: number;
  /** Width kept free on the right, so stacked charts share one plot width. */
  right: number;
  /** Value labels, and the y ticks unless tickFmt is given. */
  fmt: (v: number) => string;
  tickFmt: ((v: number) => string) | null;
  /** The y range's bounds for a rating (its own min and max). */
  min: number | null;
  max: number | null;
  /** The gradient under a line, by id. */
  gradientId: string;
}

/** An SVG element: its tag, its React props, its text, and for text its font size (scaled with the text size). */
interface Shape {
  tag: 'rect' | 'line' | 'text' | 'path' | 'circle';
  attrs: Record<string, string | number>;
  text?: string;
  style?: { fontSize: string };
}

/** A text's font size: `px` at the normal text size. */
const sized = (px: number) => ({ fontSize: textPx(px) });

export interface TimeSeriesPlan {
  width: number;
  height: number;
  shapes: Shape[];
  /** Left and top edges of the plot, its height and one bucket's width. */
  L: number;
  T: number;
  ph: number;
  bw: number;
  columns: boolean;
  /** The bucket's centre, and a value's height. */
  cx: (i: number) => number;
  y: (v: number) => number;
  /** The last bucket with a value, or -1: where the keyboard starts. */
  last: number;
}

const FILL: Partial<Record<string, string>> = {
  good: 'var(--ideal)',
  ok: 'var(--met)',
  low: 'var(--behind)',
  far: 'var(--far)',
  missed: 'var(--missed)',
};

/** A round step for axis ticks near `raw`: 1, 2 or 5 times a power of ten. */
export function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

export function timeSeriesPlan(o: TimeSeriesInput): TimeSeriesPlan {
  const pts = o.points;
  const n = pts.length;
  const trend = o.trend;
  const color = o.color;
  const fillFor = (status: string) => FILL[status] || color;
  const cols = o.kind === 'columns';
  const L = 48,
    R = o.right,
    T = 30,
    B = 32,
    H = o.height;
  const W = Math.max(o.width, n * (cols ? 22 : 18) + L + R);
  const pw = W - L - R,
    ph = H - T - B,
    bw = pw / n;

  const data: number[] = [];
  for (const p of pts) if (p.v !== null) data.push(p.v, p.lo !== null ? p.lo : p.v, p.hi !== null ? p.hi : p.v);
  if (trend) for (const v of trend) if (v !== null) data.push(v);
  const refVals = [...o.goal, ...o.high, ...o.ideal].filter((v): v is number => v !== null);
  let lo: number, hi: number, step: number;
  if (cols) {
    step = niceStep(Math.max(1, ...data, ...refVals) / 5);
    lo = 0;
    hi = Math.ceil((Math.max(1, ...data, ...refVals) * 1.08) / step) * step;
  } else {
    const all = data.concat(refVals);
    const a = Math.min(...all),
      b = Math.max(...all);
    step = niceStep(Math.max(b - a, 1) / 5);
    lo = Math.floor(a / step) * step;
    hi = Math.ceil(b / step) * step;
    if (lo === a) lo -= step; // breathing room so no dot sits on the frame
    if (hi === b) hi += step;
    if (o.min !== null) lo = Math.max(lo, o.min);
    if (o.max !== null) hi = Math.min(hi, o.max);
    if (hi <= lo) hi = lo + step;
  }
  const y = (v: number) => T + ph - ((v - lo) / (hi - lo)) * ph;
  const cx = (i: number) => L + i * bw + bw / 2;
  const f = o.fmt,
    tf = o.tickFmt || fmt;
  const shapes: Shape[] = [];
  const add = (tag: Shape['tag'], attrs: Shape['attrs']) => shapes.push({ tag, attrs });
  const addText = (attrs: Shape['attrs'], text: string, px: number) =>
    shapes.push({ tag: 'text', attrs, text, style: sized(px) });

  // Weekends as faint bands, so a weekly rhythm is visible at a glance.
  pts.forEach((p, i) => {
    if (p.weekend) add('rect', { x: L + i * bw, y: T, width: bw, height: ph, fill: 'var(--text)', opacity: '.045' });
  });

  addText({ x: 2, y: 13, fill: 'var(--quiet)' }, o.yLabel, 12);
  for (let k = Math.round(lo / step); k * step <= hi + 1e-9; k++) {
    const gy = y(k * step);
    add('line', { x1: L, x2: L + pw, y1: gy, y2: gy, stroke: 'var(--edge)' });
    addText({ x: L - 8, y: gy + 4, textAnchor: 'end', className: 'num', fill: 'var(--quiet)' }, tf(k * step), 11);
  }

  // Direct labels only where they earn their place: the latest value and the extremes.
  const withV: number[] = [];
  pts.forEach((p, i) => {
    if (p.v !== null) withV.push(i);
  });
  const value = (i: number) => pts[i]?.v ?? 0;
  const last = withV.length ? withV[withV.length - 1]! : -1;
  const labelled = last >= 0 ? [last] : [];
  if (withV.length > 2) {
    const top = withV.reduce((a, b) => (value(b) > value(a) ? b : a));
    const bottom = withV.reduce((a, b) => (value(b) < value(a) ? b : a));
    for (const i of cols ? [top] : [top, bottom]) {
      if (value(i) !== value(last) && labelled.every((j) => Math.abs(cx(i) - cx(j)) >= 40)) labelled.push(i);
    }
  }
  const labels: Shape[] = [];
  const valueLabel = (i: number, v: number, top: number) => {
    if (!labelled.includes(i)) return;
    labels.push({
      tag: 'text',
      attrs: {
        x: Math.max(L + 14, Math.min(L + pw - 14, cx(i))),
        y: top - 8,
        textAnchor: 'middle',
        className: 'num',
        fill: 'var(--text)',
        stroke: 'var(--card)',
        strokeWidth: 3,
        paintOrder: 'stroke',
      },
      text: f(v),
      style: sized(11),
    });
  };

  // A smooth path through the trend values; gaps (too few days logged) break it.
  let trendPath = '',
    trendArea = '';
  if (trend) {
    let prev = -2,
      first = -1,
      lastT = -1;
    trend.forEach((v, i) => {
      if (v === null) return;
      trendPath += (prev === i - 1 ? 'L' : 'M') + cx(i) + ',' + y(v);
      trendArea += (first < 0 ? 'M' : 'L') + cx(i) + ',' + y(v);
      if (first < 0) first = i;
      prev = lastT = i;
    });
    if (first >= 0) trendArea += 'L' + cx(lastT) + ',' + (T + ph) + 'L' + cx(first) + ',' + (T + ph) + 'Z';
  }
  const line = { fill: 'none', strokeLinejoin: 'round' };

  if (cols) {
    const w = Math.max(2, Math.min(46, bw * 0.68, bw - 2));
    const y0 = y(0);
    pts.forEach((p, i) => {
      const x = cx(i) - w / 2;
      if (p.v === null) {
        add('circle', { cx: cx(i), cy: y0 - 5, r: 1.6, fill: 'var(--quiet)' });
        return;
      }
      const top = y(p.v),
        h = y0 - top;
      if (h < 2) {
        add('rect', { className: 'col', x, y: y0 - 2, width: w, height: 2, rx: 1, fill: fillFor(p.status) });
      } else {
        const r = Math.min(4, w / 2, h);
        const d =
          'M' +
          x +
          ',' +
          y0 +
          'V' +
          (top + r) +
          'Q' +
          x +
          ',' +
          top +
          ' ' +
          (x + r) +
          ',' +
          top +
          'H' +
          (x + w - r) +
          'Q' +
          (x + w) +
          ',' +
          top +
          ' ' +
          (x + w) +
          ',' +
          (top + r) +
          'V' +
          y0 +
          'Z';
        add('path', { className: 'col', d, fill: fillFor(p.status), ...(trendPath ? { opacity: '.7' } : {}) });
      }
      valueLabel(i, p.v, Math.min(top, y0 - 2));
    });
    add('line', { x1: L, x2: L + pw, y1: y0, y2: y0, stroke: 'var(--quiet)' });
    if (trendPath) {
      const ends = { ...line, strokeLinecap: 'round', className: 'ln', pathLength: 1, d: trendPath };
      add('path', { ...ends, stroke: 'var(--card)', strokeWidth: 5 });
      add('path', { ...ends, stroke: 'var(--text)', strokeWidth: 2 });
    }
  } else {
    // Spread: a faint pill from the lowest to the highest day in each bucket.
    const sw = Math.max(4, Math.min(12, bw * 0.45));
    pts.forEach((p, i) => {
      if (p.v === null || p.hi === null || p.lo === null || p.hi - p.lo < 1e-9) return;
      add('rect', {
        x: cx(i) - sw / 2,
        y: y(p.hi),
        width: sw,
        height: y(p.lo) - y(p.hi),
        rx: sw / 2,
        fill: color,
        opacity: '.16',
      });
    });
    // Solid line between neighbouring buckets, a faint dashed one across gaps.
    let all = '',
      solid = '',
      prev = -2;
    pts.forEach((p, i) => {
      if (p.v === null) return;
      const pt = cx(i) + ',' + y(p.v);
      all += (all ? 'L' : 'M') + pt;
      solid += (prev === i - 1 ? 'L' : 'M') + pt;
      prev = i;
    });
    if (trendPath) {
      // With a trend line, the daily values step back: thin line, small dots.
      add('path', { d: trendArea, fill: 'url(#' + o.gradientId + ')' });
      add('path', { className: 'ln', pathLength: 1, d: solid, ...line, stroke: color, strokeWidth: 1, opacity: '.45' });
      pts.forEach((p, i) => {
        if (p.v === null) return;
        add('circle', {
          className: 'pt',
          cx: cx(i),
          cy: y(p.v),
          r: 3,
          fill: fillFor(p.status),
          stroke: 'var(--card)',
          strokeWidth: 1.5,
        });
        valueLabel(i, p.v, y(p.v) - 2);
      });
      add('path', {
        className: 'ln',
        pathLength: 1,
        d: trendPath,
        ...line,
        stroke: color,
        strokeWidth: 2.5,
        strokeLinecap: 'round',
      });
    } else {
      if (withV.length > 1) {
        add('path', {
          d: all + 'L' + cx(last) + ',' + (T + ph) + 'L' + cx(withV[0]!) + ',' + (T + ph) + 'Z',
          fill: 'url(#' + o.gradientId + ')',
        });
      }
      add('path', { d: all, fill: 'none', stroke: color, strokeWidth: 1.5, strokeDasharray: '3 4', opacity: '.45' });
      add('path', {
        className: 'ln',
        pathLength: 1,
        d: solid,
        ...line,
        stroke: color,
        strokeWidth: 2,
        strokeLinecap: 'round',
      });
      pts.forEach((p, i) => {
        if (p.v === null) return;
        add('circle', {
          className: 'pt',
          cx: cx(i),
          cy: y(p.v),
          r: 4,
          fill: fillFor(p.status),
          stroke: 'var(--card)',
          strokeWidth: 2,
        });
        valueLabel(i, p.v, y(p.hi !== null ? p.hi : p.v) - 2);
      });
    }
  }

  pts.forEach((p, i) => {
    if (!p.mark) return;
    add('path', {
      d: 'M' + cx(i) + ',' + (T + ph - 12) + 'l5,5l-5,5l-5,-5Z',
      fill: 'var(--text)',
      stroke: 'var(--card)',
      strokeWidth: 1.5,
    });
  });

  // The goal and the ideal: dashed, one level per bucket, joined where the goal changed.
  const steps = (vals: (number | null)[]) => {
    let d = '';
    let prev: number | null = null;
    vals.forEach((v, i) => {
      if (v === null || v < lo - 1e-9 || v > hi + 1e-9) {
        prev = null;
        return;
      }
      const yy = y(v);
      d += prev === null ? 'M' + (L + i * bw) + ',' + yy : prev !== yy ? 'V' + yy : '';
      d += 'H' + (L + (i + 1) * bw);
      prev = yy;
    });
    return d;
  };
  const dashed = { fill: 'none', strokeWidth: 1.5, strokeDasharray: '6 4' };
  for (const [vals, cls] of [
    [o.goal, 'ok'],
    [o.high, 'ok'],
    [o.ideal, 'good'],
  ] as const) {
    const d = steps(vals);
    if (d) add('path', { ...dashed, d, stroke: fillFor(cls) });
  }
  // Their words at the right end, where the lines reach it; the ideal's moved off the goal's when they are close.
  const end = (vals: (number | null)[]) => {
    const v = vals[n - 1];
    return v === null || v === undefined || v < lo - 1e-9 || v > hi + 1e-9 ? null : y(v);
  };
  const goalY = end(o.goal);
  let idealY = end(o.ideal);
  if (goalY !== null) addText({ x: L + pw + 6, y: goalY + 4, fill: 'var(--quiet)' }, o.goalLabel, 11);
  if (idealY !== null) {
    if (goalY !== null && Math.abs(idealY - goalY) < 13) idealY = goalY + (idealY < goalY ? -13 : 13);
    addText({ x: L + pw + 6, y: idealY + 4, fill: 'var(--quiet)' }, o.idealLabel, 11);
  }

  // The days the measurement changed: a dashed line where its bucket starts, and what changed.
  for (const c of o.changes) {
    if (c.i < 0 || c.i >= n) continue;
    const x = L + c.i * bw;
    add('line', { x1: x, x2: x, y1: T, y2: T + ph, stroke: 'var(--quiet)', strokeDasharray: '3 3' });
    const right = x > L + pw * 0.6;
    labels.push({
      tag: 'text',
      attrs: {
        x: right ? x - 4 : x + 4,
        y: T + 11,
        textAnchor: right ? 'end' : 'start',
        fill: 'var(--quiet)',
        stroke: 'var(--card)',
        strokeWidth: 3,
        paintOrder: 'stroke',
      },
      text: c.label,
      style: sized(11),
    });
  }
  shapes.push(...labels);

  // X labels: month starts first, then evenly spaced ones wherever there is room.
  const every = Math.max(1, Math.ceil(n / Math.max(3, Math.floor(pw / 64))));
  const wanted: number[] = [];
  pts.forEach((p, i) => {
    if (p.major && i > 0) wanted.push(i);
  });
  pts.forEach((p, i) => {
    if (i % every === 0 && !(p.major && i > 0)) wanted.push(i);
  });
  const placed: number[] = [];
  for (const i of wanted) if (placed.every((j) => Math.abs(cx(i) - cx(j)) >= 54)) placed.push(i);
  for (const i of placed) {
    const p = pts[i]!;
    const major = p.major && i > 0;
    if (major) add('line', { x1: L + i * bw, x2: L + i * bw, y1: T + ph, y2: T + ph + 6, stroke: 'var(--quiet)' });
    addText(
      {
        x: cx(i),
        y: H - 9,
        textAnchor: 'middle',
        className: 'num',
        fill: major ? 'var(--text)' : 'var(--quiet)',
        ...(major ? { fontWeight: '500' } : {}),
      },
      p.short,
      11,
    );
  }

  return { width: W, height: H, shapes, L, T, ph, bw, columns: cols, cx, y, last };
}
