// What the label of a card says when the mouse is on its drawing, with no DOM (docs/specs/design.md, "Reading a chart
// with the mouse"): which day, week or month it is, its value, its dates, and how the goal went. Worked out only for
// the place that is pointed at.
import type { Piece } from '../editor/entries';
import { today } from '../data';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import type { Day } from '../model/types';
import { goalSummary, valueText, type Shown } from '../stats';
import { addDays, capital, dateSpan, fmt, fmtDate, isHM, monthName, monthOf, numText, weekStartOf } from '../util';
import type { AmountGran, Amounts, SoFar } from './amounts';
import type { PlacedDot } from './dots';
import { goalSaid, type GoalSaid } from './headline';
import { readDay } from './read';

export interface CardWords {
  title: string;
  value: Piece;
  /** Its dates, or the total up to it: each in a line of its own. */
  lines: string[];
  goal: GoalSaid | null;
}

/** With its year only where it isn't this one. */
const withYear = (day: Day) => (day.slice(0, 4) === today().slice(0, 4) ? {} : ({ year: 'numeric' } as const));

/** "Fri 18 December", "1st week of August", "August 2026", "2026": a week belongs to the month of its Thursday. */
export function placeTitle(gran: AmountGran, first: Day): string {
  if (gran === 'year') return first.slice(0, 4);
  if (gran === 'month') return capital(monthName(monthOf(first)));
  if (gran === 'day')
    return capital(fmtDate(first, { weekday: 'short', day: 'numeric', month: 'long', ...withYear(first) }));
  const thursday = addDays(weekStartOf(first), 3);
  const month = fmtDate(thursday, { month: 'long', ...withYear(thursday) });
  return t('amounts.week.' + Math.ceil(Number(thursday.slice(8)) / 7), { month });
}

/** The dates a week goes from and to: "3 – 9 Aug". */
export const weekDates = (first: Day): string =>
  dateSpan(weekStartOf(first), addDays(weekStartOf(first), 6), { day: 'numeric', month: 'short', ...withYear(first) });

/** How the goal went in a week, a month or a year: in its own numbers, or the word alone where it is the goal's own. */
function goalOver(s: Shown, gran: AmountGran, first: Day, last: Day): GoalSaid | null {
  const goal = goalOn(s.def, last < today() ? last : today());
  const how = goal && goal.direction !== 'none' && goalSummary(s, first, last);
  if (!how) return null;
  const own = goal.every_days === null && judgedOver(goal) === gran;
  const said = goalSaid(s, { ...how, text: how.brief }, last);
  return own && !how.open ? (said.mark ? { ...said, how: '', said: false } : null) : said;
}

/** A week, a month or a year, with what it comes to in words. */
export function spanLabel(s: Shown, gran: AmountGran, first: Day, last: Day, value: string): CardWords {
  return {
    title: placeTitle(gran, first),
    value: { text: value },
    lines: gran === 'week' ? [weekDates(first)] : [],
    goal: goalOver(s, gran, first, last),
  };
}

/** One day: its value and how it went. With "So far" on the card, the total up to it in place of its week's. */
export function dayLabel(s: Shown, day: Day, soFar = ''): CardWords {
  const read = readDay(s, day);
  const words: CardWords = { title: placeTitle('day', day), value: read.value, lines: [], goal: null };
  const said = (how: string, mark: GoalSaid['mark']): GoalSaid => ({ text: '', how, said: false, mark });
  if (soFar) words.lines.push(soFar);
  if (read.mark) words.goal = said('', read.mark);
  if (soFar) return words;
  for (const line of read.lines) {
    if (line.mark && !words.goal) words.goal = said(line.text, line.mark);
    else words.lines.push(line.text);
  }
  return words;
}

/** The total up to a place of "So far", of what is asked: "20.5 of 20 h so far". */
function soFarText(s: Shown, { points, line }: SoFar, last: Day): string {
  const point = points.filter((p) => p.last <= last && p.total !== null).at(-1);
  if (!point) return '';
  if (!line) return t('amounts.soFarAt', { v: numText(s.version, point.total!) });
  const v = isHM(s.version) ? s.version : { ...s.version, unit: null };
  return t('amounts.soFarOf', { v: numText(v, point.total!), of: numText(s.version, line.goal) });
}

/** An amount with its unit, or "62 times" for one that has none, as a day says it. */
const amountText = (s: Shown, v: number): string =>
  isHM(s.version) || s.version.unit ? numText(s.version, v) : t('value.amount', { v: fmt(v), unit: t('axis.times') });

/** A capsule, with what the total had come to by then. */
export function capsuleLabel(s: Shown, { capsules, gran, each, soFar }: Amounts, i: number): CardWords {
  const { first, last, value } = capsules[i]!;
  const total = soFar ? soFarText(s, soFar, last) : '';
  if (gran === 'day') return dayLabel(s, first, total);
  const v = value === null ? t('stat.nothingLogged') : amountText(s, Math.round(value * 100) / 100);
  const words = spanLabel(s, gran, first, last, value !== null && each === 'average' ? t('amounts.aDay', { v }) : v);
  if (total) words.lines.push(total);
  return words;
}

/** A dot: a day, or the days done of a week or a month. */
export function dotLabel(s: Shown, d: PlacedDot, gran: AmountGran): CardWords {
  if (d.tone === null) return dayLabel(s, d.from);
  if (goalOn(s.def, d.to)?.direction !== 'none')
    return spanLabel(s, gran, d.from, d.to, t('stat.ofDays', { done: d.done, count: d.counted }));
  // "None at all" is about its slips.
  const slips = d.counted - d.done;
  return spanLabel(s, gran, d.from, d.to, slips ? t('goal.slips', { count: slips }) : t('goal.noSlips'));
}

/** A dot of the Logging card: a day fully logged or not, or how many of a week or a month. */
export function loggingLabel(d: PlacedDot, gran: AmountGran): CardWords {
  const title = placeTitle(gran, d.from);
  if (d.tone === null) {
    const text = t(d.dot === 'full' ? 'amounts.logged' : 'amounts.notLogged');
    return { title, value: { text }, lines: [], goal: null };
  }
  const text = t('stat.ofDays', { done: d.done, count: d.counted });
  const lines = [...(gran === 'week' ? [weekDates(d.from)] : []), t('records.fullyLogged')];
  return { title, value: { text }, lines, goal: null };
}

/** A place of a line: a day, or the average of a week or a month. */
export function averageLabel(s: Shown, gran: AmountGran, first: Day, last: Day, value: number): CardWords {
  if (gran === 'day') return dayLabel(s, first);
  const words = spanLabel(s, gran, first, last, valueText(s, value, 'day'));
  return { ...words, value: { text: t('stat.average', { v: words.value.text }) } };
}
