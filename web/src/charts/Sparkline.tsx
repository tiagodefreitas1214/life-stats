// The small drawing at the foot of a Stats card (stats/cards.ts): a soft line, with its band over a year, the capsules
// of an amount, the dots or the circles of a yes or no, or the circles or the columns of levels. The mouse reads it
// (CardLabel.tsx); a finger, the keys and a screen reader read the main chart.
import { useId, useState, type CSSProperties } from 'react';
import type { CardRoom, Spark, YearLine } from '../stats/cards';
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

/** The line's own units: it stretches to the card's width, and to the height there is in it. */
const W = 300;
const H = 40;

interface CurveProps {
  values: (number | null)[];
  joined: boolean;
  /** For a year: where each week stands, its lowest and highest day, and what is said of each month. */
  year: YearLine | null;
  words?: (i: number) => CardWords;
}

function Curve({ values, joined, year, words }: CurveProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const xs = year?.at ?? values.map((_, i) => (values.length > 1 ? i / (values.length - 1) : 0));
  // The nearest day, week or month with a value.
  const at = usePointed(root, (_, x) => {
    const near = values.flatMap((v, i) => (v === null ? [] : [i]));
    return near.sort((a, b) => Math.abs(xs[a]! - x) - Math.abs(xs[b]! - x))[0] ?? null;
  });
  const found = values.filter((v) => v !== null);
  if (found.length < 2) return null;
  const all = [...found, ...(year?.spread ?? []).flatMap((r) => (r ? [r.lo, r.hi] : []))];
  let [lo, hi] = [Math.min(...all), Math.max(...all)];
  if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
  const y = (v: number) => 2 + (H - 4) * (1 - (v - lo) / (hi - lo));
  const here = at && values[at.i] !== undefined ? values[at.i]! : null;
  const spot = at && here !== null ? `M${n2(xs[at.i]! * W)} ${n2(y(here))}h0.01` : null;
  return (
    <div className="sparkline" aria-hidden="true" ref={setRoot}>
      <div className="spark" data-plot="line" data-year={year ? '' : undefined}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
          <Line values={values} xs={xs} y={y} joined={joined} spread={year?.spread ?? null} />
          {/* The picture is stretched: a stroke with no length keeps its round ends round. */}
          {spot ? (
            <>
              <path className="spark-at" d={spot} data-pointed />
              <path className="spark-at is-inside" d={spot} />
            </>
          ) : null}
        </svg>
      </div>
      {year ? <Months year={year} /> : null}
      {at && here !== null && words ? <CardLabel root={root} plot="line" words={words(at.i)} /> : null}
    </div>
  );
}

const n2 = (n: number) => +n.toFixed(2);

/** The letter of each month, and under it that month's average: all of them, or none where the card is too narrow. */
const Months = ({ year: { letters, averages } }: { year: YearLine }) => (
  <div className="spark-months" style={{ '--columns': letters.length } as CSSProperties}>
    <div>
      {letters.map((letter, i) => (
        <span key={i}>{letter}</span>
      ))}
    </div>
    {averages ? (
      <div data-averages={averages.long ? 'long' : 'short'}>
        {averages.texts.map((text, i) => (
          <b key={i}>{text}</b>
        ))}
      </div>
    ) : null}
  </div>
);

interface LineProps {
  values: (number | null)[];
  /** Where each one stands, 0 to 1. */
  xs: readonly number[];
  y: (v: number) => number;
  joined: boolean;
  /** The band round the line, in place of the shade under it. */
  spread: YearLine['spread'] | null;
}

/** One smooth line for each stretch of values, with its shade or its band: a gap stays a gap, unless `joined`. */
function Line({ values, xs, y, joined, spread }: LineProps) {
  const shade = useId();
  const parts: number[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const last = parts.at(-1);
    if (last && (joined || values[i - 1] !== null)) last.push(i);
    else parts.push([i]);
  });
  const through = (places: readonly number[], value: (i: number) => number) =>
    places.map((i): Point => [xs[i]! * W, y(value(i))]);
  return (
    <>
      {spread ? null : (
        <linearGradient id={shade} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="spark-top" />
          <stop offset="1" className="spark-foot" />
        </linearGradient>
      )}
      {parts.map((places) => {
        const points = through(places, (i) => values[i]!);
        const [first, last] = [points[0]!, points.at(-1)!];
        // One day alone, between two gaps, is a dot: a stroke with no length and round ends.
        const alone = points.length < 2;
        const line = alone ? `M${n2(first[0])} ${n2(first[1])}h0.01` : smooth(points);
        const high = spread && smooth(through(places, (i) => spread[i]?.hi ?? values[i]!));
        const low = spread && smooth(through(places, (i) => spread[i]?.lo ?? values[i]!).reverse());
        return (
          <g key={places[0]}>
            {alone ? null : high && low ? (
              <path className="spark-spread" d={high + low.replace('M', 'L') + 'Z'} />
            ) : (
              <path fill={`url(#${shade})`} d={`${line}L${last[0].toFixed(1)} ${H}L${first[0].toFixed(1)} ${H}Z`} />
            )}
            <path className={alone ? 'spark-line is-dot' : 'spark-line'} d={line} />
          </g>
        );
      })}
    </>
  );
}
