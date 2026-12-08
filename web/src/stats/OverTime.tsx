// The Over time panel: the metric and compare selects, Day / Week / Month, the chart(s) with their summary, the
// legend, and the same numbers as a table. The chart is drawn at its real pixel width, so it is measured each time
// it is drawn and again when the window changes size.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CatDot } from '../components/CatDot';
import { catOf, catVars, groupedMetrics } from '../data';
import { TimeSeries, type TimeSeriesProps } from '../charts/TimeSeries';
import { MIN_PAIR_DAYS, fmtR, linkWords, pairValues, pearson } from '../correlate';
import { openPair } from '../corr/selection';
import { isAverage, yLabelFor, type Gran } from '../stats';
import type { Metric } from '../types';
import { fmt, fmt1, fmtClock, isHM, listDays, plural, shortDate } from '../util';
import { chooseCompare, chooseGran, chooseMetric, type StatsPlace } from './place';
import { UNIT_WORD, chartGran, legendItems, overTime, seriesSummary, type Series } from './series';

const GRANS: { gran: Gran; label: string }[] = [
  { gran: 'day', label: 'Day' },
  { gran: 'week', label: 'Week' },
  { gran: 'month', label: 'Month' },
];
const COLUMN: Record<Gran, string> = { day: 'Day', week: 'Week', month: 'Month' };

type ChartProps = Omit<TimeSeriesProps, 'width' | 'animate' | 'active' | 'onHover'>;

export function OverTime(p: {
  draw: number;
  from: string;
  to: string;
  place: StatsPlace;
  m: Metric;
  m2: Metric | null;
}) {
  const { draw, from, to, place, m, m2 } = p;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [resized, setResized] = useState(-1); // the draw a resize redrew without drawing it in again
  const [hover, setHover] = useState<{ draw: number; i: number | null }>({ draw, i: null });

  const data = useMemo(() => {
    const ms = m2 ? [m, m2] : [m];
    const chart = overTime(from, to, ms, place.gran);
    // `draw` is kept with it: each draw reads the log again.
    return { draw, ms, chart, charts: chart ? chartProps(chart.list, chart.gran, !!m2) : [] };
  }, [from, to, m, m2, place.gran, draw]);

  // Measured each time it is drawn (the tab may have opened at another size), before the browser paints.
  useLayoutEffect(() => {
    if (box.current) setWidth(box.current.clientWidth || 720);
  }, [draw]);

  useEffect(() => {
    let timer: number | undefined;
    let lastWidth = window.innerWidth;
    const resize = () => {
      if (window.innerWidth === lastWidth) return; // phones fire resize when the address bar slides away
      lastWidth = window.innerWidth;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const node = box.current;
        if (!node || !node.clientWidth) return; // the tab is hidden: it is measured when it opens
        setResized(draw);
        setWidth(node.clientWidth);
      }, 150);
    };
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      clearTimeout(timer);
    };
  }, [draw]);

  const chart = data.chart;
  const anyBool = data.ms.some((x) => x.type === 'bool');
  const shownGran = chartGran(place.gran, from, to, data.ms);
  const active = hover.draw === draw ? hover.i : null;
  const names = data.ms.map((x) => x.label).join(' or ');

  let body: ReactNode = null;
  if (!chart) {
    body = <div className="empty">{'Nothing logged for ' + names + ' in this range yet.'}</div>;
  } else if (width) {
    body = chart.list.map((s, k) => {
      const props = data.charts[k]!;
      return (
        <div key={s.m.key + k} className="series" style={catVars(catOf(s.m))}>
          <div className="serieshead">
            <CatDot />
            <b data-user-text>{s.m.label}</b>
            <span>{seriesSummary(s, chart.gran)}</span>
          </div>
          {s.withData.length ? (
            <TimeSeries
              key={draw}
              {...props}
              width={width}
              animate={resized !== draw}
              active={active}
              onHover={(i) => setHover({ draw, i })}
            />
          ) : (
            <div className="empty">{'Nothing logged for ' + s.m.label + ' in this range yet.'}</div>
          )}
        </div>
      );
    });
  }

  return (
    <div className="panel" id="chart-panel">
      <div className="panelhead">
        <h2>Over time</h2>
        <div className="chartctl">
          <select
            id="chart-metric"
            aria-label="Metric to chart"
            value={m.key}
            onChange={(e) => chooseMetric(e.target.value)}
          >
            <MetricOptions />
          </select>
          <select
            id="chart-compare"
            aria-label="Second metric to compare with"
            value={m2 ? m2.key : ''}
            onChange={(e) => chooseCompare(e.target.value)}
          >
            <option value="">Compare with…</option>
            <MetricOptions />
          </select>
          <div className="seg" id="gran" role="group" aria-label="Group by">
            {GRANS.map((g) => {
              const off = g.gran === 'day' && anyBool;
              return (
                <button
                  key={g.gran}
                  type="button"
                  data-gran={g.gran}
                  aria-pressed={g.gran === shownGran}
                  disabled={off}
                  title={off ? 'Yes/no habits are shown per week or month' : ''}
                  onClick={() => chooseGran(g.gran)}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="chartsum" id="chart-summary">
        {chart && <ChartNotes from={from} to={to} start={chart.start} m={m} m2={m2} />}
      </p>
      <div id="chart" className="charts" ref={box}>
        {body}
      </div>
      <div className="chartlegend" id="chart-legend">
        {chart &&
          legendItems(chart.list, chart.gran).map((item) =>
            item.sw ? (
              <span key={item.text}>
                <i className={'sw ' + item.sw} style={item.background ? { background: item.background } : undefined} />
                {item.text}
              </span>
            ) : (
              <span key={item.text}>{item.text}</span>
            ),
          )}
      </div>
      <div id="chart-table" className="tableview">
        {chart && <ChartTable list={chart.list} gran={chart.gran} />}
      </div>
    </div>
  );
}

/** The metrics by category, for both selects. */
function MetricOptions() {
  return groupedMetrics().map((g) => (
    <optgroup key={g.cat.key} label={g.cat.label}>
      {g.metrics.map((x) => (
        <option key={x.key} value={x.key} data-user-text>
          {x.label}
        </option>
      ))}
    </optgroup>
  ));
}

/** What each chart draws, made once per draw so moving the crosshair doesn't plan the charts again. */
function chartProps(list: Series[], gran: Gran, stacked: boolean): ChartProps[] {
  const tips = (i: number) => <ChartTip list={list} i={i} />;
  const right = list.some((x) => x.refs.length) ? 78 : 18; // the same plot width in both, so the days line up
  return list.map((s) => {
    const m = s.m;
    // A level on single days is drawn by name, shortened to fit the axis: None, Low, Mod., High.
    const levelDay = m.type === 'level' && gran === 'day';
    const levelShort = (v: number) => {
      const n = Number.isInteger(v) ? (m.levels || [])[v] : null;
      return !n ? '' : n.length > 4 ? n.slice(0, 3) + '.' : n;
    };
    return {
      kind: isAverage(m) ? 'line' : 'columns',
      points: s.pts,
      tips,
      refs: s.refs,
      trend: s.trend,
      color: s.color,
      yLabel: yLabelFor(m, gran),
      height: stacked ? 236 : 290,
      right,
      fmt: isHM(m) ? fmtClock : levelDay ? levelShort : isAverage(m) ? fmt : fmt1,
      tickFmt: isHM(m) ? fmtClock : levelDay ? levelShort : null,
      min: m.type === 'scale' ? (m.min ?? null) : 0,
      max: m.type === 'scale' ? (m.max ?? null) : null,
      aria: m.label + ', ' + yLabelFor(m, gran) + ', ' + plural(s.pts.length, UNIT_WORD[gran]),
    };
  });
}

/** Tooltip for bucket i: the date, then each charted metric's value, status and details. */
function ChartTip({ list, i }: { list: Series[]; i: number }) {
  const many = list.length > 1;
  return (
    <>
      <b>{list[0]?.pts[i]?.long}</b>
      {list.map((s) => {
        const pt = s.pts[i];
        if (!pt) return null;
        const sw = <i className="tipsw" style={{ background: s.color }} />;
        return (
          <div key={s.m.key} className="tipser">
            {many && (
              <div className="tipname" data-user-text>
                {sw}
                {s.m.label}
              </div>
            )}
            <div className="tipval">
              {many ? null : sw}
              {pt.valueStr}
              {pt.statusStr && (
                <>
                  {' '}
                  <span className={'pill s-' + pt.status}>{pt.statusStr}</span>
                </>
              )}
            </div>
            {pt.extra.map((x, k) => (
              <div key={k} className="tipsub">
                {x}
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

/** Under the title: where the chart starts and, when comparing, how the two relate. */
function ChartNotes(p: { from: string; to: string; start: string; m: Metric; m2: Metric | null }) {
  const { m, m2 } = p;
  let pair: ReactNode = null;
  if (m2) {
    const v = pairValues(m, m2, listDays(p.start, p.to), 0),
      r = pearson(v.xs, v.ys);
    pair = (
      <span>
        {v.n < MIN_PAIR_DAYS || r === null
          ? 'Not enough days with both logged to measure how they move together yet. '
          : 'On the same days they show ' + linkWords(r) + ' (r = ' + fmtR(r) + ', ' + plural(v.n, 'day') + '). '}
        <button type="button" className="linkbtn" onClick={() => openPair(m, m2)}>
          Explain this pair
        </button>
      </span>
    );
  }
  return (
    <>
      {p.start > p.from && (
        <span>
          {'Starts on ' + shortDate(p.start) + ', the first entry for ' + (m2 ? 'either metric' : m.label) + '.'}
        </span>
      )}
      {pair}
    </>
  );
}

/** The same numbers as a table, newest first, for reading exact values without hovering. It stays open between
    draws once opened. */
function ChartTable({ list, gran }: { list: Series[]; gran: Gran }) {
  const rows = list[0]?.pts.map((pt, i) => (
    <tr key={i}>
      <td>{pt.long}</td>
      {list.map((s) => {
        const q = s.pts[i]!;
        return (
          <td key={s.m.key} className={q.v === null ? 'none' : ''}>
            {q.valueStr + (q.statusStr ? '  ' + q.statusStr : '')}
          </td>
        );
      })}
    </tr>
  ));
  return (
    <details>
      <summary>Show as table</summary>
      <div className="scroll">
        <table className="log charttable">
          <thead>
            <tr>
              <th>{COLUMN[gran]}</th>
              {list.map((s) => (
                <th key={s.m.key} data-user-text>
                  {s.m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{rows?.reverse()}</tbody>
        </table>
      </div>
    </details>
  );
}
