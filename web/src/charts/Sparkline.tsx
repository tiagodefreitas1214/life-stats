// The small drawing at the foot of a Stats card (stats/cards.ts): a soft line, columns, or a dot a day as on the main
// chart's calendar. It has no numbers and nothing to press: the card says them, and the main chart is where they are read.
import { useId, type CSSProperties } from 'react';
import type { Dot } from '../stats/calendar';
import type { Spark } from '../stats/cards';
import { smooth, type Point } from './scale';

/** The drawing's own units: it stretches to the card's width. */
const W = 300;
const H = 40;

export function Sparkline({ spark }: { spark: Spark }) {
  if (spark.kind === 'dots') return <Dots dots={spark.dots} />;
  const found = spark.values.filter((v) => v !== null);
  if (found.length < 2) return null;
  let lo = Math.min(...found, spark.kind === 'cols' ? 0 : Infinity);
  let hi = Math.max(...found, spark.kind === 'cols' ? 0 : -Infinity);
  if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
  const y = (v: number) => 2 + (H - 4) * (1 - (v - lo) / (hi - lo));
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {spark.kind === 'cols' ? (
        <Columns values={spark.values} y={y} />
      ) : (
        <Line values={spark.values} y={y} joined={spark.joined} />
      )}
    </svg>
  );
}

interface ShapeProps {
  values: (number | null)[];
  y: (v: number) => number;
}

function Columns({ values, y }: ShapeProps) {
  const each = W / values.length;
  return values.map((v, i) =>
    v ? (
      <rect
        key={i}
        className="spark-col"
        x={(i + 0.15) * each}
        width={each * 0.7}
        y={Math.min(y(v), y(0))}
        height={Math.abs(y(v) - y(0))}
      />
    ) : null,
  );
}

/** One smooth line for each stretch of values, with its shade under it: a gap stays a gap, unless `joined`. */
function Line({ values, y, joined }: ShapeProps & { joined: boolean }) {
  const shade = useId();
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  const parts: Point[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const last = parts.at(-1);
    if (last && (joined || values[i - 1] !== null)) last.push([i * step, y(v)]);
    else parts.push([[i * step, y(v)]]);
  });
  return (
    <>
      <linearGradient id={shade} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="spark-top" />
        <stop offset="1" className="spark-foot" />
      </linearGradient>
      {parts.map((points) => {
        const [first, last] = [points[0]!, points.at(-1)!];
        // One day alone, between two gaps, is a dot: a stroke with no length and round ends.
        const line = points.length > 1 ? smooth(points) : `M${first[0]} ${first[1]}h0.01`;
        return (
          <g key={first[0]}>
            {points.length > 1 ? (
              <path fill={`url(#${shade})`} d={`${line}L${last[0].toFixed(1)} ${H}L${first[0].toFixed(1)} ${H}Z`} />
            ) : null}
            <path className={points.length > 1 ? 'spark-line' : 'spark-line is-dot'} d={line} />
          </g>
        );
      })}
    </>
  );
}

/** A day each: as large as it was, tiny for a no, and nothing for a day with no value. */
function Dots({ dots }: { dots: readonly Dot[] }) {
  return (
    <div className="spark-dots" aria-hidden="true">
      {dots.map((d, i) => (
        <i key={i} data-dot={d.dot} style={{ '--share': d.size } as CSSProperties} />
      ))}
    </div>
  );
}
