// The over-time chart: columns or a line drawn at the real pixel width (timeSeriesPlan.ts plans it), with a crosshair
// that follows the pointer, a tooltip per bucket, and ← / → to walk the buckets from the keyboard. Stacked charts
// share one crosshair through `active`.
import { createElement, memo, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { hideTip, showTip, tipProps } from './tip';
import { timeSeriesPlan, type TimeSeriesInput } from './timeSeriesPlan';

export interface TimeSeriesProps extends Omit<TimeSeriesInput, 'gradientId'> {
  aria: string;
  tips: (i: number) => ReactNode;
  /** Draw the lines and grow the columns in (a new metric or range), not on a resize. */
  animate: boolean;
  /** The bucket under the crosshair, in this chart or one stacked with it; null for none. */
  active: number | null;
  onHover: (i: number | null) => void;
}

/** The marks, drawn once per plan: moving the crosshair redraws only the crosshair. */
const Marks = memo(function Marks({ plan }: { plan: ReturnType<typeof timeSeriesPlan> }) {
  return plan.shapes.map((s, k) => createElement(s.tag, { key: k, ...s.attrs, style: s.style }, s.text));
});

export function TimeSeries(p: TimeSeriesProps) {
  const id = 'ts' + useId().replace(/\W/g, '');
  const { kind, points, goal, high, ideal, goalLabel, idealLabel, changes, trend, color, yLabel } = p;
  const { width, height, right, fmt, tickFmt, min, max } = p;
  const plan = useMemo(
    () =>
      timeSeriesPlan({
        kind,
        points,
        goal,
        high,
        ideal,
        goalLabel,
        idealLabel,
        changes,
        trend,
        color,
        yLabel,
        width,
        height,
        right,
        fmt,
        tickFmt,
        min,
        max,
        gradientId: id,
      }),
    [
      kind,
      points,
      goal,
      high,
      ideal,
      goalLabel,
      idealLabel,
      changes,
      trend,
      color,
      yLabel,
      width,
      height,
      right,
      fmt,
      tickFmt,
      min,
      max,
      id,
    ],
  );
  const box = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(-1); // the bucket the keyboard walks from: the last one pointed at
  const n = points.length;
  const { L, T, ph, bw, cx, y, columns: cols, last } = plan;

  const enter = (i: number) => {
    setCur(i);
    p.onHover(i);
  };
  const leave = () => p.onHover(null);

  // Keyboard: focus the chart, then ← / → walk the buckets with the same tooltip as hovering.
  function keyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      hideTip();
      return;
    }
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    const node = box.current;
    if (!dir || !node) return;
    e.preventDefault();
    hideTip();
    const i = cur < 0 ? (last >= 0 ? last : 0) : Math.max(0, Math.min(n - 1, cur + dir));
    enter(i);
    const x = cx(i);
    if (x < node.scrollLeft + L) node.scrollLeft = x - L - bw;
    else if (x > node.scrollLeft + node.clientWidth - 20) node.scrollLeft = x - node.clientWidth + 40;
    const r = node.getBoundingClientRect();
    // After the frame, so the scroll this may have caused doesn't hide the tooltip again.
    requestAnimationFrame(() => showTip(p.tips(i), r.left + x - node.scrollLeft, r.top + T + 24, leave));
  }

  const a = p.active !== null && p.active >= 0 && p.active < n ? p.active : null;
  const v = a === null ? null : (points[a]?.v ?? null);
  const shown = (on: boolean) => (on ? 'visible' : 'hidden');
  return (
    <div
      className={'tschart' + (p.animate ? ' enter' : '')}
      tabIndex={0}
      ref={box}
      onKeyDown={keyDown}
      onBlur={hideTip}
      {...tipProps({ tips: p.tips, onIndex: enter, onLeave: leave })}
    >
      <svg
        width={plan.width}
        height={plan.height}
        viewBox={'0 0 ' + plan.width + ' ' + plan.height}
        role="img"
        aria-label={p.aria}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <Marks plan={plan} />
        {/* The hover layer: a band (columns) or a guide line and a ringed point (lines), then the hit areas. */}
        {cols ? (
          <rect
            className="guide"
            x={a === null ? 0 : L + a * bw}
            y={T}
            width={bw}
            height={ph}
            fill="var(--fg)"
            opacity=".07"
            visibility={shown(a !== null)}
          />
        ) : (
          <>
            <line
              className="guide"
              x1={a === null ? 0 : cx(a)}
              x2={a === null ? 0 : cx(a)}
              y1={T}
              y2={T + ph}
              stroke="var(--muted)"
              visibility={shown(a !== null)}
            />
            <circle
              className="hl"
              r="6.5"
              {...(a !== null && v !== null ? { cx: cx(a), cy: y(v) } : {})}
              fill="var(--surface)"
              stroke={color}
              strokeWidth="2.5"
              visibility={shown(a !== null && v !== null)}
            />
          </>
        )}
        <HitAreas n={n} L={L} T={T} bw={bw} ph={ph} />
      </svg>
    </div>
  );
}

const HitAreas = memo(function HitAreas(p: { n: number; L: number; T: number; bw: number; ph: number }) {
  return Array.from({ length: p.n }, (_, i) => (
    <rect key={i} data-i={i} x={p.L + i * p.bw} y={p.T} width={p.bw} height={p.ph} fill="transparent" />
  ));
});
