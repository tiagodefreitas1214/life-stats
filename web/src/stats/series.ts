// What the Over time chart shows, with no DOM: each charted metric's buckets with their values, goal and ideal lines,
// statuses and tooltip lines, the days its measurement changed, the sentence above each chart, the legend, and the
// grouping the chart can use. A bucket still running (it holds today) has no goal colour and isn't counted in the
// sentence until its result is certain, as the cards count it (the spec's Clarifications).
import { events, judgedOf, loggedDay, marksEvents, today } from '../data';
import { t } from '../i18n';
import { judgedOver } from '../metrics/goals';
import type { Reading } from '../metrics/reading';
import {
  bucketLong,
  bucketShort,
  bucketValue,
  bucketsOf,
  changesIn,
  dayValues,
  goalLineOf,
  granFor,
  isAverage,
  levelNameOf,
  lineStatus,
  rollingAverage,
  startIn,
  statusWord,
  valueText,
  type Bucket,
  type Change,
  type DayValues,
  type GoalLine,
  type Gran,
  type Shown,
  type Status,
} from '../stats';
import { daysFrom } from '../metrics/calendar';
import { excerpt, fmt, fmt1, isWeekend, mean, numText, plural, shortDate, type Counted } from '../util';

/** Why a day has no value: before the metric's first day, paused, skipped, kept from before, measured another way… */
export function blankReason(r: Reading | undefined): string {
  if (!r || r.kind === 'before' || r.kind === 'later') return t('series.notTracked');
  if (r.kind === 'paused') return t('series.paused');
  if (r.kind === 'skipped') return t('series.skipped');
  if (r.kind === 'last' && r.from) return t('series.kept', { date: shortDate(r.from) });
  // It counts, but not on this chart: a value of another type or unit than the one shown.
  if (r.counts) return t('series.otherWay');
  if (r.kind === 'default') return t('series.notYet');
  return t(loggedDay(r.day) ? 'series.blank' : 'series.dayNotLogged');
}

/** The chart's grouping: the one picked, or one chosen from the range's length; never single days for yes/no. */
export function chartGran(chosen: Gran | null, from: string, to: string, metrics: Shown[]): Gran {
  const gran = chosen || granFor(from, to);
  return gran === 'day' && metrics.some((s) => s.summary === 'yes') ? 'week' : gran; // a single yes/no is not a trend
}

interface SeriesPoint {
  v: number | null;
  lo: number | null;
  hi: number | null;
  /** The goal and ideal lines at this bucket; null where it has none. */
  line: GoalLine | null;
  status: Status;
  /** True when the chart's sentence counts it against the goal: it has a line, and it is over or already certain. */
  judged: boolean;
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
  s: Shown;
  pts: SeriesPoint[];
  trend: (number | null)[] | null;
  overall: { v: number | null };
  /** The days its measurement changed, by the bucket they fall in. */
  changes: (Change & { i: number })[];
  withData: SeriesPoint[];
}

const FULL: Record<Gran, number> = { day: 1, week: 4, month: 14 };

/** A goal line's number in words, as the chart counts: "2.5 L", "3 days / week". */
function lineText(s: Shown, v: number, gran: Gran): string {
  if (s.summary === 'average') return s.version.unit ? numText(s.version, Math.round(v * 10) / 10) : fmt1(v);
  return valueText(s, v, gran);
}

/** Everything the chart, the tooltip and the table need to show one metric over these buckets. */
export function chartSeries(s: Shown, buckets: Bucket[], gran: Gran): Series {
  const first = buckets[0]?.days[0] ?? today();
  const last = buckets.at(-1)?.days.at(-1) ?? first;
  const dv: DayValues = dayValues(s, first, last);
  let trend = gran === 'day' && buckets.length >= 10 && s.summary !== 'level' ? rollingAverage(dv.v) : null;
  if (trend && !trend.some((v) => v !== null)) trend = null;
  const whole: Bucket = { key: first, days: buckets.flatMap((b) => b.days) };
  const overall = bucketValue(s, dv, whole, gran === 'day' && !isAverage(s) ? 'week' : gran);
  const dayMean = gran === 'day' ? mean(dv.v.filter((v): v is number => v !== null)) : null;
  // Timeline events show as small diamonds on the charts of the categories in "eventMarkersOn" (Mood by default).
  const marked = marksEvents(s.def);

  const now = today();
  const pts = buckets.map((b, i): SeriesPoint => {
    const r = bucketValue(s, dv, b, gran);
    const line = goalLineOf(s, b, gran);
    const running = b.days[0]! <= now && b.days.at(-1)! >= now;
    const status = running ? runningStatus(s, b, gran, r.v, line) : lineStatus(r.v, line);
    const undecided = running && r.v !== null && line !== null && status === 'neutral';
    const extra: string[] = [];
    const avg7 = trend?.[i] ?? null;
    if (r.v !== null && gran === 'day') {
      if (avg7 !== null) extra.push(t('series.average7', { v: valueText(s, avg7, 'day') }));
      if (dayMean !== null && buckets.length > 2 && s.summary !== 'level') {
        const d = r.v - dayMean;
        extra.push(
          Math.abs(d) < 0.005
            ? t('series.atAverage')
            : t(d > 0 ? 'series.above' : 'series.below', { v: valueText(s, Math.abs(d), 'day') }),
        );
      }
    }
    if (r.v !== null && r.hi !== null && r.lo !== null && gran !== 'day')
      extra.push(t('series.lowHigh', { lo: fmt(r.lo), hi: fmt(r.hi) }));
    if (r.v !== null && s.summary === 'level' && gran !== 'day') extra.push(levelCounts(s, dv, b));
    if (line) extra.push(goalLineWords(s, line, gran));
    if (gran !== 'day') extra.push(t('series.countedOf', { counted: r.counted, count: r.n }));
    const notes = marked ? events.filter((a) => b.days.includes(a.day)) : [];
    for (const a of notes.slice(0, 3)) extra.push('◆ ' + excerpt(a.title || a.text));
    const reading = gran === 'day' ? dv.readings[daysFrom(dv.from, b.key)] : undefined;
    return {
      v: r.v,
      lo: r.lo,
      hi: r.hi,
      line,
      status,
      judged: line !== null && r.v !== null && !undecided,
      extra,
      full: r.n >= FULL[gran],
      mark: notes.length > 0,
      short: bucketShort(b, gran),
      long: bucketLong(b, gran),
      weekend: gran === 'day' && isWeekend(b.key),
      major: gran === 'day' && b.key.endsWith('-01'),
      valueStr:
        r.v !== null ? valueText(s, r.v, gran) : gran === 'day' ? blankReason(reading) : t('stat.nothingLogged'),
      statusStr: undecided
        ? statusWord(status, true)
        : status === 'neutral' || status === 'empty'
          ? ''
          : statusWord(status),
    };
  });
  const bucketOf = (day: string) => buckets.findIndex((b) => b.days[0]! <= day && b.days.at(-1)! >= day);
  const changes = changesIn(s, first, last).map((c) => ({ ...c, i: bucketOf(c.day) }));
  return { s, pts, trend, overall, changes, withData: pts.filter((p) => p.v !== null) };
}

/**
 * The bucket that holds today: its colour only once its result is certain, which is known when it is the goal's own
 * period (this week, for a goal judged by the week): met (★ with the ideal) or missed, as the goal judged it. Any other
 * bucket still running is "in progress", with no goal colour, so the chart never says more than the card.
 */
function runningStatus(s: Shown, b: Bucket, gran: Gran, v: number | null, line: GoalLine | null): Status {
  if (v === null) return 'empty';
  if (!line) return 'neutral';
  const [first, last] = [b.days[0]!, b.days.at(-1)!];
  const results = judgedOf(s.def).results;
  for (let i = results.length - 1; i >= 0 && results[i]!.end >= first; i--) {
    const j = results[i]!;
    if (j.start > first || j.end < last || j.goal.every_days !== null || judgedOver(j.goal) !== gran) continue;
    return j.verdict === 'met' ? (j.ideal ? 'good' : 'ok') : j.verdict === 'missed' ? 'low' : 'neutral';
  }
  return 'neutral';
}

/** "goal 2.5 L or more · ideal 3 L": a bucket's lines in the chart's units, for its tooltip. */
function goalLineWords(s: Shown, line: GoalLine, gran: Gran): string {
  const v = (n: number) => lineText(s, n, gran);
  const goal =
    line.high !== null
      ? t('series.goalBetween', { low: v(line.goal), high: v(line.high) })
      : t(line.lower ? 'series.goalAtMost' : 'series.goalAtLeast', { v: v(line.goal) });
  return goal + (line.ideal !== null ? ' · ' + t('series.ideal', { v: v(line.ideal) }) : '');
}

/** How many days of a bucket had each level above the lowest: "1 low · 2 moderate · 0 high". */
function levelCounts(s: Shown, dv: DayValues, b: Bucket): string {
  const i0 = Math.max(0, daysFrom(dv.from, b.days[0]!));
  const slice = dv.v.slice(i0, i0 + b.days.length);
  const scores = [...new Set(s.def.levels.filter((l) => l.deleted_at === null).map((l) => l.score))].sort(
    (a, z) => a - z,
  );
  return scores
    .slice(1)
    .map((score) => slice.filter((x) => x === score).length + ' ' + levelNameOf(s, score).toLowerCase())
    .join(' · ');
}

/** What one bucket is, as a counted word. */
export const UNIT_WORD: Record<Gran, Counted> = { day: 'day', week: 'week', month: 'month' };

/** One plain sentence: the average, the highest bucket, and how often it was at the goal line or better. */
export function seriesSummary(series: Series, gran: Gran): string {
  const s = series.s,
    parts: string[] = [],
    unitWord = UNIT_WORD[gran];
  if (series.overall.v !== null)
    parts.push(
      t('series.average', {
        v: valueText(s, series.overall.v, isAverage(s) ? gran : 'week'),
        n: plural(series.withData.length, unitWord),
      }),
    );
  const fullOnes = series.withData.filter((p) => p.full);
  if (fullOnes.length >= 2 && s.summary !== 'level') {
    const best = fullOnes.reduce((a, b) => ((b.v ?? 0) > (a.v ?? 0) ? b : a));
    parts.push(t('series.highest', { when: best.long, v: valueText(s, best.v ?? 0, gran) }));
  }
  const judged = series.withData.filter((p) => p.judged);
  if (judged.length) {
    const hits = judged.filter((p) => p.status === 'good' || p.status === 'ok').length;
    parts.push(t('series.atGoal', { hits, n: plural(judged.length, unitWord) }));
  }
  return parts.join(' · ');
}

/** A legend entry: a swatch (its class, or a background for the trend line) and its words. */
export interface LegendItem {
  sw?: string;
  background?: string;
  text: string;
}

/** What the marks mean: goal colours, the trend line, the spread, weekends, events, changes, how rates count. */
export function legendItems(list: Series[], gran: Gran): LegendItem[] {
  const items: LegendItem[] = [];
  const shown = list.map((x) => x.s);
  const lines = list.flatMap((x) => x.pts.map((p) => p.line)).filter((l) => l !== null);
  if (lines.length) {
    if (lines.some((l) => l.ideal !== null)) items.push({ sw: 'f-good', text: t('status.good') });
    items.push({ sw: 'f-ok', text: t('status.ok') }, { sw: 'f-low', text: t('status.low') });
  }
  const trended = list.find((x) => x.trend);
  if (trended)
    items.push({
      sw: 'trend',
      background: isAverage(trended.s) ? trended.s.color : 'var(--fg)',
      text: t('series.trend'),
    });
  if (gran !== 'day' && shown.some(isAverage)) items.push({ sw: 'band', text: t('series.band') });
  if (gran === 'day') items.push({ sw: 'weekend', text: t('series.weekend') });
  if (list.some((x) => x.pts.some((p) => p.mark))) items.push({ sw: 'mark', text: t('series.event') });
  if (list.some((x) => x.changes.length)) items.push({ sw: 'change', text: t('series.change') });
  if (gran !== 'day' && !shown.every(isAverage)) items.push({ text: t('series.rates') });
  return items;
}

/** The Over time chart for one range: the charted metrics, their grouping, and their series from the first day. */
export interface OverTime {
  gran: Gran;
  /** Where the chart starts: the first day of the charted metrics, never before the range. */
  start: string;
  list: Series[];
}

/** null when nothing counts for the charted metrics in the range. */
export function overTime(from: string, to: string, shown: Shown[], chosen: Gran | null): OverTime | null {
  const gran = chartGran(chosen, from, to, shown);
  const starts = shown.map((s) => startIn(s.def, from, to)).filter((d): d is string => d !== null);
  if (!starts.length) return null;
  const start = starts.reduce((a, b) => (b < a ? b : a));
  const buckets = bucketsOf(start, to, gran);
  const list = shown.map((s) => chartSeries(s, buckets, gran));
  if (!list.some((x) => x.withData.length)) return null;
  return { gran, start, list };
}
