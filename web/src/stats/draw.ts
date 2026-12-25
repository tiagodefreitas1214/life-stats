// From what a metric's days say (series.ts) to what the main chart's line draws (charts/linePlan.ts), with no DOM: its
// numbers, how they are written on the axis and at the end of its lines, and what each mark of the picture means.
import type { LineInput } from '../charts/linePlan';
import { t } from '../i18n';
import { answerWords } from '../log/model';
import { goalOn, levelsOn } from '../metrics/defs';
import { goalKind } from '../metrics/goals';
import type { Day } from '../model/types';
import { isAverage, levelNameOf, yLabelFor, type Shown } from '../stats';
import { fmt, fmt1, fmtClock, isHM } from '../util';
import type { Calendar, DotKind } from './calendar';
import type { MainSeries, Series } from './series';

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
    spread: average && gran !== 'day' ? x.values.map((v) => ({ lo: v.lo ?? v.v ?? 0, hi: v.hi ?? v.v ?? 0 })) : null,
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

/** The width of a letter on the axis, near enough to know what fits. */
const LETTER = 6.7;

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
  | { kind: 'line'; tone: 'main' | 'ideal' | 'compared'; pale?: boolean }
  | { kind: 'shape' | 'spread' | 'kept' | 'month' | 'event' | 'change' | 'amounts' }
  | { kind: 'dot'; dot: DotKind; size: number };

export interface LegendItem {
  text: string;
  /** A name the user wrote: a level's, an answer's, a metric's. */
  user?: boolean;
  swatch: Swatch;
}

/** The two sides of a goal, in its own words: what the pale part of the line means, and the full one. */
const SIDES = {
  atLeast: ['legend.atLeast.no', 'legend.atLeast.yes'],
  atMost: ['legend.atMost.no', 'legend.atMost.yes'],
  between: ['legend.between.no', 'legend.between.yes'],
} as const;

/** What the marks of a line mean, only those that are on it. */
export function lineLegend(main: MainSeries, events: boolean): LegendItem[] {
  const out: LegendItem[] = [];
  const [x, other] = main.list;
  if (!x) return out;
  if (other) {
    out.push({ text: x.s.name, user: true, swatch: { kind: 'line', tone: 'main' } });
    out.push({ text: other.s.name, user: true, swatch: { kind: 'line', tone: 'compared' } });
  } else {
    const goal = [...x.goals].reverse().find((g) => g !== null);
    const way = goal && (goal.high !== null ? 'between' : goal.lower ? 'atMost' : 'atLeast');
    if (way && x.zoned) {
      out.push({ text: t(SIDES[way][0]), swatch: { kind: 'line', tone: 'main', pale: true } });
      out.push({ text: t(SIDES[way][1]), swatch: { kind: 'line', tone: 'main' } });
      if (goal.ideal !== null) out.push({ text: t('status.good'), swatch: { kind: 'line', tone: 'ideal' } });
    }
    if (x.average) out.push({ text: t('legend.eachDay'), swatch: { kind: 'shape' } });
    if (x.gran !== 'day' && isAverage(x.s)) out.push({ text: t('legend.spread'), swatch: { kind: 'spread' } });
    if (x.kept) out.push({ text: t('legend.kept'), swatch: { kind: 'kept' } });
    if (x.months.length) out.push({ text: t(monthWord(x)), swatch: { kind: 'month' } });
  }
  if (events) out.push({ text: t('legend.event'), swatch: { kind: 'event' } });
  if (main.list.some((y) => y.changes.length)) out.push({ text: t('legend.change'), swatch: { kind: 'change' } });
  return out;
}

const monthWord = (x: Series): string => (isAverage(x.s) ? 'legend.monthAverage' : 'legend.month');

/** What the dots of a calendar mean, only those that are on it: in the answers' and the levels' own words. */
export function dotLegend(s: Shown, c: Calendar, day: Day): LegendItem[] {
  const out: LegendItem[] = [];
  const has = (k: DotKind) => c.kinds.has(k);
  const dot = (kind: DotKind, size: number, text: string, user = false) =>
    out.push({ text, user, swatch: { kind: 'dot', dot: kind, size } });
  const words = answerWords(s.version);
  const goal = goalOn(s.def, day);
  const without = goal !== null && goalKind(goal) === 'none';
  if (has('full') && without) dot('full', 1, t('legend.without'));
  else if (has('full')) dot('full', 1, words.yes, words.own.yes);
  if (has('tiny')) {
    if (s.summary === 'yes') dot('tiny', 0, words.no, words.own.no);
    else dot('tiny', 0, t('legend.none'));
  }
  if (has('amount')) out.push({ text: t('legend.amount'), swatch: { kind: 'amounts' } });
  if (has('level') || (has('slip') && s.summary === 'level')) {
    // Every level that a ring can say, from the lowest; one that has a dot of its own above isn't said twice.
    const scores = [...new Set(levelsOn(s.def, day).map((l) => l.score))].sort((a, b) => a - b);
    const shown = has('tiny') || without ? scores.slice(1) : scores;
    for (const score of shown) {
      const size = (scores.indexOf(score) + 1) / scores.length;
      dot(without ? 'slip' : 'level', size, levelNameOf(s, score, day), true);
    }
  } else if (has('slip')) dot('slip', 1, t('goal.slips', { count: 1 }));
  if (has('paused')) dot('paused', 0, t('series.paused'));
  if (has('skipped')) dot('skipped', 0, t('legend.skipped'));
  if (has('notAsked')) dot('notAsked', 0, t('legend.notAsked'));
  if (c.events) out.push({ text: t('legend.event'), swatch: { kind: 'event' } });
  return out;
}
