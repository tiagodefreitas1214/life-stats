// The small trend on a Stats card: a line (averages) or columns (totals and rates) across the range, or for yes/no
// habits and levels over single days one square per day, with the day in its tooltip.
import type { Spark } from '../stats/cards';
import { tipProps } from './tip';

export function Sparkline({ spark }: { spark: Spark }) {
  if (spark.kind === 'dots') return <DotStrip points={spark.points} />;
  const pts = spark.points;
  const vals = pts.flatMap((p) => (p.v === null ? [] : [p.v]));
  if (vals.length < 2) return null;
  const W = 100,
    H = 30,
    n = pts.length;
  let lo = spark.kind === 'cols' ? 0 : Math.min(...vals),
    hi = Math.max(...vals);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const y = (v: number) => 2 + (H - 4) * (1 - (v - lo) / (hi - lo));
  let marks;
  if (spark.kind === 'cols') {
    const bw = W / n;
    marks = pts.map((p, i) =>
      p.v === null || p.v <= 0 ? null : (
        <rect
          key={i}
          x={i * bw + bw * 0.15}
          y={y(p.v)}
          width={bw * 0.7}
          height={H - y(p.v)}
          fill="var(--cat, var(--accent))"
          opacity=".75"
        />
      ),
    );
  } else {
    let d = '',
      prev = -2;
    pts.forEach((p, i) => {
      if (p.v === null) return;
      d += (prev === i - 1 ? 'L' : 'M') + (n === 1 ? W / 2 : (i / (n - 1)) * W) + ',' + y(p.v);
      prev = i;
    });
    marks = (
      <path
        d={d}
        fill="none"
        stroke="var(--cat, var(--accent))"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    );
  }
  return (
    <svg className="spark" viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none" aria-hidden="true">
      {marks}
    </svg>
  );
}

/** One square per day: filled for yes, outlined for no, blank when not logged. */
export function DotStrip({ points }: { points: { v: 1 | 0 | undefined; tip: string }[] }) {
  return (
    <div className="dotstrip" {...tipProps()}>
      {points.map((p, i) => (
        <span key={i} className={p.v === 1 ? 'on' : p.v === 0 ? 'off' : ''} data-tip={p.tip} />
      ))}
    </div>
  );
}
