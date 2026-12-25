// An amount on its Stats card (docs/specs/design.md, "Amounts that add up"): a capsule for each day, week or month, and
// over a month or a year "So far", the total growing, each in a box of its own so the two are never mistaken for one.
// The words are the page's own text round the pictures, so they keep their size however narrow the card is.
import { memo, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n';
import type { Capsule, SoFar } from '../stats/amounts';
import type { AmountDrawing, CardRoom } from '../stats/cards';
import type { CardWords } from '../stats/label';
import { toneColor } from '../stats/tones';
import { capsulePlan, growPlan, round, type CapsulePlan, type GrowPlan } from './capsulePlan';
import { CardLabel, usePointed } from './CardLabel';

/** The pictures' own sizes, one unit for a pixel at the narrowest a card gets: they grow with it. */
interface Shape {
  width: number;
  height: number;
  widest: number;
  /** "So far" over them. */
  total: number;
}
const ALONE: Record<CardRoom, Shape> = {
  phone: { width: 134, height: 62, widest: 13, total: 0 },
  middle: { width: 196, height: 72, widest: 18, total: 0 },
  wide: { width: 270, height: 92, widest: 22, total: 0 },
};
const BOXED: Record<CardRoom, Shape> = {
  phone: { width: 108, height: 40, widest: 8, total: 48 },
  middle: { width: 170, height: 42, widest: 12, total: 52 },
  wide: { width: 244, height: 46, widest: 14, total: 60 },
};

interface Props {
  drawing: AmountDrawing;
  room: CardRoom;
  words?: (i: number) => CardWords;
}

export function AmountCard({ drawing, room, words }: Props) {
  const { amounts, title, line, turn, over, under } = drawing;
  const { capsules, soFar } = amounts;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const shape = (soFar ? BOXED : ALONE)[room];
  const n = capsules.length;
  const totalAt = (i: number) => soFar?.points[i]?.total ?? null;
  const at = usePointed(root, (_, x) => {
    const i = Math.min(n - 1, Math.floor(x * n));
    return capsules[i]!.value === null && totalAt(i) === null ? null : i;
  });
  const here = at && at.i < n ? at.i : null;
  const plan = capsulePlan(capsules, shape);
  // The goal's words are over its line, at the start, where the total is still low; long ones, and one that is met at
  // once, leave no room for them there, and they go to the title.
  const wide = (drawing.soFar.length * 7.5) / shape.width;
  const early = wide > 0.8 || (soFar?.crossed != null && (soFar.crossed + 1) / n < wide);
  return (
    <div className="amounts" ref={setRoot}>
      {soFar ? (
        <AmountBox kind="sum" title={t('amounts.soFar')} note={early ? drawing.soFar : ''} side={turn}>
          <Growing soFar={soFar} shape={shape} words={early ? '' : drawing.soFar} here={here} />
        </AmountBox>
      ) : null}
      <AmountBox kind={soFar ? 'each' : 'alone'} title={title} note={line} side={soFar ? '' : turn}>
        <div className="am-plot" data-plot="each" data-over={over ? '' : undefined} aria-hidden="true">
          <svg viewBox={`0 0 ${shape.width} ${shape.height}`} focusable="false">
            <Capsules capsules={capsules} plan={plan} />
            {plan.line ? <path className="am-line" d={plan.line} /> : null}
            {here !== null && plan.marks[here] ? <Outline {...plan.marks[here]} /> : null}
          </svg>
          {over?.map((text, i) => {
            const m = plan.marks[i];
            return m && text ? (
              <span
                key={capsules[i]!.first}
                className="am-over"
                style={{ left: share(m.x + m.width / 2, shape.width), bottom: share(shape.height - m.y, shape.height) }}
              >
                {text}
              </span>
            ) : null;
          })}
        </div>
        <div className="dc-across" aria-hidden="true" style={{ '--columns': n } as CSSProperties}>
          {under.map((w) => (
            <span key={w.at} style={{ gridColumn: w.at + 1 }} data-end={endOf(w.at, w.text, n)}>
              <span>{w.text}</span>
            </span>
          ))}
        </div>
      </AmountBox>
      {at && here !== null && words ? <CardLabel root={root} plot={at.plot} words={words(here)} /> : null}
    </div>
  );
}

const share = (part: number, whole: number) => round((part / whole) * 100) + '%';

/** A word wider than its narrow place, at an end of the chart, stays inside it. */
const endOf = (at: number, text: string, n: number) =>
  n <= 14 || text.length < 2 ? undefined : at === 0 ? 'start' : at === n - 1 ? 'end' : undefined;

interface BoxProps {
  kind: 'sum' | 'each' | 'alone';
  title: string;
  note?: string;
  side: string;
  children: ReactNode;
}

/** One picture with its title: what its line is after it, and when the goal was met, or what is left, at the end. */
export function AmountBox({ kind, title, note, side, children }: BoxProps) {
  return (
    <div className="am-chart" data-chart={kind}>
      <div className="am-head">
        <span>
          <b>{title}</b>
          {note ? ' · ' + note : null}
        </span>
        {side ? <span className="am-side">{side}</span> : null}
      </div>
      {children}
    </div>
  );
}

/** The capsules of a plan, over the band of "stay between"; a 0 is a dot. The cards and the main chart draw these. */
export const Capsules = memo(function Capsules(p: { capsules: readonly Capsule[]; plan: CapsulePlan }) {
  const { capsules, plan } = p;
  return (
    <>
      {plan.band.map((b) => (
        <rect
          key={b.x}
          className="am-band"
          x={round(b.x)}
          y={round(b.y)}
          width={round(b.width)}
          height={round(b.height)}
        />
      ))}
      {plan.marks.map((m, i) =>
        m ? (
          <rect
            key={capsules[i]!.first}
            className={m.zero ? 'am-zero' : 'am-capsule'}
            x={round(m.x)}
            y={round(m.y)}
            width={round(m.width)}
            height={round(m.height)}
            rx={round(Math.min(m.width, m.height) / 2)}
            style={m.zero ? undefined : { fill: toneColor(capsules[i]!.tone) }}
          />
        ) : null,
      )}
    </>
  );
});

/** Round the capsule that is pointed at, with a little room between, so it shows on any tone. */
export function Outline({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const [w, h] = [width + 4, height + 4];
  return (
    <rect
      className="am-pointed"
      data-pointed
      x={round(x - 2)}
      y={round(y - 2)}
      width={round(w)}
      height={round(h)}
      rx={round(Math.min(w, h) / 2)}
    />
  );
}

interface GrowingProps {
  soFar: SoFar;
  shape: Shape;
  words: string;
  here: number | null;
}

/** "So far" of a card, with its goal's words over the line. */
function Growing({ soFar, shape: { width, total: height }, words, here }: GrowingProps) {
  const plan = growPlan(soFar, { width, height });
  return (
    <div className="am-plot" data-plot="sum" data-words={words ? '' : undefined} aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} focusable="false">
        <Grown soFar={soFar} plan={plan} width={width} height={height} />
        {plan.goal !== null ? <path className="am-line" d={`M0 ${plan.goal}H${width}`} /> : null}
        <SoFarDot soFar={soFar} plan={plan} here={here} r={3.6} />
      </svg>
      {words && plan.goal !== null ? (
        <span className="am-goal" style={{ bottom: share(height - plan.goal, height) }}>
          {words}
        </span>
      ) : null}
    </div>
  );
}

/** The total growing: pale up to its line and strong past it. The cards and the main chart draw this. */
export const Grown = memo(function Grown(p: { soFar: SoFar; plan: GrowPlan; width: number; height: number }) {
  const { soFar, plan, width, height } = p;
  const id = useId();
  const { path, area, goal } = plan;
  return (
    <>
      <defs>
        <linearGradient id={id + 'f'} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" className="am-top" />
          <stop offset="1" className="am-foot" />
        </linearGradient>
        <clipPath id={id + 'o'}>
          <rect x="-4" y="-4" width={width + 8} height={(goal ?? -4) + 4} />
        </clipPath>
        <clipPath id={id + 'u'}>
          <rect x="-4" y={goal ?? -4} width={width + 8} height={height + 8} />
        </clipPath>
      </defs>
      <path d={area} fill={`url(#${id}f)`} />
      <path className="am-grow" d={path} data-part={soFar.line ? 'pale' : undefined} clipPath={`url(#${id}u)`} />
      {soFar.crossed !== null ? (
        <g clipPath={`url(#${id}o)`}>
          <path className="am-past" d={area} />
          <path className="am-grow" data-part="strong" d={path} />
        </g>
      ) : null}
    </>
  );
});

/** Where the total got to its line, or on what is being read. */
export function SoFarDot(p: { soFar: SoFar; plan: GrowPlan; here: number | null; r: number }) {
  const { soFar, plan, here, r } = p;
  const { points, crossed } = soFar;
  const dot = here !== null && points[here]?.total != null ? here : crossed;
  if (dot === null) return null;
  return (
    <circle
      className="am-dot"
      data-pointed={dot === here || undefined}
      cx={round((dot + 1) * plan.step)}
      cy={round(plan.y(points[dot]!.total!))}
      r={r}
    />
  );
}
