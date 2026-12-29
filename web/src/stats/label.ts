// What the label of a card says when the mouse is on its drawing, with no DOM (docs/specs/design/charts.md, "Reading a
// chart with the mouse"): which day, week or month it is, its value, its dates, and how the goal went. Worked out only
// for the place that is pointed at.
import type { Piece } from '../editor/entries';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import type { Day } from '../model/types';
import { askedPer, goalSummary, valueText, type GoalSummary, type Shown } from '../stats';
import type { AmountGran, Amounts } from './amounts';
import { capsuleValue, partsText, placeTitle, soFarAt, weekDates } from './amountWords';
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

/** What the goal of a week, a month or a year has of it; null without one, and for "none at all", which has its slips. */
function summaryOver(s: Shown, first: Day, last: Day): GoalSummary | null {
  const how = goalSummary(s, first, last);
  return how?.goal.direction === 'none' ? null : how;
}

/** How it went: in its own numbers, or the word alone where it is the goal's own week, month or year. */
function goalOver(s: Shown, gran: AmountGran, how: GoalSummary | null, last: Day): GoalSaid | null {
  if (!how) return null;
  const own = how.goal.every_days === null && judgedOver(how.goal) === gran;
  const said = goalSaid(s, { ...how, text: how.brief }, last);
  return own && !how.open ? (said.mark ? { ...said, how: '', said: false } : null) : said;
}

/** A week, a month or a year, with what it comes to in words. */
export function spanLabel(
  s: Shown,
  gran: AmountGran,
  first: Day,
  last: Day,
  value: string | ((how: GoalSummary | null) => string),
): CardWords {
  const how = summaryOver(s, first, last);
  return {
    title: placeTitle(gran, first),
    value: { text: typeof value === 'string' ? value : value(how) },
    lines: gran === 'week' ? [weekDates(first)] : [],
    goal: goalOver(s, gran, how, last),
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

/** A capsule, with what the total had come to by then. */
export function capsuleLabel(s: Shown, amounts: Amounts, i: number): CardWords {
  const { gran, soFar } = amounts;
  const { first, last } = amounts.capsules[i]!;
  const total = soFar ? soFarAt(s, soFar, last) : '';
  if (gran === 'day') return dayLabel(s, first, total);
  const words = spanLabel(s, gran, first, last, capsuleValue(s, amounts, i));
  const made = partsText(amounts, i);
  if (made) words.lines.push(made);
  if (total) words.lines.push(total);
  return words;
}

/** A dot: a day, or the days done of a month. */
export function dotLabel(s: Shown, d: PlacedDot, gran: AmountGran): CardWords {
  if (d.tone === null) return dayLabel(s, d.from);
  if (d.dot === 'blank')
    return { title: placeTitle(gran, d.from), value: { text: t('stat.nothingLogged') }, lines: [], goal: null };
  if (goalOn(s.def, d.to)?.direction !== 'none')
    return spanLabel(s, gran, d.from, d.to, t('stat.ofDays', { done: d.done, count: d.counted }));
  // "None at all" is about its slips.
  const slips = d.counted - d.done;
  return spanLabel(s, gran, d.from, d.to, slips ? t('goal.slips', { count: slips }) : t('goal.noSlips'));
}

/** A dot of the Logging card: a day fully logged or not, or how many of a month. */
export function loggingLabel(d: PlacedDot, gran: AmountGran): CardWords {
  const title = placeTitle(gran, d.from);
  if (d.tone === null) {
    const text = t(d.dot === 'full' ? 'amounts.logged' : 'amounts.notLogged');
    return { title, value: { text }, lines: [], goal: null };
  }
  const text = t('stat.ofDays', { done: d.done, count: d.counted });
  return { title, value: { text }, lines: [t('records.fullyLogged')], goal: null };
}

/** A place of a line: a day, or the average of a week or a month. */
export function averageLabel(s: Shown, gran: AmountGran, first: Day, last: Day, value: number): CardWords {
  if (gran === 'day') return dayLabel(s, first);
  const said = (how: GoalSummary | null) =>
    t('stat.average', { v: valueText(s, value, 'day', askedPer(s, how, 'day', value)) });
  return spanLabel(s, gran, first, last, said);
}
