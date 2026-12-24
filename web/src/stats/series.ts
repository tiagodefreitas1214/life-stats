// What the Over time chart shows, with no DOM: each charted metric's buckets with their values, goal and ideal lines,
// statuses and tooltip lines, the days its measurement changed, the sentence above each chart, the legend, and the
// grouping the chart can use. A bucket that is the goal's own period (a week, for a goal judged by the week) is
// coloured and counted as the goal judged it, as the cards count it; any other bucket against its goal line, and
// not at all while it runs (the spec's Clarifications).
import { events, judgedOf, loggedDay, marksEvents, today } from '../data';
import { t } from '../i18n';
import type { UiIconName } from '../icons/interface';
import { versionOn } from '../metrics/defs';
import { goalKind, judgedOver, type Judged } from '../metrics/goals';
import type { Reading } from '../metrics/reading';
import {
  bucketLong,
  bucketShort,
  bucketValue,
  bucketsOf,
  changesIn,
  conditionText,
  dayValues,
  goalLineOf,
  granFor,
  isAverage,
  levelNameOf,
  lineStatus,
  rollingAverage,
  startIn,
  statusIcon,
  statusWord,
  valueText,
  type Bucket,
  type Change,
  type DayValues,
  type GoalLine,
  type Gran,
  type Shown,
  type Side,
  type Status,
} from '../stats';
import { daysFrom } from '../metrics/calendar';
import type { Day } from '../model/types';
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
  /** How the chart's sentence counts it: met, missed or undecided, or not at all. */
  tally: Tally;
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
  /** The sign that goes with those words, never one without the other. */
  sign: UiIconName | null;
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

/** How "N of M at the goal or better" counts a bucket: a hit, one of the M only, or not at all. */
export type Tally = 'hit' | 'miss' | null;

/** A bucket's goal colour, how the sentence counts it, and its status words in the tooltip. */
interface Mark {
  status: Status;
  tally: Tally;
  statusStr: string;
  /** The sign that goes with those words, never one without the other. */
  sign: UiIconName | null;
}

/**
 * The goal's judged periods that a chart by `gran` draws one bucket for, by their first day: days for a daily goal,
 * weeks or months for one judged by the week or the month. "Every N days" is judged by the time, never a bucket.
 */
function ownPeriods(s: Shown, gran: Gran): Map<Day, Judged> {
  const out = new Map<Day, Judged>();
  if (!s.def.goals.some((g) => g.deleted_at === null)) return out;
  for (const j of judgedOf(s.def).results) {
    if (j.goal.every_days === null && judgedOver(j.goal) === gran) out.set(j.start, j);
  }
  return out;
}

/** How a goal did, as its word and the sign that goes with it. */
const wordAndSign = (status: Status, open = false, side: Side = 'below') => ({
  statusStr: statusWord(status, open, side),
  sign: statusIcon(status, open),
});
const NO_WORD = { statusStr: '', sign: null };

/** The first day of the period a bucket stands for, cut by the range or not. */
const periodStart = (b: Bucket, gran: Gran): Day => (gran === 'month' ? b.key + '-01' : b.key);

/**
 * A bucket that is the goal's own period, finished or not, as the goal judged it, so the chart counts what the card
 * counts: met (with the ideal's star) in its colour, and missed in grey, as the Log says it; undecided, a required day still unanswered, with no
 * colour, one of the M but not a hit; open, or nothing to judge (a first week not met), neither.
 */
function judgedMark(j: Judged, v: number | null): Mark {
  const drawn = (status: Status): Status => (v === null ? 'empty' : status);
  if (j.verdict === 'met') {
    const status = j.ideal ? 'good' : 'ok';
    return { status: drawn(status), tally: 'hit', ...wordAndSign(status) };
  }
  if (j.verdict === 'missed') return { status: drawn('missed'), tally: 'miss', ...wordAndSign('missed') };
  if (j.verdict === 'undecided')
    return { status: drawn('neutral'), tally: 'miss', statusStr: t('series.undecided'), sign: null };
  const open = j.verdict === 'open' && v !== null;
  return { status: drawn('neutral'), tally: null, ...(open ? wordAndSign('neutral', true) : NO_WORD) };
}

/** Which way a bucket falls short of its line. */
const lineSide = (line: GoalLine): Side => (line.high !== null ? 'off' : line.lower ? 'over' : 'below');

/** Any other bucket: against its goal line, only a reference; while it runs, in progress and not counted. */
function lineMark(v: number | null, line: GoalLine | null, running: boolean): Mark {
  if (running && v !== null && line) return { status: 'neutral', tally: null, ...wordAndSign('neutral', true) };
  const status = lineStatus(v, line);
  if (status === 'neutral' || status === 'empty') return { status, tally: null, ...NO_WORD };
  return {
    status,
    tally: status === 'low' ? 'miss' : 'hit',
    ...wordAndSign(status, false, line ? lineSide(line) : 'below'),
  };
}

/** "4 of 5 days at 7.5 h or more": a period of a goal that counts days, as it judged them. */
function daysText(s: Shown, j: Judged): string {
  const now = today();
  const day = j.end < now ? j.end : now;
  const version = versionOn(s.def, day);
  const cond = version ? conditionText(s, j.goal, version, day) : '';
  const done = j.value ?? 0;
  const need = j.goal.days_count ?? 0;
  return j.goal.days_limit === 'at_most'
    ? t('series.daysAtMost', { days: plural(done, 'day'), cond, limit: plural(need, 'day') })
    : t('series.daysAt', { done, days: plural(need, 'day'), cond });
}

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
  const periods = ownPeriods(s, gran);
  const counted = s.version.type === 'number' || s.version.type === 'scale';
  const pts = buckets.map((b, i): SeriesPoint => {
    const r = bucketValue(s, dv, b, gran);
    const line = goalLineOf(s, b, gran);
    const own = periods.get(periodStart(b, gran));
    const running = b.days[0]! <= now && b.days.at(-1)! >= now;
    const mark = own ? judgedMark(own, r.v) : lineMark(r.v, line, running);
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
    if (own && counted && goalKind(own.goal) === 'days') extra.push(daysText(s, own));
    if (gran !== 'day') extra.push(t('series.countedOf', { counted: r.counted, count: r.n }));
    const notes = marked ? events.filter((a) => b.days.includes(a.day)) : [];
    for (const a of notes.slice(0, 3)) extra.push('◆ ' + excerpt(a.title || a.text));
    const reading = gran === 'day' ? dv.readings[daysFrom(dv.from, b.key)] : undefined;
    return {
      v: r.v,
      lo: r.lo,
      hi: r.hi,
      line,
      status: mark.status,
      tally: mark.tally,
      extra,
      full: r.n >= FULL[gran],
      mark: notes.length > 0,
      short: bucketShort(b, gran),
      long: bucketLong(b, gran),
      weekend: gran === 'day' && isWeekend(b.key),
      major: gran === 'day' && b.key.endsWith('-01'),
      valueStr:
        r.v !== null ? valueText(s, r.v, gran) : gran === 'day' ? blankReason(reading) : t('stat.nothingLogged'),
      statusStr: mark.statusStr,
      sign: mark.sign,
    };
  });
  const bucketOf = (day: string) => buckets.findIndex((b) => b.days[0]! <= day && b.days.at(-1)! >= day);
  const changes = changesIn(s, first, last).map((c) => ({ ...c, i: bucketOf(c.day) }));
  return { s, pts, trend, overall, changes, withData: pts.filter((p) => p.v !== null) };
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
  // Every bucket counted against the goal, with a value or not: a week judged missed with nothing logged counts too.
  const judged = series.pts.filter((p) => p.tally !== null);
  if (judged.length) {
    const hits = judged.filter((p) => p.tally === 'hit').length;
    parts.push(t('series.atGoal', { hits, n: plural(judged.length, unitWord) }));
  }
  return parts.join(' · ');
}

/** A legend entry: a swatch (its class, or a background for the trend line) and its words. */
export interface LegendItem {
  sw?: string;
  background?: string;
  /** A goal's sign, before its words. */
  sign?: UiIconName | null;
  text: string;
}

/** What the marks mean: goal colours, the trend line, the spread, weekends, events, changes, how rates count. */
export function legendItems(list: Series[], gran: Gran): LegendItem[] {
  const items: LegendItem[] = [];
  const shown = list.map((x) => x.s);
  const lines = list.flatMap((x) => x.pts.map((p) => p.line)).filter((l) => l !== null);
  const statuses = new Set(list.flatMap((x) => x.pts.map((p) => p.status)));
  // Goal colours come from a goal line, or from the goal's own periods as it judged them (with or without a line).
  if (lines.length || ['ok', 'low', 'missed', 'good'].some((x) => statuses.has(x as Status))) {
    if (lines.some((l) => l.ideal !== null) || statuses.has('good'))
      items.push({ sw: 'f-good', sign: statusIcon('good'), text: statusWord('good') });
    items.push({ sw: 'f-ok', sign: statusIcon('ok'), text: statusWord('ok') });
    if (statuses.has('low')) {
      const side = lines[0] ? lineSide(lines[0]) : 'below';
      items.push({ sw: 'f-low', sign: statusIcon('low'), text: statusWord('low', false, side) });
    }
    if (statuses.has('missed')) items.push({ sw: 'f-missed', sign: statusIcon('missed'), text: statusWord('missed') });
  }
  const trended = list.find((x) => x.trend);
  if (trended)
    items.push({
      sw: 'trend',
      background: isAverage(trended.s) ? trended.s.color : 'var(--text)',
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
