// From what a metric's days say (series.ts) to what the main chart draws (charts/linePlan.ts, charts/amountPlan.ts), with
// no DOM: its numbers, how they are written on the axis and at the end of its lines, and what each mark of the picture
// means.
import type { AmountInput } from '../charts/amountPlan';
import type { LineInput } from '../charts/linePlan';
import { t } from '../i18n';
import { answerWords } from '../log/model';
import { goalOn, levelsOn } from '../metrics/defs';
import { levelFill } from '../metrics/levels';
import type { Day } from '../model/types';
import { isAverage, levelNameOf, yLabelFor, type Shown } from '../stats';
import { fmt, fmt1, fmtClock, isHM } from '../util';
import type { Amounts } from './amounts';
import { capsuleLineWords, idealWords, soFarLineWords, valuesOver, wordsUnder } from './amountWords';
import { totalsUnder, type Calendar, type DotKind } from './calendar';
import type { AmountSeries, LineSeries, Series } from './series';
import { TONE } from './tones';

/** A metric's numbers on the chart, short: "7:30", "2.5"; a level on single days is its name, cut to fit the axis. */
function numberOf(s: Shown): (v: number) => string {
  return isHM(s.version) ? fmtClock : isAverage(s) ? (v) => fmt(v) : fmt1;
}

/** What the curve of one metric goes through, and everything drawn around it. */
export function lineInput(x: Series, alone: boolean): LineInput {
  const { s, gran } = x;
  const { version } = s;
  const f = numberOf(s);
  const average = isAverage(s);
  const last = [...x.goals].reverse().find((g) => g !== null) ?? null;
  return {
    line: x.line,
    days: x.average ? x.values.map((v) => v.v) : null,
    spread:
      average && gran !== 'day'
        ? x.values.map(({ v, lo, hi }) => (v === null ? null : { lo: lo ?? v, hi: hi ?? v }))
        : null,
    // A value that stays until the next one is measured is one line; anywhere else, days without one show.
    joined: version.when_blank === 'last',
    goals: x.goals,
    zoned: alone && x.zoned,
    kept: x.kept,
    zero: !average,
    // Without a lower limit the app takes nothing below 0 (metrics/control.ts); a week has 7 days.
    min: average ? (version.min ?? 0) : 0,
    max: average ? version.max : s.summary === 'total' ? null : 7,
    tick: f,
    labels: {
      goal: last ? t(last.high === null ? 'series.goalLine' : 'series.goalFrom', { v: f(last.goal) }) : '',
      high: last && last.high !== null ? t('series.goalUpTo', { v: f(last.high) }) : '',
      ideal: last && last.ideal !== null ? t('series.ideal', { v: f(last.ideal) }) : '',
    },
  };
}

/** What adds up, as its capsules and "So far" are drawn: its numbers, its lines' words and its weeks' totals. */
export function amountInput(
  { shown, gran, range }: AmountSeries,
  amounts: Amounts,
): Omit<AmountInput, 'width' | 'text'> {
  const s = shown[0]!;
  const { soFar, capsules, parts } = amounts;
  const drawn = capsules.filter((c) => c.line && c.first <= range.to).at(-1)?.line ?? null;
  return {
    capsules,
    soFar,
    parts,
    tick: isHM(s.version) ? fmtClock : fmt1,
    // Cups and days have no halves on their axis.
    whole: s.summary !== 'total' || (!isHM(s.version) && capsules.every((c) => Number.isInteger(c.value ?? 0))),
    most: gran === 'week' && s.summary !== 'total' ? 7 : null,
    words: {
      goal: capsuleLineWords(s, amounts, range.to),
      ideal: idealWords(s, drawn),
      soFar: soFar ? soFarLineWords(s, soFar) : '',
      soFarIdeal: soFar ? idealWords(s, soFar.line) : '',
    },
    // Where the first level is something that happened, a column has every day there is: its number would say nothing.
    over: (room) =>
      capsules.length <= MANY && (!parts || parts.nothing !== null) ? valuesOver(s, capsules, room) : null,
    under: (room) => wordsUnder(amounts, room),
    totals: totalsUnder(s, amounts),
  };
}

/** More capsules than these, as many as the weeks of three months, don't say their number over them. */
const MANY = 14;

/** The width of a letter on the axis, near enough to know what fits. */
const LETTER = 6.7;

/** What the capsules are measured in: "hours", "cups", "days done", "slips". */
export function amountUnit(s: Shown, day: Day): string {
  if (s.summary === 'total') return s.version.unit === 'h' ? t('axis.hours') : s.version.unit || t('axis.times');
  if (goalOn(s.def, day)?.direction === 'none') return t('axis.slips');
  return t(s.summary === 'yes' && s.def.metric.better !== 'lower' ? 'axis.daysDone' : 'axis.days');
}

/**
 * What the axis measures, in two or three words; beside a second metric, with the metric's name, cut to the half of the
 * chart's `width` that each has.
 */
export function axisWords(x: Series, alone: boolean, width: number, text = 1): string {
  const words = yLabelFor(x.s, alone || isAverage(x.s) ? x.gran : 'week');
  if (alone) return words;
  const room = Math.floor((width / 2 - 8) / (LETTER * text)) - words.length - 2;
  const { name } = x.s;
  return name.length <= room
    ? name + ', ' + words
    : room < 6
      ? words
      : name.slice(0, room - 1).trimEnd() + '…, ' + words;
}

/** What a piece of the legend looks like: a stretch of the curve, or a mark. */
export type Swatch =
  | { kind: 'line'; tone: 'main' | 'low' | 'ideal' | 'compared' }
  | { kind: 'shape' | 'spread' | 'kept' | 'month' | 'event' | 'change' | 'zero' | 'band' }
  /** The palest capsule of a side of the goal, and the strongest. */
  | { kind: 'tones'; tones: [number, number] }
  /** A part of a column of levels. */
  | { kind: 'level'; tone: number | null; slips: boolean }
  | { kind: 'dot'; dot: DotKind; size: number };

export interface LegendItem {
  text: string;
  /** A name the user wrote: a level's, an answer's, a metric's. */
  user?: boolean;
  /** What the line of an average is and what is behind it: first in the legend, and larger. */
  lead?: boolean;
  swatch: Swatch;
}

/** The two sides of a goal, in its own words: what the pale part of the line means, and the full one. */
const SIDES = {
  atLeast: ['legend.atLeast.no', 'legend.atLeast.yes'],
  atMost: ['legend.atMost.no', 'legend.atMost.yes'],
  between: ['legend.between.no', 'legend.between.yes'],
} as const;

/** What the thick line of an average is: each day, or an average of more of them. */
const lineWords = ({ gran, average }: Series): string =>
  t(
    average
      ? 'legend.sevenDays'
      : gran === 'day'
        ? 'legend.eachDay'
        : gran === 'week'
          ? 'legend.eachWeek'
          : 'legend.eachMonth',
  );

/** What the marks of a line mean, only those that are on it: the line itself first. */
export function lineLegend(main: LineSeries, events: boolean): LegendItem[] {
  const out: LegendItem[] = [];
  const [x, other] = main.list;
  if (!x) return out;
  if (other) {
    out.push({ text: x.s.name, user: true, swatch: { kind: 'line', tone: 'main' } });
    out.push({ text: other.s.name, user: true, swatch: { kind: 'line', tone: 'compared' } });
  } else {
    out.push({ text: lineWords(x), lead: true, swatch: { kind: 'line', tone: 'main' } });
    if (x.average) out.push({ text: t('legend.eachDay'), lead: true, swatch: { kind: 'shape' } });
    if (x.gran !== 'day') out.push({ text: t('legend.spread'), lead: true, swatch: { kind: 'spread' } });
    const goal = [...x.goals].reverse().find((g) => g !== null);
    const way = goal && (goal.high !== null ? 'between' : goal.lower ? 'atMost' : 'atLeast');
    if (way && x.zoned) {
      out.push({ text: t(SIDES[way][0]), swatch: { kind: 'line', tone: 'low' } });
      out.push({ text: t(SIDES[way][1]), swatch: { kind: 'line', tone: 'main' } });
      if (goal.ideal !== null) out.push({ text: t('status.good'), swatch: { kind: 'line', tone: 'ideal' } });
    }
    if (x.kept) out.push({ text: t('legend.kept'), swatch: { kind: 'kept' } });
    if (x.months.length) out.push({ text: t('legend.monthAverage'), swatch: { kind: 'month' } });
  }
  if (events) out.push({ text: t('legend.event'), swatch: { kind: 'event' } });
  if (main.list.some((y) => y.changes.length)) out.push({ text: t('legend.change'), swatch: { kind: 'change' } });
  return out;
}

/** What the capsules mean, only what is on them: each side of the goal, a 0, the band, the ideal's line; the levels. */
export function amountLegend(amounts: Amounts, marks: { events: boolean; changes: boolean }): LegendItem[] {
  const { capsules, soFar, parts } = amounts;
  const out: LegendItem[] = [];
  if (parts) {
    // A dot is a week or a month at the first level alone.
    if (parts.nothing && capsules.some((c) => c.value === 0))
      out.push({ text: parts.nothing, user: true, swatch: { kind: 'zero' } });
    for (const { name, tone } of parts.levels)
      out.push({ text: name, user: true, swatch: { kind: 'level', tone, slips: parts.slips } });
  }
  const lines = [...capsules.map((c) => c.line), soFar?.line].filter((l) => l !== null && l !== undefined);
  // What the strong and the pale mean, on the capsules themselves: a total growing past its line says it by its line.
  const line = capsules.flatMap((c) => (c.line ? [c.line] : [])).at(-1);
  if (line?.high !== undefined && line.high !== null) out.push({ text: t('legend.band'), swatch: { kind: 'band' } });
  else if (line) {
    // Over a limit is the strong part, as at a goal: more is stronger.
    const [no, yes] = SIDES[line.lower ? 'atMost' : 'atLeast'];
    out.push({ text: t(line.lower ? yes : no), swatch: { kind: 'tones', tones: [0, TONE.pale] } });
    out.push({ text: t(line.lower ? no : yes), swatch: { kind: 'tones', tones: [TONE.strong, 1] } });
  }
  if (lines.some((l) => l.ideal !== null))
    out.push({ text: t('status.good'), swatch: { kind: 'line', tone: 'ideal' } });
  if (!parts && capsules.some((c) => c.value === 0)) out.push({ text: t('legend.zero'), swatch: { kind: 'zero' } });
  if (marks.events) out.push({ text: t('legend.event'), swatch: { kind: 'event' } });
  if (marks.changes) out.push({ text: t('legend.change'), swatch: { kind: 'change' } });
  return out;
}

/** What the dots of a calendar mean, only those that are on it: in the answers' and the levels' own words. */
export function dotLegend(s: Shown, c: Calendar, day: Day): LegendItem[] {
  const out: LegendItem[] = [];
  const has = (k: DotKind) => c.kinds.has(k);
  const dot = (kind: DotKind, size: number, text: string, user = false) =>
    out.push({ text, user, swatch: { kind: 'dot', dot: kind, size } });
  const words = answerWords(s.version);
  if (has('clean')) dot('clean', 0, t('legend.without'));
  if (has('full')) dot('full', 1, words.yes, words.own.yes);
  if (has('tiny')) dot('tiny', 0, words.no, words.own.no);
  const levels = has('level') || s.summary === 'level';
  if (levels && (has('level') || has('slip'))) {
    // Every level a circle can say, from the first; under "none at all" that one is the day without, said above.
    const scores = [...new Set(levelsOn(s.def, day).map((l) => l.score))].sort((a, b) => a - b);
    const kind = has('level') ? 'level' : 'slip';
    for (const score of kind === 'slip' ? scores.slice(1) : scores)
      dot(kind, levelFill(s.def, day, score), levelNameOf(s, score, day), true);
  }
  // One colour more where the goal began or ended on the way.
  if (has('slip') && (!levels || has('level'))) dot('slip', 1, t('goal.slips', { count: 1 }));
  if (has('paused')) dot('paused', 0, t('series.paused'));
  if (has('skipped')) dot('skipped', 0, t('legend.skipped'));
  if (has('notAsked')) dot('notAsked', 0, t('legend.notAsked'));
  if (c.events) out.push({ text: t('legend.event'), swatch: { kind: 'event' } });
  return out;
}
