// What the Over time chart shows, with no DOM: each charted metric's buckets with their values, statuses and tooltip
// lines, the sentence above each chart, the legend, and the grouping the chart can use.
import {
  CONFIG,
  colorOf,
  dataStart,
  entries,
  events,
  firstLogged,
  isSkipped,
  levelBreakdown,
  numOf,
  valueOf,
} from '../data';
import {
  bucketLong,
  bucketShort,
  bucketValue,
  bucketsOf,
  granFor,
  isAverage,
  isLimit,
  refStatus,
  refsFor,
  rollingAverage,
  statusLabel,
  valueText,
  type Bucket,
  type Gran,
  type Ref,
  type Status,
} from '../stats';
import { t } from '../i18n';
import type { Metric } from '../types';
import { excerpt, fmt, isWeekend, mean, plural, type Counted } from '../util';

/** Why a day has no value: before the metric existed, skipped on purpose, left blank, or never saved. */
export function blankReason(m: Metric, day: string): string {
  const first = firstLogged[m.key];
  if (!first || day < first) return t('series.notTracked');
  if (isSkipped(day, m)) return t('series.skipped');
  return t(entries[day] ? 'series.blank' : 'series.dayNotLogged');
}

/** The chart's grouping: the one picked, or one chosen from the range's length; never single days for yes/no. */
export function chartGran(chosen: Gran | null, from: string, to: string, metrics: Metric[]): Gran {
  const gran = chosen || granFor(from, to);
  return gran === 'day' && metrics.some((m) => m.type === 'bool') ? 'week' : gran; // a single yes/no is not a trend
}

export interface SeriesPoint {
  v: number | null;
  lo: number | null;
  hi: number | null;
  status: Status;
  /** Tooltip lines under the value. */
  extra: string[];
  /** A week or month cut short by the range edge is still drawn, but too thin to call the "highest". */
  full: boolean;
  mark: boolean;
  short: string;
  long: string;
  weekend: boolean;
  major: boolean;
  valueStr: string;
  statusStr: string;
}

export interface Series {
  m: Metric;
  refs: Ref[];
  pts: SeriesPoint[];
  trend: (number | null)[] | null;
  overall: { v: number | null };
  color: string;
  withData: SeriesPoint[];
}

const FULL: Record<Gran, number> = { day: 1, week: 4, month: 14 };

/** Everything the chart, the tooltip and the table need to show one metric over these buckets. */
export function chartSeries(m: Metric, buckets: Bucket[], gran: Gran): Series {
  const refs = refsFor(m, gran);
  const allDays = buckets.flatMap((b) => b.days);
  let trend = gran === 'day' && buckets.length >= 10 && m.type !== 'level' ? rollingAverage(m, allDays) : null;
  if (trend && !trend.some((v) => v !== null)) trend = null;
  const overall = bucketValue(m, allDays, gran === 'day' && !isAverage(m) ? 'week' : gran);
  const dayMean =
    gran === 'day' ? mean(allDays.map((d) => numOf(d, m)).filter((v): v is number => v !== undefined)) : null;
  // Timeline events show as small diamonds on the charts of the categories in "eventMarkersOn" (Mood by default).
  const marked = (CONFIG?.eventMarkersOn || ['mood']).includes(m.category || '');

  const pts = buckets.map((b, i): SeriesPoint => {
    const r = bucketValue(m, b.days, gran);
    const status = refStatus(r.v, refs);
    const extra: string[] = [];
    const avg7 = trend?.[i] ?? null;
    if (r.v !== null && gran === 'day') {
      if (avg7 !== null) extra.push(t('series.average7', { v: valueText(m, avg7, 'day') }));
      if (dayMean !== null && buckets.length > 2) {
        const d = r.v - dayMean;
        extra.push(
          Math.abs(d) < 0.005
            ? t('series.atAverage')
            : t(d > 0 ? 'series.above' : 'series.below', { v: valueText(m, Math.abs(d), 'day') }),
        );
      }
    }
    if (r.v !== null && r.hi !== null && r.lo !== null && gran !== 'day')
      extra.push(t('series.lowHigh', { lo: fmt(r.lo), hi: fmt(r.hi) }));
    if (r.v !== null && m.type === 'level' && gran !== 'day')
      extra.push(
        levelBreakdown(
          m,
          b.days.map((d) => valueOf(d, m.key)).filter((v) => v !== undefined),
        ),
      );
    if (gran !== 'day') extra.push(t('series.loggedOf', { logged: r.logged, count: r.n }));
    const notes = marked ? events.filter((a) => b.days.includes(a.day)) : [];
    for (const a of notes.slice(0, 3)) extra.push('◆ ' + excerpt(a.title || a.text));
    return {
      v: r.v,
      lo: r.lo,
      hi: r.hi,
      status,
      extra,
      full: r.n >= FULL[gran],
      mark: notes.length > 0,
      short: bucketShort(b, gran),
      long: bucketLong(b, gran),
      weekend: gran === 'day' && isWeekend(b.key),
      major: gran === 'day' && b.key.endsWith('-01'),
      valueStr:
        r.v !== null ? valueText(m, r.v, gran) : gran === 'day' ? blankReason(m, b.key) : t('stat.nothingLogged'),
      statusStr: status === 'neutral' || status === 'empty' ? '' : statusLabel(status, refs),
    };
  });
  return { m, refs, pts, trend, overall, color: colorOf(m), withData: pts.filter((p) => p.v !== null) };
}

/** What one bucket is, as a counted word. */
export const UNIT_WORD: Record<Gran, Counted> = { day: 'day', week: 'week', month: 'month' };

/** One plain sentence: the average, the highest bucket, and how often the goal was met. */
export function seriesSummary(s: Series, gran: Gran): string {
  const m = s.m,
    parts: string[] = [],
    unitWord = UNIT_WORD[gran];
  if (s.overall.v !== null)
    parts.push(
      t('series.average', {
        v: valueText(m, s.overall.v, isAverage(m) ? gran : 'week'),
        n: plural(s.withData.length, unitWord),
      }),
    );
  const fullOnes = s.withData.filter((p) => p.full);
  if (fullOnes.length >= 2) {
    const best = fullOnes.reduce((a, b) => ((b.v ?? 0) > (a.v ?? 0) ? b : a));
    parts.push(t('series.highest', { when: best.long, v: valueText(m, best.v ?? 0, gran) }));
  }
  if (s.refs.length) {
    const hits = s.withData.filter((p) => p.status === 'good' || p.status === 'ok').length;
    const bar = isLimit(s.refs)
      ? t('series.atOrUnder', { v: s.refs[s.refs.length - 1]!.amount })
      : s.refs.some((r) => r.cls === 'ok')
        ? t('series.atFloor')
        : t('series.atOrAbove', { label: s.refs[0]!.label });
    parts.push(t('series.hits', { hits, n: plural(s.withData.length, unitWord), bar }));
  }
  return parts.join(' · ');
}

/** A legend entry: a swatch (its class, or a background for the trend line) and its words. */
export interface LegendItem {
  sw?: string;
  background?: string;
  text: string;
}

/** What the marks mean: goal colours, the trend line, the spread, weekends, events, and how rates are counted. */
export function legendItems(list: Series[], gran: Gran): LegendItem[] {
  const items: LegendItem[] = [];
  const ms = list.map((s) => s.m);
  const goals = list.filter((s) => s.refs.length);
  if (goals.length) {
    const refs = goals[0]!.refs,
      mixed = goals.length > 1;
    if (goals.some((s) => s.refs.some((r) => r.cls === 'good')))
      items.push({ sw: 'f-good', text: mixed ? t('series.goalMet') : statusLabel('good', refs) });
    if (goals.some((s) => s.refs.some((r) => r.cls === 'ok')))
      items.push({ sw: 'f-ok', text: mixed ? t('series.floorMet') : statusLabel('ok', refs) });
    items.push({ sw: 'f-low', text: mixed ? t('series.goalMissed') : statusLabel('low', refs) });
  }
  const trended = list.find((s) => s.trend);
  if (trended)
    items.push({
      sw: 'trend',
      background: isAverage(trended.m) ? trended.color : 'var(--fg)',
      text: t('series.trend'),
    });
  if (gran !== 'day' && ms.some(isAverage)) items.push({ sw: 'band', text: t('series.band') });
  if (gran === 'day') items.push({ sw: 'weekend', text: t('series.weekend') });
  if (list.some((s) => s.pts.some((p) => p.mark))) items.push({ sw: 'mark', text: t('series.event') });
  if (gran !== 'day' && !ms.every(isAverage)) items.push({ text: t('series.rates') });
  return items;
}

/** The Over time chart for one range: the charted metrics, their grouping, and their series from the first entry. */
export interface OverTime {
  ms: Metric[];
  gran: Gran;
  /** Single days can't be picked: a yes/no habit is charted. */
  anyBool: boolean;
  /** Where the chart starts: the first entry of the charted metrics, never before the range. */
  start: string;
  buckets: Bucket[];
  list: Series[];
}

/** null when nothing was logged for the charted metrics in the range. */
export function overTime(from: string, to: string, ms: Metric[], chosen: Gran | null): OverTime | null {
  const anyBool = ms.some((x) => x.type === 'bool');
  const gran = chartGran(chosen, from, to, ms);
  const start = dataStart(ms, from);
  if (start === null || start > to) return null;
  const buckets = bucketsOf(start, to, gran);
  const list = ms.map((x) => chartSeries(x, buckets, gran));
  if (!list.some((s) => s.withData.length)) return null;
  return { ms, gran, anyBool, start, buckets, list };
}
