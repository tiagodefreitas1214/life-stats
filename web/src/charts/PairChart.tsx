// The drawing of a pair in SVG (pairPlan.ts plans it), at its real pixel width: groups of days, as columns or as a line
// with its band, or a dot for each day under that line. One group is read at a time, by mouse, finger or arrow keys. Under
// columns are the answers they stand for, or their numbers and a key where the words don't fit.
import { memo, useMemo, type ReactNode } from 'react';
import { textPx } from '../util';
import { widthOf } from './linePlan';
import { pairPlan, type PairInput, type PairPlace, type PairPlan } from './pairPlan';
import { Reading } from './Reading';

/** A word under a column or in a row: the user's own, or the page's. */
export interface AnswerName {
  text: string;
  user: boolean;
}

interface Props {
  input: PairInput;
  /** The first metric's answers and the second one's, where they are drawn as such. */
  columns: readonly AnswerName[];
  rows: readonly AnswerName[];
  /** What is read out: the chart, and each of its groups. */
  name: string;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
}

const size = (px: number) => ({ fontSize: textPx(px) });

export function PairChart({ input, columns, rows, name, spoken, label }: Props) {
  const plan = useMemo(() => pairPlan(input), [input]);
  const { places, width, height, top, base } = plan;
  const nearest = (x: number) =>
    places.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(places[best]!.x - x) ? i : best), 0);
  return (
    <div>
      <Reading
        className="is-pair"
        name={name}
        count={places.length}
        at={(_, x) => nearest(x)}
        spoken={spoken}
        label={label}
      >
        {(i) => (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <Marks plan={plan} rows={rows} days={!!input.days} />
            {i === null ? null : <Pointed plan={plan} place={places[i]!} top={top} base={base} />}
          </svg>
        )}
      </Reading>
      {columns.length ? <Under columns={columns} plan={plan} text={input.text} /> : null}
    </div>
  );
}

/** The group being read: an outline round its column, or a line through the chart and a circle where it is. */
function Pointed({ plan, place, top, base }: { plan: PairPlan; place: PairPlace; top: number; base: number }) {
  const { x, y, band } = place;
  if (band)
    return <rect className="pr-outline" data-pointed x={band.x - 3} y={band.y - 3} width={band.w + 6} height={band.h + 6} rx={11} />; // prettier-ignore
  return (
    <g className="cursor">
      <line data-pointed={y === null || undefined} x1={x} x2={x} y1={top} y2={base} />
      {y === null ? null : (
        <circle
          className="on"
          data-pointed
          cx={x}
          cy={y}
          r={6}
          fill="var(--card)"
          stroke="var(--main)"
          strokeWidth={3}
        />
      )}
      {y !== null && plan.half ? <Level x={x} y={y} half={plan.half} /> : null}
    </g>
  );
}

/** The value of a column: a line across it. */
const Level = ({ x, y, half }: { x: number; y: number; half: number }) => (
  <path className="curve" d={`M${x - half} ${y}h${2 * half}`} stroke="var(--main)" />
);

interface MarksProps {
  plan: PairPlan;
  rows: readonly AnswerName[];
  days: boolean;
}

/** Everything but the group being read: drawn once per plan. */
const Marks = memo(function Marks({ plan, rows, days }: MarksProps) {
  const { x0, x1, base, height, places, half } = plan;
  return (
    <>
      {plan.ticksY.map((q) => (
        <g key={q.y}>
          <line x1={x0} x2={x1} y1={q.y} y2={q.y} stroke="var(--edge)" />
          <text x={0} y={q.y + 4} fill="var(--quiet)" style={size(12)}>
            {q.text}
          </text>
        </g>
      ))}
      {plan.rows.map((r, k) => (
        <g key={r.y}>
          <line x1={x0} x2={x1} y1={r.y} y2={r.y} stroke="var(--edge)" />
          <text x={2} y={r.name} fill="var(--quiet)" style={size(12)} data-user-text={rows[k]?.user || undefined}>
            {rows[k]?.text}
          </text>
        </g>
      ))}
      <line x1={x0} x2={x1} y1={base} y2={base} stroke="var(--outline)" />
      {plan.ticksX.map((q) => (
        <text key={q.x} x={q.x} y={height - 6} textAnchor="middle" fill="var(--quiet)" style={size(12)}>
          {q.text}
        </text>
      ))}
      <g className="reveal">
        <path className="spread" d={plan.band} fill="var(--main)" />
        <path className="pr-dots" d={plan.dots} strokeWidth={plan.dot} />
        <path className="glow" d={plan.curve} stroke="var(--main)" />
        <path className="curve" d={plan.curve} stroke="var(--main)" />
        {places.map((p) => (
          <g key={p.x} className={p.few ? 'is-few' : undefined}>
            {p.band ? <rect className="spread" {...bandBox(p.band)} rx={8} fill="var(--main)" /> : null}
            {half && p.y !== null ? <Level x={p.x} y={p.y} half={half} /> : null}
            {/* Each group of the line has its own place on it. */}
            {!half && p.y !== null && !days ? <circle cx={p.x} cy={p.y} r={4.5} fill="var(--main)" /> : null}
          </g>
        ))}
      </g>
      {places.map((p) =>
        p.over ? (
          <text key={p.x} className="guide-words pr-over" x={p.x} y={p.over.y} textAnchor="middle" style={size(14)}>
            {p.over.text}
          </text>
        ) : null,
      )}
    </>
  );
});

const bandBox = (b: NonNullable<PairPlace['band']>) => ({ x: b.x, y: b.y, width: b.w, height: b.h });

/** The answers under their columns; in more words than fit there, their numbers, and what each stands for under them. */
function Under({ columns, plan, text }: { columns: readonly AnswerName[]; plan: PairPlan; text: number }) {
  const { x0, x1, width } = plan;
  const slot = (x1 - x0) / columns.length;
  const room = slot - 8;
  const fits = columns.every((c) => {
    const longest = Math.max(...c.text.split(/\s+/).map((w) => widthOf(w, text)));
    return longest * 1.08 <= room && widthOf(c.text, text) * 1.2 <= room * 3;
  });
  const said = ({ text: words, user }: AnswerName) => <span data-user-text={user || undefined}>{words}</span>;
  return (
    <div aria-hidden="true">
      <div className="pr-under" style={{ marginLeft: x0, marginRight: width - x1 }}>
        {columns.map((c, k) => (
          <div key={k}>{fits ? said(c) : k + 1}</div>
        ))}
      </div>
      {fits ? null : (
        <ol className="pr-key">
          {columns.map((c, k) => (
            <li key={k}>
              <b>{k + 1}</b> {said(c)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
