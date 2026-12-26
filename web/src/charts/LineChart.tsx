// The main chart's line in SVG (linePlan.ts plans it), at its real pixel width, so its text is never scaled. It draws
// itself from left to right when the metric or the range changes. The place being read has a line through the chart, a
// circle on the curve and a small dot on that day's own value.
import { memo, useId, useMemo, type ReactNode } from 'react';
import { textPx } from '../util';
import type { LineInput, LinePlan, PlanInput, Tone } from './linePlan';
import { linePlan } from './linePlan';
import { Reading } from './Reading';

const COLOR: Record<Tone, string> = {
  main: 'var(--main)',
  low: 'var(--tone-low)',
  ideal: 'var(--ideal)',
  compared: 'var(--compared)',
};

interface Props {
  plan: PlanInput;
  /** What is read out: the chart, and each of its places. */
  name: string;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  onOpen?: (i: number) => void;
  /** Over each axis, what it measures; with two metrics, in the colour of their curve. */
  axes: readonly string[];
  /** The month under its days, for a goal judged by month; in a year, under its name. */
  months?: readonly { key: string; node: ReactNode; tone: string }[];
}

/** The colour of a curve at one of its values, as the place being read has it: the ideal's past the ideal. */
function toneAt(input: LineInput, tone: Tone, i: number, v: number): Tone {
  const g = input.zoned ? input.goals[i] : null;
  if (tone === 'compared' || !g || g.ideal === null) return tone;
  return (g.lower ? v <= g.ideal : v >= g.ideal) ? 'ideal' : tone;
}

export function LineChart({ plan: input, name, spoken, label, onOpen, axes, months = [] }: Props) {
  const plan = useMemo(() => linePlan(input), [input]);
  // The places that can be read: the days that are here, not the ones to come.
  const count = input.list[0]!.line.length;
  const { width, height, start, slot, top, base } = plan;
  return (
    <>
      <Reading
        className="is-line"
        name={name}
        count={count}
        at={(_, x) => Math.max(0, Math.min(count - 1, Math.floor((x - start) / slot)))}
        labelTop={8}
        spoken={spoken}
        label={label}
        onOpen={onOpen}
      >
        {(i) => (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <Marks plan={plan} axes={axes} tones={months.map((m) => m.tone)} />
            {i === null ? null : (
              <g className="cursor">
                <line
                  data-pointed={input.list.every((s) => (s.line[i] ?? null) === null) || undefined}
                  x1={plan.x(i)}
                  x2={plan.x(i)}
                  y1={top}
                  y2={base}
                />
                {input.list.map((s, k) => {
                  const [own, on] = [s.days?.[i] ?? null, s.line[i] ?? null];
                  const tone = plan.curves[k]!.tone;
                  return (
                    <g key={k}>
                      {own !== null && input.list.length === 1 ? (
                        <circle className="own" cx={plan.x(i)} cy={plan.y(k, own)} r={3.5} />
                      ) : null}
                      {on === null ? null : (
                        <circle
                          className="on"
                          data-pointed
                          cx={plan.x(i)}
                          cy={plan.y(k, on)}
                          r={6}
                          fill="var(--card)"
                          stroke={COLOR[toneAt(s, tone, i, on)]}
                          strokeWidth={3}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        )}
      </Reading>
      {months.length ? (
        <div className="chart-months" data-year={input.names ? true : undefined} aria-hidden="true">
          {months.map((m, k) => (
            <div key={m.key} style={{ left: plan.months[k]!.under.x, width: plan.months[k]!.under.w }}>
              {m.node}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The bar of a month's average, with a little room between two of them. */
const barOf = (x: number, w: number, y: number) => `M${x + 5} ${y}H${Math.max(x + 6, x + w - 5)}`;

const size = (px: number) => ({ fontSize: textPx(px) });
const DASHED = { stroke: 'var(--outline)', strokeOpacity: 0.7, strokeDasharray: '2 5' };

/** The Timeline's events: a diamond on the floor of the chart, with a thin line up from it. */
export const EventMarks = ({ at, top, base }: { at: readonly number[]; top: number; base: number }) => (
  <>
    {at.map((x) => (
      <g key={x} className="mark-event">
        <line x1={x} x2={x} y1={top} y2={base} {...DASHED} />
        <path d={`M${x} ${base - 7}l7 7-7 7-7-7z`} />
      </g>
    ))}
  </>
);

/** Where the metric began to be measured another way, in words on the side with room. */
export const ChangeMarks = ({ list, top, base }: { list: LinePlan['changes']; top: number; base: number }) => (
  <>
    {list.map((c) => (
      <g key={c.x} className="mark-change">
        <line x1={c.x} x2={c.x} y1={top} y2={base} stroke="var(--quiet)" strokeDasharray="3 3" />
        <text x={c.end ? c.x - 5 : c.x + 5} y={top + 12} textAnchor={c.end ? 'end' : 'start'} style={size(12)}>
          {c.label}
        </text>
      </g>
    ))}
  </>
);

/** Everything but the place being read: drawn once per plan. */
const Marks = memo(function Marks(p: { plan: LinePlan; axes: readonly string[]; tones: readonly string[] }) {
  const { plan, axes, tones } = p;
  const id = 'line' + useId().replace(/\W/g, '');
  const { width, height, x0, x1, top, base } = plan;
  return (
    <>
      <defs>
        {plan.curves.flatMap((c, k) =>
          c.zones.flatMap((z, n) => [
            <linearGradient
              key={'g' + k + n}
              id={`${id}zone${k}-${n}`}
              x1="0"
              y1="0"
              x2="0"
              y2={height}
              gradientUnits="userSpaceOnUse"
            >
              {z.stops.map((s, m) => (
                <stop key={m} offset={s.at} stopColor={COLOR[s.tone]} />
              ))}
            </linearGradient>,
            <clipPath key={'c' + k + n} id={`${id}clip${k}-${n}`}>
              <rect x={z.x0} y={0} width={Math.min(width, z.x1) - z.x0} height={height} />
            </clipPath>,
          ]),
        )}
      </defs>
      {plan.weekends.map((w) => (
        <rect key={w.x} x={w.x} y={top} width={w.w} height={base - top} fill="var(--weekend)" />
      ))}
      {plan.between.map((b, k) => (
        <rect key={k} className="between" x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill="var(--met)" />
      ))}
      {plan.ticks.map((q, k) => (
        <g key={k}>
          <line x1={x0} x2={x1} y1={q.y} y2={q.y} stroke="var(--edge)" />
          <text x={0} y={q.y + 4} fill={axes[1] ? 'var(--main)' : 'var(--quiet)'} style={size(12)}>
            {q.text}
          </text>
        </g>
      ))}
      {plan.ticks2.map((q, k) => (
        <text key={k} x={width} y={q.y + 4} textAnchor="end" fill="var(--compared-words)" style={size(12)}>
          {q.text}
        </text>
      ))}
      {plan.months.slice(1).map((m) => (
        <line key={m.x} x1={m.x} x2={m.x} y1={top} y2={base} {...DASHED} />
      ))}
      <g className="reveal">
        <path className="shape" d={plan.shape} />
        <path className="spread" d={plan.spread} fill="var(--main)" />
        {plan.months.map((m, k) =>
          m.y === null ? null : (
            <g key={m.x} className={'monthbar s-' + (tones[k] ?? 'neutral')}>
              <path className="edge" d={barOf(m.x, m.w, m.y)} />
              <path d={barOf(m.x, m.w, m.y)} />
            </g>
          ),
        )}
        {plan.curves.map((c, k) => (
          <Curve key={k} curve={c} id={id} k={k} edged={plan.curves.length === 1} />
        ))}
        <path className="kept" d={plan.kept} />
      </g>
      {plan.guides.map((g) => (
        <g key={g.kind + g.d} className={'guide is-' + g.kind}>
          {g.kind === 'ideal' ? <path className="edge" d={g.d} /> : null}
          <path d={g.d} />
        </g>
      ))}
      <line x1={x0} x2={x1} y1={base} y2={base} stroke="var(--outline)" />
      <EventMarks at={plan.events} top={top} base={base} />
      <ChangeMarks list={plan.changes} top={top} base={base} />
      {plan.guides.map((g) =>
        g.label ? (
          <text
            key={g.label.text}
            className="guide-words"
            x={g.label.x}
            y={g.label.y}
            textAnchor={g.label.x >= x1 - 0.5 && g.label.x <= x1 ? 'end' : 'start'}
            style={size(12)}
          >
            {g.label.text}
          </text>
        ) : null,
      )}
      {plan.labels.map((l) => (
        <text key={l.x} x={l.x} y={height - 6} textAnchor="middle" fill="var(--quiet)" style={size(12)}>
          {l.text}
        </text>
      ))}
      <text className="axis-words" x={0} y={11} fill={axes[1] ? 'var(--main)' : 'var(--quiet)'} style={size(12)}>
        {axes[0]}
      </text>
      {axes[1] ? (
        <text className="axis-words" x={width} y={11} textAnchor="end" fill="var(--compared-words)" style={size(12)}>
          {axes[1]}
        </text>
      ) : null}
    </>
  );
});

interface CurveProps {
  curve: LinePlan['curves'][number];
  id: string;
  k: number;
  /** Alone in the chart: over the shape of each day an edge in the card's colour parts it from it, all along. */
  edged: boolean;
}

function Curve({ curve, id, k, edged }: CurveProps) {
  const plain = COLOR[curve.tone];
  // Under a goal, once per stretch with the same goal, each in its own colours.
  const parts = curve.zones.length
    ? curve.zones.map((_, n) => ({ stroke: `url(#${id}zone${k}-${n})`, clip: `url(#${id}clip${k}-${n})` }))
    : [{ stroke: plain, clip: undefined }];
  // A length of almost nothing, with round ends: a dot in the curve's own colour at that height.
  const dots = curve.alone.map(([x, y]) => `M${x} ${y}h0.01v0.01`).join('');
  return (
    <>
      <path className="thin" d={curve.thin} stroke={plain} />
      {edged ? (
        <g className="edge">
          <path className="curve" d={curve.d} />
          <path className="curve is-dot" d={dots} />
        </g>
      ) : null}
      {parts.map((part, n) => (
        <g key={n} clipPath={part.clip} stroke={part.stroke}>
          {edged ? null : <path className="glow" d={curve.d} />}
          <path className="curve" d={curve.d} />
          <path className="curve is-dot" d={dots} />
        </g>
      ))}
    </>
  );
}
