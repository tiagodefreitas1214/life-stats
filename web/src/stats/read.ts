// Reading the main chart, with no DOM: what one day, week or month says when it is pointed at, tapped or walked to, and
// in the table under the chart. The date, the value, how its goal went, each metric when there are two, and what the
// Timeline has for those days. Worked out only for the place that is read, never for the whole chart.
import type { Piece } from '../editor/entries';
import { events, judgedOf, loggedDay, marksEvents, readingOn, today } from '../data';
import { t } from '../i18n';
import { answerWords } from '../log/model';
import { periodOf } from '../metrics/calendar';
import { firstDay, goalOn, versionOn } from '../metrics/defs';
import { goalKind, goalValue, judgedOver, type Judged } from '../metrics/goals';
import type { Reading } from '../metrics/reading';
import { isSlip } from '../metrics/slips';
import type { Day } from '../model/types';
import type { TimelineEvent } from '../repository/types';
import {
  conditionText,
  dayValues,
  askedPer,
  askedWhole,
  boundsPer,
  goalSummary,
  levelNameOf,
  onShown,
  sideOf,
  valueText,
  type GoalLine,
  type Gran,
  type Shown,
  type GoalSummary,
  type Side,
  type Status,
} from '../stats';
import { dayDate, daysInclusive, excerpt, fmt, numText, plural, shortDate } from '../util';
import type { AmountGran, Amounts } from './amounts';
import { askedBy, numBeside, type Asked } from './apart';
import { capsuleValue, lineWords, partsText, placeTitle, soFarAt, weekDates } from './amountWords';
import type { MainSeries, Series } from './series';

/** How a goal did: its colour, its sign and its word come from these together (StatusMark). */
export interface Mark {
  status: Status;
  open: boolean;
  side: Side;
}

interface ReadLine {
  text: string;
  mark?: Mark;
}

export interface MetricRead {
  s: Shown;
  value: Piece;
  mark: Mark | null;
  lines: ReadLine[];
}

/** One place of the chart, in words. */
export interface PlaceRead {
  title: string;
  /** The dates of a week, which its name leaves to be counted: "3 – 9 Aug"; '' for any other place. */
  dates: string;
  /** The day its button opens in the Log; null for a week or a month. */
  day: Day | null;
  metrics: MetricRead[];
  /** What the Timeline has on those days, in the user's own words. */
  events: string[];
}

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

/** A day's value in words, a word the user wrote marked as theirs; an amount told apart from what its goal asked. */
function dayWords(s: Shown, r: Reading, v: number | null, j: Judged | null): Piece {
  if (v === null) return { text: blankReason(r) };
  if (s.summary === 'yes') {
    const words = answerWords(r.version ?? s.version);
    const said = v === 1 ? 'yes' : 'no';
    return words.own[said] ? { text: words[said], user: true } : { text: words[said] };
  }
  if (s.summary === 'level') return { text: levelNameOf(s, v, r.day), user: true };
  return { text: valueText(s, v, 'day', j && askedOf(s, j, v)) };
}

/** A judged day, week, month or year against its goal's own number, by its verdict. */
function askedOf(s: Shown, j: Judged, n: number): Asked | null {
  const now = today();
  const version = versionOn(s.def, j.end < now ? j.end : now);
  const kind = goalKind(j.goal);
  const bounds = version && boundsPer(s, j.goal, version, kind === 'total' || kind === 'days' ? j.goal.period : 'day');
  if (!bounds) return null;
  const judged = j.verdict === 'met' || j.verdict === 'missed' ? j.verdict === 'met' : null;
  return { ...bounds, met: judged ?? askedBy(n, bounds.low, bounds.high).met };
}

/** How a judged day, week or month went; null with nothing to say of it. */
function markOf(j: Judged): Mark | null {
  const side = sideOf(j.goal);
  if (j.verdict === 'met') return { status: j.ideal ? 'good' : 'ok', open: false, side };
  if (j.verdict === 'missed') return { status: 'missed', open: false, side };
  return j.verdict === 'open' ? { status: 'neutral', open: true, side } : null;
}

/** What a week, a month or a year of a goal came to: "4 days", "16 cups", "average 7 h 10 min". */
function periodValue(s: Shown, j: Judged): string {
  if (j.value === null) return t('goal.nothingYet');
  const kind = goalKind(j.goal);
  if (kind === 'days') return plural(j.value, 'day');
  const now = today();
  const version = versionOn(s.def, j.end < now ? j.end : now) ?? s.version;
  const value = onShown(s, version, j.value);
  const v = numBeside(s.version, value, askedOf(s, j, value));
  return kind === 'average' ? t('stat.average', { v }) : v;
}

/** The result of the goal's period `day` is in; results are in order, each period once. */
function periodWith(results: readonly Judged[], day: Day): Judged | undefined {
  let lo = 0;
  let hi = results.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (results[mid]!.end < day) lo = mid + 1;
    else hi = mid;
  }
  const j = results[lo];
  return j && j.start <= day ? j : undefined;
}

const lineOf = (text: string, mark: Mark | null): ReadLine => (mark ? { text, mark } : { text });

/**
 * One day of a metric: its value and how it went. A daily goal judges the day itself; any other is judged over its week,
 * month or year, so that is what is said, never a day judged by a goal that isn't its own.
 */
export function readDay(s: Shown, day: Day, average: number | null = null): MetricRead {
  const r = readingOn(s.def, day);
  const v = goalValue(r, s.version);
  const goal = goalOn(s.def, day);
  const every = goal?.direction === 'none' || goal?.every_days != null;
  const j = goal && !every ? periodWith(judgedOf(s.def).results, day) : undefined;
  const daily = j && judgedOver(j.goal) === 'day' ? j : null;
  const out: MetricRead = { s, value: dayWords(s, r, v, daily), mark: null, lines: [] };
  if (average !== null) {
    const words = s.summary === 'average' ? valueText(s, average, 'day') : valueText(s, average, 'week');
    out.lines.push({ text: t(s.summary === 'average' ? 'series.average7' : 'series.last7', { v: words }) });
  }
  if (goal?.direction === 'none') {
    if (isSlip(s.def, r)) out.lines.push({ text: t('goal.slips', { count: 1 }) });
    return out;
  }
  if (daily) {
    out.mark = markOf(daily);
    if (daily.verdict === 'undecided') out.lines.push({ text: t('series.undecided') });
  } else if (j) {
    const text = t('series.that.' + judgedOver(j.goal), { v: periodValue(s, j) });
    out.lines.push(lineOf(text, markOf(j)));
  } else if (!goal && (s.summary === 'total' || s.summary === 'yes')) {
    out.lines.push({ text: t('series.that.week', { v: weekTotal(s, day) }) });
  }
  return out;
}

/** What the calendar week of a day comes to, without a goal: "4 days", "16 cups". */
function weekTotal(s: Shown, day: Day): string {
  const { start, end } = periodOf(day, 'week');
  const dv = dayValues(s, start, end);
  const list = (s.summary === 'total' ? dv.v : dv.yes).filter((x): x is number => x !== null);
  const sum = list.reduce((a, b) => a + b, 0);
  return s.summary === 'total' ? numText(s.version, sum) : plural(sum, 'day');
}

const SPAN: Record<string, number> = { day: 0, week: 1, month: 2, year: 3 };

type WentWell = Pick<MetricRead, 'mark' | 'lines'> & { how: GoalSummary | null };

/**
 * How the goal went in a week, a month or a year, `first` to `last` its days the metric has: judged by the goal's own
 * days or weeks inside it, or by the whole of it, as the cards and the months say it.
 */
function howWent(s: Shown, gran: AmountGran, first: Day, last: Day): WentWell {
  const out: WentWell = { mark: null, lines: [], how: null };
  const add = (text: string) => out.lines.push({ text });
  const goal = goalOn(s.def, last);
  const own = goal && goal.direction !== 'none' && goal.every_days === null ? judgedOver(goal) : null;
  if (!goal || !(own ? SPAN[own]! <= SPAN[gran]! : SPAN[gran]! >= SPAN.month!)) return out;
  const { start, end } = periodOf(first, gran);
  const how = goalSummary(s, start, end);
  if (!how) return out;
  out.how = how;
  if (how.open || how.status !== 'neutral') out.mark = { status: how.status, open: how.open, side: how.side };
  const undecided = own === gran && periodWith(judgedOf(s.def).results, first)?.verdict === 'undecided';
  if (undecided) add(t('series.undecided'));
  else if (own !== gran || how.open) add(how.text);
  else if (goalKind(goal) === 'days' && s.summary !== 'yes') add(daysWords(s, start, first));
  return out;
}

/** A week, a month or a year of what adds up: what it comes to, how its goal did in it, and what it is made of. */
function readCapsule(s: Shown, amounts: Amounts, i: number): MetricRead {
  const c = amounts.capsules[i]!;
  const [now, began] = [today(), firstDay(s.def) ?? c.first];
  const first = c.first < began ? began : c.first;
  const last = c.last < now ? c.last : now;
  const { mark, lines } = howWent(s, amounts.gran, first, last);
  const out: MetricRead = { s, value: { text: capsuleValue(s, amounts, i) }, mark, lines };
  // "None at all" says its slips as its value.
  if (goalOn(s.def, last)?.direction === 'none') out.lines = [];
  const add = (text: string) => out.lines.push({ text });
  const soFar = amounts.soFar ? soFarAt(s, amounts.soFar, c.last) : '';
  if (soFar) out.lines.unshift({ text: soFar });
  const made = partsText(amounts, i);
  if (made) add(made);
  if (c.line) add(lineWords(s, c.line));
  const count = daysInclusive(first, last);
  if (c.counted < count) add(t('series.countedOf', { counted: c.counted, count }));
  return out;
}

/** One week or month of a metric: its value, how its goal did in it, and what it is made of. */
function readBucket(x: Series, i: number): MetricRead {
  const { s, gran } = x;
  const b = x.buckets[i]!;
  const r = x.values[i]!;
  const first = b.days[0]!;
  const last = b.days.at(-1)!;
  const { end } = periodOf(first, gran);
  const running = end >= today();
  const { mark, lines, how } = howWent(s, gran, first, last);
  const out: MetricRead = { s, value: { text: t('stat.nothingLogged') }, mark, lines };
  if (r.v !== null) out.value = { text: bucketWords(s, r.v, gran, r.counted, b.days.length, running, how) };
  const add = (text: string) => out.lines.push({ text });
  if (r.v !== null && r.hi !== null && r.lo !== null) add(t('series.lowHigh', { lo: fmt(r.lo), hi: fmt(r.hi) }));
  if (r.v !== null && s.summary === 'level') add(levelCounts(s, first, last));
  const line = x.goals[i];
  if (line) add(goalLineWords(s, line, gran));
  if (!x.whole[i] && !running) add(t('series.notWhole'));
  if (r.counted < b.days.length) add(t('series.countedOf', { counted: r.counted, count: b.days.length }));
  return out;
}

/**
 * A bucket's value: an average as it is; a whole week's total or days as they add up, and a week still running so far;
 * anything else, a month above all, as what it comes to in a week.
 */
function bucketWords(
  s: Shown,
  v: number,
  gran: Gran,
  counted: number,
  days: number,
  running: boolean,
  how: GoalSummary | null,
): string {
  if (s.summary === 'average') return valueText(s, v, gran, askedPer(s, how, 'day', v));
  if (gran !== 'week' || (counted < days && !running)) return valueText(s, v, gran, askedPer(s, how, 'week', v));
  const sum = (v * counted) / 7;
  return s.summary === 'total' ? numBeside(s.version, sum, askedWhole(s, how, sum)) : plural(Math.round(sum), 'day');
}

/** "4 of 5 days at 7.5 h or more": a period of a goal that counts days, as it judged them. */
function daysWords(s: Shown, start: Day, day: Day): string {
  const j = periodWith(judgedOf(s.def).results, day);
  if (!j || j.start !== start) return '';
  const now = today();
  const at = j.end < now ? j.end : now;
  const version = versionOn(s.def, at);
  const cond = version ? conditionText(s, j.goal, version, at) : '';
  const done = j.value ?? 0;
  const need = j.goal.days_count ?? 0;
  return j.goal.days_limit === 'at_most'
    ? t('series.daysAtMost', { days: plural(done, 'day'), cond, limit: plural(need, 'day') })
    : t('series.daysAt', { done, days: plural(need, 'day'), cond });
}

/** How many days of a bucket had each level above the lowest: "1 low · 2 moderate · 0 high". */
function levelCounts(s: Shown, first: Day, last: Day): string {
  const slice = dayValues(s, first, last).v;
  const scores = [...new Set(s.def.levels.filter((l) => l.deleted_at === null).map((l) => l.score))].sort(
    (a, z) => a - z,
  );
  return scores
    .slice(1)
    .map((score) => slice.filter((y) => y === score).length + ' ' + levelNameOf(s, score).toLowerCase())
    .join(' · ');
}

/** A goal line's number in words, as the chart counts: "2.5 L", "3 days / week". */
function lineText(s: Shown, v: number, gran: Gran): string {
  if (s.summary === 'average') return s.version.unit ? numText(s.version, v) : fmt(v);
  return valueText(s, v, gran);
}

/** "goal 2.5 L or more · ideal 3 L": a bucket's lines in the chart's units. */
function goalLineWords(s: Shown, line: GoalLine, gran: Gran): string {
  const v = (n: number) => lineText(s, n, gran);
  const goal =
    line.high !== null
      ? t('series.goalBetween', { low: v(line.goal), high: v(line.high) })
      : t(line.lower ? 'series.goalAtMost' : 'series.goalAtLeast', { v: v(line.goal) });
  return goal + (line.ideal !== null ? ' · ' + t('series.ideal', { v: v(line.ideal) }) : '');
}

/** The Timeline's events from one day to another, on a chart that shows them (its categories are the user's choice). */
export const eventsOn = (shown: readonly Shown[], from: Day, to: Day): TimelineEvent[] =>
  shown.some((s) => marksEvents(s.def)) ? events.filter((e) => e.day >= from && e.day <= to) : [];

const eventWords = (e: TimelineEvent): string => excerpt(e.title || e.text);

/** A day, with the 7-day average of each metric that has one. */
export function dayPlace(shown: readonly Shown[], day: Day, averages: readonly (number | null)[] = []): PlaceRead {
  return {
    title: dayDate(day, today()),
    dates: '',
    day: day <= today() ? day : null,
    metrics: shown.map((s, k) => readDay(s, day, averages[k] ?? null)),
    events: eventsOn(shown, day, day).map(eventWords),
  };
}

/** A capsule: a day as anywhere else, with the total up to it, or a week, a month or a year. */
function capsuleRead(s: Shown, amounts: Amounts, i: number): PlaceRead {
  const { gran, soFar } = amounts;
  const { first, last } = amounts.capsules[i]!;
  if (gran === 'day') {
    const place = dayPlace([s], first);
    const total = soFar ? soFarAt(s, soFar, last) : '';
    if (total) place.metrics[0]!.lines.unshift({ text: total });
    return place;
  }
  return {
    title: placeTitle(gran, first),
    dates: gran === 'week' ? weekDates(first) : '',
    day: null,
    metrics: [readCapsule(s, amounts, i)],
    events: eventsOn([s], first, last).map(eventWords),
  };
}

/** The place `i` of a chart: a day, a week or a month of its line or lines, or a capsule. */
export function placeRead(main: MainSeries, i: number): PlaceRead {
  if (main.kind === 'amounts') return capsuleRead(main.shown[0]!, main.amounts!, i);
  const { list } = main;
  const x = list[0]!;
  const b = x.buckets[i]!;
  const shown = list.map((y) => y.s);
  if (x.gran === 'day') {
    return dayPlace(
      shown,
      b.key,
      list.map((y) => (y.average ? y.average[i]! : y.s.summary === 'average' ? null : y.line[i]!)),
    );
  }
  return {
    title: placeTitle(x.gran, b.days[0]!),
    dates: x.gran === 'week' ? weekDates(b.days[0]!) : '',
    day: null,
    metrics: list.map((y) => readBucket(y, i)),
    events: eventsOn(shown, b.days[0]!, b.days.at(-1)!).map(eventWords),
  };
}

/** Everything a place says, in one line for a screen reader. */
export function spoken(p: PlaceRead, word: (m: Mark) => string): string {
  const metric = (m: MetricRead) =>
    [
      (p.metrics.length > 1 ? m.s.name + ': ' : '') + m.value.text + (m.mark ? ', ' + word(m.mark) : ''),
      ...m.lines.map((l) => l.text + (l.mark ? ', ' + word(l.mark) : '')),
    ].join('. ');
  return [p.title, p.dates, ...p.metrics.map(metric), ...p.events].filter(Boolean).join('. ');
}
