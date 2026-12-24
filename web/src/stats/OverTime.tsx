// The Over time panel: the metric and compare selects, Day / Week / Month, the chart(s) with their summary, the
// legend, and the same numbers as a table. The chart is drawn at its real pixel width, so it is measured each time
// it is drawn and again when the window changes size.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CatDot } from '../components/CatDot';
import { CardBoundary } from '../components/CardBoundary';
import { Summary } from '../components/Summary';
import { activeGroups, groupedDefs, isArchived } from '../data';
import { t } from '../i18n';
import { TimeSeries, type TimeSeriesProps } from '../charts/TimeSeries';
import { MIN_PAIR_DAYS, pairValues, pearson } from '../correlations/maths';
import { columnsOf } from '../correlations/pairs';
import { openPair } from '../correlations/selection';
import { fmtR, linkWords } from '../correlations/words';
import type { MetricDef } from '../metrics/defs';
import { isAverage, levelNameOf, measuredBefore, shownOf, yLabelFor, type Gran, type Shown } from '../stats';
import { fmt, fmt1, fmtClock, isHM, listDays, plural, shortDate } from '../util';
import { chooseCompare, chooseDates, chooseGran, chooseMetric, type StatsPlace } from './place';
import { UNIT_WORD, chartGran, legendItems, overTime, seriesSummary, type Series } from './series';
import { ArchivedMark } from '../components/ArchivedMark';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';

const GRANS: Gran[] = ['day', 'week', 'month'];
/** "Day", "Week", "Month": a grouping's button, and the table's first column. */
const granName = (g: Gran) => t('overTime.' + g);

type ChartProps = Omit<TimeSeriesProps, 'width' | 'animate' | 'active' | 'onHover'>;

export function OverTime(p: {
  draw: number;
  from: string;
  to: string;
  place: StatsPlace;
  m: MetricDef;
  m2: MetricDef | null;
}) {
  const { draw, from, to, place } = p;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [resized, setResized] = useState(-1); // the draw a resize redrew without drawing it in again
  const [hover, setHover] = useState<{ draw: number; i: number | null }>({ draw, i: null });

  const data = useMemo(() => {
    // Each drawn as measured at the range's end, its ratings on today's range.
    const ms = (p.m2 ? [p.m, p.m2] : [p.m]).map((def) => shownOf(def, to)).filter((s): s is Shown => s !== null);
    const chart = ms.length ? overTime(from, to, ms, place.gran) : null;
    // `draw` is kept with it: each draw reads the log again.
    return { draw, ms, chart, charts: chart ? chartProps(chart.list, chart.gran, ms.length > 1) : [] };
  }, [from, to, p.m, p.m2, place.gran, draw]);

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
  const anyBool = data.ms.some((x) => x.summary === 'yes');
  const shownGran = chartGran(place.gran, from, to, data.ms);
  const active = hover.draw === draw ? hover.i : null;
  const names = data.ms.map((x) => x.name).join(t('common.or'));

  let body: ReactNode = null;
  if (!chart) {
    body = <div className="empty">{t('overTime.nothingFor', { names })}</div>;
  } else if (width) {
    body = chart.list.map((s, k) => {
      const props = data.charts[k]!;
      return (
        <div key={s.s.key + k} className="series" style={{ '--cat': s.s.color } as CSSProperties}>
          <div className="serieshead">
            <CatDot />
            <Icon name={s.s.def.metric.icon} />
            <b data-user-text>{s.s.name}</b>
            <ArchivedMark def={s.s.def} />
            <span>{seriesSummary(s, chart.gran)}</span>
          </div>
          {s.withData.length ? (
            <CardBoundary name="chart">
              <TimeSeries
                key={draw}
                {...props}
                width={width}
                animate={resized !== draw}
                active={active}
                onHover={(i) => setHover({ draw, i })}
              />
            </CardBoundary>
          ) : (
            <div className="empty">{t('overTime.nothingFor', { names: s.s.name })}</div>
          )}
        </div>
      );
    });
  }

  return (
    <div className="panel" id="chart-panel" tabIndex={-1}>
      <div className="panelhead">
        <h2>{t('overTime.heading')}</h2>
        <div className="chartctl">
          <select
            id="chart-metric"
            aria-label={t('overTime.metric')}
            value={p.m.metric.id}
            onChange={(e) => chooseMetric(e.target.value)}
          >
            <MetricOptions />
          </select>
          <select
            id="chart-compare"
            aria-label={t('overTime.compare')}
            value={p.m2 ? p.m2.metric.id : ''}
            onChange={(e) => chooseCompare(e.target.value)}
          >
            <option value="">{t('overTime.compareWith')}</option>
            <MetricOptions />
          </select>
          <div className="seg" id="gran" role="group" aria-label={t('overTime.groupBy')}>
            {GRANS.map((g) => {
              const off = g === 'day' && anyBool;
              return (
                <button
                  key={g}
                  type="button"
                  data-gran={g}
                  aria-pressed={g === shownGran}
                  disabled={off}
                  title={off ? t('overTime.boolGran') : ''}
                  onClick={() => chooseGran(g)}
                >
                  {granName(g)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="chartsum" id="chart-summary">
        {chart && <ChartNotes from={from} to={to} start={chart.start} ms={data.ms} />}
        <OtherWayNote from={from} to={to} ms={data.ms} />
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
                {item.sign ? <UiIcon name={item.sign} lead /> : null}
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

/** The metrics in use by category, then the archived ones, for both selects. */
function MetricOptions() {
  const archived = groupedDefs().flatMap((g) => g.metrics.filter(isArchived));
  const option = (x: MetricDef) => (
    <option key={x.metric.id} value={x.metric.id} data-user-text>
      {x.metric.name}
    </option>
  );
  return [
    ...activeGroups().map((g) => (
      <optgroup key={g.cat.key} label={g.cat.label}>
        {g.metrics.map(option)}
      </optgroup>
    )),
    archived.length ? (
      <optgroup key="archived" label={t('lifecycle.archivedGroup')}>
        {archived.map(option)}
      </optgroup>
    ) : null,
  ];
}

/** What each chart draws, made once per draw so moving the crosshair doesn't plan the charts again. */
function chartProps(list: Series[], gran: Gran, stacked: boolean): ChartProps[] {
  const tips = (i: number) => <ChartTip list={list} i={i} />;
  // The same plot width in both, so the days line up; room on the right for the lines' words.
  const right = list.some((x) => x.pts.some((pt) => pt.line)) ? 78 : 18;
  return list.map((x) => {
    const s = x.s,
      v = s.version;
    // A level on single days is drawn by name, shortened to fit the axis: None, Low, Mod., High.
    const levelDay = s.summary === 'level' && gran === 'day';
    const levelShort = (n: number) => {
      const live = Number.isInteger(n) && s.def.levels.some((l) => l.score === n && l.deleted_at === null);
      const name = live ? levelNameOf(s, n) : '';
      return name.length > 4 ? name.slice(0, 3) + '.' : name;
    };
    const f = isHM(v) ? fmtClock : levelDay ? levelShort : isAverage(s) ? fmt : fmt1;
    // The words at the lines' right end are the last bucket's: a goal that changed says what it is now.
    const last = [...x.pts].reverse().find((pt) => pt.line)?.line ?? null;
    return {
      kind: isAverage(s) ? 'line' : 'columns',
      points: x.pts,
      tips,
      goal: x.pts.map((pt) => pt.line?.goal ?? null),
      high: x.pts.map((pt) => pt.line?.high ?? null),
      ideal: x.pts.map((pt) => pt.line?.ideal ?? null),
      goalLabel: last
        ? t('series.goalLine', { v: last.high !== null ? f(last.goal) + '–' + f(last.high) : f(last.goal) })
        : '',
      idealLabel: last && last.ideal !== null ? t('series.ideal', { v: f(last.ideal) }) : '',
      changes: x.changes.map((c) => ({ i: c.i, label: c.label })),
      trend: x.trend,
      color: s.color,
      yLabel: yLabelFor(s, gran),
      height: stacked ? 236 : 290,
      right,
      fmt: f,
      tickFmt: isHM(v) ? fmtClock : levelDay ? levelShort : null,
      min: v.type === 'scale' ? (v.min ?? null) : 0,
      max: v.type === 'scale' ? (v.max ?? null) : null,
      aria: s.name + ', ' + yLabelFor(s, gran) + ', ' + plural(x.pts.length, UNIT_WORD[gran]),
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
        const sw = <i className="tipsw" style={{ background: s.s.color }} />;
        return (
          <div key={s.s.key} className="tipser">
            {many && (
              <div className="tipname" data-user-text>
                {sw}
                {s.s.name}
              </div>
            )}
            <div className="tipval">
              {many ? null : sw}
              {pt.valueStr}
              {pt.statusStr && (
                <>
                  {' '}
                  <span className={'pill s-' + pt.status}>
                    {pt.sign ? <UiIcon name={pt.sign} lead /> : null}
                    {pt.statusStr}
                  </span>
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
function ChartNotes(p: { from: string; to: string; start: string; ms: Shown[] }) {
  const [m, m2] = p.ms;
  if (!m) return null;
  let pair: ReactNode = null;
  if (m2) {
    // As the correlations count them: days with nothing logged at all are left out.
    const cols = columnsOf(listDays(p.start, p.to));
    const v = pairValues(cols.of(m), cols.of(m2), cols.days, 0),
      r = pearson(v.xs, v.ys);
    pair = (
      <span>
        {(v.n < MIN_PAIR_DAYS || r === null
          ? t('overTime.notEnough')
          : t('overTime.sameDays', { link: linkWords(r), r: fmtR(r), days: plural(v.n, 'day') })) + ' '}
        <button type="button" className="linkbtn" onClick={() => openPair(m.key, m2.key)}>
          {t('overTime.explain')}
        </button>
      </span>
    );
  }
  return (
    <>
      {p.start > p.from && (
        <span>
          {t('overTime.startsOn', { date: shortDate(p.start), what: m2 ? t('overTime.eitherMetric') : m.name })}
        </span>
      )}
      {pair}
    </>
  );
}

/**
 * Where a chart leaves out days measured another way (before a new type or a unit of another size), a button that
 * shows them: the range those days cover, charted as they were measured then.
 */
function OtherWayNote(p: { from: string; to: string; ms: Shown[] }) {
  return p.ms.map((s) => {
    const before = measuredBefore(s, p.from, p.to);
    if (!before) return null;
    return (
      <span key={s.key}>
        {' '}
        <button type="button" className="linkbtn" onClick={() => chooseDates(before.from, before.to)}>
          {t('overTime.otherWay', { name: s.name, date: shortDate(before.to) })}
        </button>
      </span>
    );
  });
}

/** The same numbers as a table, newest first, for reading exact values without hovering. It stays open between
    draws once opened. */
function ChartTable({ list, gran }: { list: Series[]; gran: Gran }) {
  const rows = list[0]?.pts.map((pt, i) => (
    <tr key={i}>
      <td>{pt.long}</td>
      {list.map((s) => {
        const q = s.pts[i]!;
        // A level's day shows its name, which the user wrote.
        const name = s.s.summary === 'level' && gran === 'day' && q.v !== null;
        return (
          <td key={s.s.key} className={q.v === null ? 'none' : ''}>
            {name ? <span data-user-text>{q.valueStr}</span> : q.valueStr}
            {q.statusStr ? (
              <span className="tablemark">
                {q.sign ? <UiIcon name={q.sign} lead /> : null}
                {q.statusStr}
              </span>
            ) : null}
          </td>
        );
      })}
    </tr>
  ));
  return (
    <details>
      <Summary>{t('overTime.table')}</Summary>
      <div className="scroll">
        <table className="log charttable">
          <thead>
            <tr>
              <th>{granName(gran)}</th>
              {list.map((s) => (
                <th key={s.s.key} data-user-text>
                  {s.s.name}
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
