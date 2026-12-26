// The small drawing at the foot of a Stats card (stats/cards.ts): a soft line, the capsules of an amount, the dots of a
// yes or no, or the circles or the columns of levels. The mouse reads it (CardLabel.tsx); a finger, the keys and a screen reader read the main chart.
import { useId, useState } from 'react';
import type { CardRoom, Spark } from '../stats/cards';
import type { PlacedDot } from '../stats/dots';
import type { CardWords } from '../stats/label';
import { AmountCard, ColumnCard } from './AmountCard';
import { CardLabel, usePointed } from './CardLabel';
import { DotCard } from './DotCard';
import { smooth, type Point } from './scale';

/** What a place of the drawing says when the mouse is on it. */
export interface SparkWords {
  dot?: (d: PlacedDot) => CardWords;
  capsule?: (i: number) => CardWords;
  line?: (i: number) => CardWords;
}

interface Props {
  spark: Spark;
  room: CardRoom;
  words: SparkWords;
}

export function Sparkline({ spark, room, words }: Props) {
  if (spark.kind === 'dots') return <DotCard drawing={spark.drawing} narrow={room === 'phone'} words={words.dot} />;
  if (spark.kind === 'amounts') return <AmountCard drawing={spark.drawing} room={room} words={words.capsule} />;
  if (spark.kind === 'columns') return <ColumnCard drawing={spark.drawing} room={room} words={words.capsule} />;
  return <Curve {...spark} words={words.line} />;
}

/** The line's own units: it stretches to the card's width, and to its height beside a taller card. */
const W = 300;
const H = 40;

interface CurveProps {
  values: (number | null)[];
  joined: boolean;
  words?: (i: number) => CardWords;
}

function Curve({ values, joined, words }: CurveProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  // The nearest day, week or month with a value.
  const at = usePointed(root, (_, x) => {
    const place = x * (values.length - 1);
    const near = values.flatMap((v, i) => (v === null ? [] : [i]));
    return near.sort((a, b) => Math.abs(a - place) - Math.abs(b - place))[0] ?? null;
  });
  const found = values.filter((v) => v !== null);
  if (found.length < 2) return null;
  let [lo, hi] = [Math.min(...found), Math.max(...found)];
  if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
  const y = (v: number) => 2 + (H - 4) * (1 - (v - lo) / (hi - lo));
  const here = at && values[at.i] !== undefined ? values[at.i]! : null;
  return (
    <div className="spark" data-plot="line" aria-hidden="true" ref={setRoot}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <Line values={values} y={y} joined={joined} step={step} />
        {/* The picture is stretched: a stroke with no length keeps its round ends round. */}
        {at && here !== null ? (
          <>
            <path className="spark-at" d={`M${at.i * step} ${y(here)}h0.01`} data-pointed />
            <path className="spark-at is-inside" d={`M${at.i * step} ${y(here)}h0.01`} />
          </>
        ) : null}
      </svg>
      {at && here !== null && words ? <CardLabel root={root} plot="line" words={words(at.i)} /> : null}
    </div>
  );
}

interface LineProps {
  values: (number | null)[];
  y: (v: number) => number;
  joined: boolean;
  step: number;
}

/** One smooth line for each stretch of values, with its shade under it: a gap stays a gap, unless `joined`. */
function Line({ values, y, joined, step }: LineProps) {
  const shade = useId();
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
