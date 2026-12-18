// The two charts that explain a pair: a scatter of two numbers (one dot per day, a dashed trend line, the median
// split), and for a yes/no habit against a number one row of dots per answer with each row's average marked.
// Days with the same values share one bigger dot; each dot's tooltip names its days.
import { nameOf } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { fmt, mean, plural, textPx } from '../util';
import { axisFor, groupPoints } from './scatterPlan';
import { tipProps } from './tip';

const axisTitle = (m: Metric) => m.label + (m.unit ? ' (' + m.unit + ')' : '');

function Dot({ cx, cy, n, tip, color }: { cx: number; cy: number; n: number; tip: string; color: string }) {
  const rad = Math.min(10, 4 + 2 * Math.sqrt(n - 1));
  return (
    <g data-tip={tip}>
      <circle cx={cx} cy={cy} r={Math.max(12, rad + 4)} fill="transparent" />
      <circle cx={cx} cy={cy} r={rad} fill={color || 'var(--accent)'} stroke="var(--surface)" strokeWidth="2" />
    </g>
  );
}

/**
 * A number against a number. `slope` is the least-squares slope of ys against xs, drawn as the trend line; `median`
 * is where the days split into a higher and a lower half, or null when they don't.
 */
export function Scatter(p: {
  a: Metric;
  b: Metric;
  xs: number[];
  ys: number[];
  r: number | null;
  slope: number;
  median: number | null;
  color: string;
}) {
  const { a, b, xs, ys, r, slope, median } = p;
  const W = 560,
    H = 310,
    L = 44,
    R = 16,
    T = 26,
    B = 46;
  const ax = axisFor(a, xs),
    ay = axisFor(b, ys);
  const px = (v: number) => L + ((v - ax.lo) / (ax.hi - ax.lo)) * (W - L - R);
  const py = (v: number) => T + (1 - (v - ay.lo) / (ay.hi - ay.lo)) * (H - T - B);

  // Least-squares trend line over the logged x range, only when there is some link to show.
  let trend = null;
  if (r !== null && Math.abs(r) >= 0.1) {
    const mx = mean(xs)!,
      my = mean(ys)!;
    const at = (x: number) => Math.max(ay.lo, Math.min(ay.hi, my + slope * (x - mx)));
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs);
    trend = (
      <line
        x1={px(x0)}
        x2={px(x1)}
        y1={py(at(x0))}
        y2={py(at(x1))}
        stroke="var(--muted)"
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
    );
  }
  return (
    <div className="chartbox" {...tipProps()}>
      <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label={t('chart.scatter', { a: a.label, b: b.label })}>
        {ay.ticks.map((tick) => [
          <line key={'l' + tick} x1={L} x2={W - R} y1={py(tick)} y2={py(tick)} stroke="var(--line)" />,
          <text
            key={'t' + tick}
            x={L - 8}
            y={py(tick) + 4}
            textAnchor="end"
            style={{ fontSize: textPx(11) }}
            className="num"
            fill="var(--muted)"
          >
            {fmt(tick)}
          </text>,
        ])}
        {ax.ticks.map((tick) => (
          <text
            key={tick}
            x={px(tick)}
            y={H - B + 18}
            textAnchor="middle"
            style={{ fontSize: textPx(11) }}
            className="num"
            fill="var(--muted)"
          >
            {fmt(tick)}
          </text>
        ))}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--muted)" />
        <text x={W - R} y={H - 6} textAnchor="end" style={{ fontSize: textPx(12) }} fill="var(--muted)">
          {axisTitle(a) + ' →'}
        </text>
        <text x={L} y="14" style={{ fontSize: textPx(12) }} fill="var(--muted)">
          {'↑ ' + axisTitle(b)}
        </text>
        {trend}
        {median !== null && (
          <>
            <line
              x1={px(median)}
              x2={px(median)}
              y1={T}
              y2={H - B}
              stroke="var(--muted)"
              strokeWidth="1"
              opacity=".6"
            />
            <text x={px(median) + 5} y={T + 11} style={{ fontSize: textPx(11) }} fill="var(--muted)">
              {t('chart.higher', { name: nameOf(a) })}
            </text>
          </>
        )}
        {groupPoints(xs, ys).map((pt) => (
          <Dot
            key={pt.x + '|' + pt.y}
            cx={px(pt.x)}
            cy={py(pt.y)}
            n={pt.n}
            tip={nameOf(a) + ' ' + fmt(pt.x) + ' · ' + nameOf(b) + ' ' + fmt(pt.y) + ' — ' + plural(pt.n, 'day')}
            color={p.color}
          />
        ))}
      </svg>
    </div>
  );
}

/** A yes/no habit against a number: one row of dots per answer, with each row's average marked. */
export function Strip(p: { g: Metric; v: Metric; gs: number[]; vs: number[]; color: string }) {
  const { g, v, gs, vs } = p;
  const W = 560,
    H = 190,
    L = 92,
    R = 16,
    T = 18,
    B = 46;
  const ax = axisFor(v, vs);
  const px = (x: number) => L + ((x - ax.lo) / (ax.hi - ax.lo)) * (W - L - R);
  return (
    <div className="chartbox" {...tipProps()}>
      <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label={t('chart.strip', { v: v.label, g: g.label })}>
        {ax.ticks.map((tick) => [
          <line key={'l' + tick} x1={px(tick)} x2={px(tick)} y1={T} y2={H - B} stroke="var(--line)" />,
          <text
            key={'t' + tick}
            x={px(tick)}
            y={H - B + 18}
            textAnchor="middle"
            style={{ fontSize: textPx(11) }}
            className="num"
            fill="var(--muted)"
          >
            {fmt(tick)}
          </text>,
        ])}
        <text x={W - R} y={H - 6} textAnchor="end" style={{ fontSize: textPx(12) }} fill="var(--muted)">
          {axisTitle(v) + ' →'}
        </text>
        {[1, 0].map((yes) => {
          const y = yes ? T + 30 : T + 96;
          const vals = vs.filter((_, i) => gs[i] === yes);
          const avg = mean(vals);
          return [
            <text
              key={'n' + yes}
              x={L - 14}
              y={y + 4}
              textAnchor="end"
              style={{ fontSize: textPx(12.5) }}
              fill="var(--fg)"
            >
              {t(yes ? 'chart.yes' : 'chart.no', { name: nameOf(g) })}
            </text>,
            ...groupPoints(
              vals,
              vals.map(() => y),
            ).map((pt) => (
              <Dot
                key={yes + '|' + pt.x}
                cx={px(pt.x)}
                cy={y}
                n={pt.n}
                tip={nameOf(v) + ' ' + fmt(pt.x) + ' — ' + plural(pt.n, 'day')}
                color={p.color}
              />
            )),
            avg === null ? null : (
              <line
                key={'a' + yes}
                x1={px(avg)}
                x2={px(avg)}
                y1={y - 18}
                y2={y + 18}
                stroke="var(--fg)"
                strokeWidth="2"
              />
            ),
            avg === null ? null : (
              <text
                key={'v' + yes}
                x={px(avg)}
                y={y - 22}
                textAnchor="middle"
                style={{ fontSize: textPx(11) }}
                className="num"
                fill="var(--fg)"
              >
                {t('chart.avg', { v: fmt(avg) })}
              </text>
            ),
          ];
        })}
      </svg>
    </div>
  );
}
