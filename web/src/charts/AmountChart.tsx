// The main chart of what adds up (amountPlan.ts plans it): the capsules on their axis, and for a month or a year "So
// far" over them in a box of its own, on the same days. One place is read at a time, in both pictures at once: the
// capsule has an outline and the total a dot. Under the capsules, what each week comes to and how its goal went.
import { memo, useMemo, type ReactNode } from 'react';
import { StatusMark, StatusSign } from '../components/StatusMark';
import { t } from '../i18n';
import { textPx } from '../util';
import { AmountBox, Each, Grown, Outline, SoFarDot } from './AmountCard';
import { amountPlan, type AmountInput, type AmountPlan, type TotalUnder } from './amountPlan';
import { ChangeMarks, EventMarks } from './LineChart';
import { Reading } from './Reading';

interface Props {
  input: AmountInput;
  /** "Each day", what it is measured in, and when the goal was met or what is left of it. */
  title: string;
  unit: string;
  turn: string;
  /** The capsules that can be read: the first of them and how many. Not the days to come, nor those before it began. */
  first: number;
  count: number;
  events: readonly number[];
  changes: readonly { i: number; label: string }[];
  /** What is read out: the chart, and each of its places. */
  name: string;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  onOpen?: (i: number) => void;
}

const size = (px: number) => ({ fontSize: textPx(px) });
const joined = (...parts: string[]) => parts.filter(Boolean).join(' · ');

export function AmountChart(p: Props) {
  const { input, title, unit, turn, first, count, events, changes, name, spoken, label, onOpen } = p;
  const plan = useMemo(() => amountPlan(input), [input]);
  const { capsules, soFar, parts, words } = input;
  const { sum, each, titled, x0, step, inset, width } = plan;
  return (
    <Reading
      className="is-amounts"
      name={name}
      count={count}
      at={(_, x) => Math.max(0, Math.min(count - 1, Math.floor((x - inset - x0) / step) - first))}
      spoken={(k) => spoken(first + k)}
      label={(k) => label(first + k)}
      onOpen={onOpen && ((k) => onOpen(first + k))}
    >
      {(k) => {
        const i = k === null ? null : first + k;
        const mark = i === null ? null : each.capsules.marks[i];
        const middle = i === null ? 0 : x0 + (i + 0.5) * step;
        const total = i === null ? null : (soFar?.points[i]?.total ?? null);
        return (
          <div className="am-main" aria-hidden="true">
            {soFar && sum ? (
              <AmountBox
                kind="sum"
                title={t('amounts.soFar')}
                note={titled ? joined(words.soFar, words.soFarIdeal) : ''}
                side={turn}
              >
                <svg width={width} height={sum.height} viewBox={`0 0 ${width} ${sum.height}`}>
                  <Axis plan={plan} frame={sum} />
                  <g transform={`translate(${x0} ${sum.top})`}>
                    <g className="reveal">
                      <Grown soFar={soFar} plan={sum.grow} width={plan.x1 - x0} height={sum.base - sum.top} />
                    </g>
                    <Level kind="goal" y={sum.grow.goal} to={plan.x1 - x0} />
                    <Level kind="ideal" y={sum.grow.ideal} to={plan.x1 - x0} />
                    <SoFarDot soFar={soFar} plan={sum.grow} here={i} r={5} />
                  </g>
                  <Beside frame={sum} x={plan.x1 + 10} />
                </svg>
              </AmountBox>
            ) : null}
            <AmountBox
              kind={sum ? 'each' : 'alone'}
              title={title}
              note={joined(unit, titled ? words.goal : '', titled ? words.ideal : '')}
              side={sum ? '' : turn}
            >
              <svg width={width} height={each.height} viewBox={`0 0 ${width} ${each.height}`}>
                <Axis plan={plan} frame={each} />
                {i === null ? null : (
                  <line
                    className="cursor"
                    data-pointed={(!mark && total === null) || undefined}
                    x1={middle}
                    x2={middle}
                    y1={each.top}
                    y2={each.base}
                  />
                )}
                <g transform={`translate(${x0} ${each.top})`}>
                  <g className="reveal">
                    <Each capsules={capsules} plan={each.capsules} parts={parts} />
                  </g>
                  <path className="guide is-goal" d={each.capsules.line} />
                  <path className="guide is-ideal" d={each.capsules.ideal} />
                  {mark ? <Outline {...mark} column={parts !== null} /> : null}
                </g>
                <EventMarks at={events.map((e) => x0 + (e + 0.5) * step)} top={each.top} base={each.base} />
                <ChangeMarks
                  list={changes.map((c) => {
                    const x = x0 + c.i * step;
                    return { x, label: c.label, end: x > x0 + (plan.x1 - x0) * 0.6 };
                  })}
                  top={each.top}
                  base={each.base}
                />
                <Words plan={plan} />
                <Beside frame={each} x={plan.x1 + 10} />
              </svg>
              {plan.totals.length ? (
                <div className="am-totals">
                  {plan.totals.map((total) => (
                    <Total key={total.stretch.from} total={total} />
                  ))}
                </div>
              ) : null}
            </AmountBox>
          </div>
        );
      }}
    </Reading>
  );
}

type Frame = AmountPlan['each'] | NonNullable<AmountPlan['sum']>;

/** The numbers of a picture, each with its thin line, and the floor its capsules stand on. */
const Axis = memo(function Axis({ plan: { x0, x1 }, frame }: { plan: AmountPlan; frame: Frame }) {
  return (
    <>
      {frame.ticks.map((q) => (
        <g key={q.text}>
          <line x1={x0} x2={x1} y1={q.y} y2={q.y} stroke="var(--edge)" />
          <text x={0} y={q.y + 4} fill="var(--quiet)" style={size(12)}>
            {q.text}
          </text>
        </g>
      ))}
    </>
  );
});

/** The goal of "So far", or its ideal: one level all across. */
const Level = ({ kind, y, to }: { kind: 'goal' | 'ideal'; y: number | null; to: number }) =>
  y === null ? null : <path className={'guide is-' + kind} d={`M0 ${y}H${to}`} />;

/** What the lines are, at their right end. */
const Beside = ({ frame, x }: { frame: Frame; x: number }) => (
  <>
    {frame.beside.map((w) => (
      <text key={w.text} className="guide-words" x={x} y={w.y} style={size(12)}>
        {w.text}
      </text>
    ))}
  </>
);

/** The value over each capsule, and the days, weeks or months under them. */
const Words = memo(function Words({ plan: { each } }: { plan: AmountPlan }) {
  return (
    <>
      {each.over.map((w) => (
        <text key={w.x} className="guide-words am-value" x={w.x} y={w.y} textAnchor="middle" style={size(12)}>
          {w.text}
        </text>
      ))}
      {each.under.map((w) => (
        <text key={w.x} x={w.x} y={each.height - 3} textAnchor="middle" fill="var(--quiet)" style={size(12)}>
          {w.text}
        </text>
      ))}
    </>
  );
});

/** What one week comes to, under its days. A week the range cuts has its bracket open on that side. */
function Total({ total: { stretch, x, width, says } }: { total: TotalUnder }) {
  const { tally, cutStart, cutEnd } = stretch;
  const { mark } = tally;
  return (
    <div
      style={{ left: x + 2, width: width - 4 }}
      data-cut={cutStart ? 'start' : cutEnd ? 'end' : undefined}
      data-says={says}
    >
      <b>{says === 'short' ? tally.short : tally.text}</b>
      {!mark ? null : mark.open ? (
        says === 'all' ? (
          <span>{t('daycal.soFar')}</span>
        ) : null
      ) : (
        <span className={'sign s-' + mark.status}>
          {says === 'all' ? <StatusMark {...mark} /> : <StatusSign status={mark.status} side={mark.side} />}
        </span>
      )}
    </div>
  );
}
