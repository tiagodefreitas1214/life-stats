// A month in numbers, with no DOM: its days and the ones they are compared with, and the metrics in view before all of
// them are opened. The days, the figures and the change are Stats' own (range.ts, stats.ts, cards.ts), so a month says
// the same in both places; a month still running is compared with the same days of the month before.
import { groupedDefs, isArchived, loggedDay, metricLog } from '../data';
import { isImportant, type MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { shownOf, statOf } from '../stats';
import { deltaOf, type Delta } from '../stats/cards';
import { monthRange, previousRange, shownRange, type Previous } from '../stats/range';
import { dateSpan, firstOfMonth, lastOfMonth, listDays, monthOf, monthShort } from '../util';

/** How many metrics a month shows before it is opened (design.md, "Timeline"). */
export const IN_VIEW = 3;

type Days = readonly [Day, Day];

export interface MonthDays {
  /** Its days: none before the data starts, and none after today. */
  days: Days;
  /** The ones before that they are read against, as far as the data goes back; null with none. */
  before: Days | null;
  /** The same ones, for a change in figures: only when the data has all of them. */
  prev: Previous | null;
}

/** Null for a month that ended before the data starts. */
export function monthDays(month: string, today: Day, start: Day | null): MonthDays | null {
  const first = month + '-01';
  if (!start || lastOfMonth(first) < start) return null;
  const range = shownRange(monthRange(first, today), today, start)!;
  const { from, to } = previousRange(range, today)!;
  return {
    days: [range.from, range.to],
    before: to < start ? null : [from < start ? start : from, to],
    prev: previousRange(range, today, start),
  };
}

/** Whether anything at all was logged on those days, of any metric. */
export const anyLogged = ([from, to]: Days): boolean => listDays(from, to).some((d) => loggedDay(d) !== undefined);

/** Some days as the head of a column: "Nov '26" for a whole month, "1 – 15 Nov" for a part of it. */
export function daysTitle([from, to]: Days): string {
  if (from === firstOfMonth(from) && to === lastOfMonth(from)) return monthShort(monthOf(from));
  return dateSpan(from, to, { day: 'numeric', month: 'short' });
}

export interface InView {
  def: MetricDef;
  /** Its figure that month, as Stats' cards write it. */
  main: string;
  change: Delta | null;
}

/**
 * The metrics in view before all are opened: the important ones first, then the user's order, those no longer in use at
 * the end; only the ones with something logged that month.
 */
export function inView({ days: [from, to], prev }: MonthDays): InView[] {
  const all = groupedDefs().flatMap((g) => g.metrics);
  const used = all.filter((d) => !isArchived(d));
  const inOrder = [
    ...used.filter(isImportant),
    ...used.filter((d) => !isImportant(d)),
    ...all.filter((d) => isArchived(d)),
  ];
  const days = listDays(from, to);
  const out: InView[] = [];
  for (const def of inOrder) {
    if (out.length === IN_VIEW) break;
    const log = metricLog(def.metric.id);
    if (!days.some((d) => log.get(d)?.value || log.get(d)?.taps?.length)) continue;
    const shown = shownOf(def, to);
    const stat = shown && statOf(shown, from, to);
    if (stat?.counted) out.push({ def, main: stat.main, change: deltaOf(shown!, stat, prev) });
  }
  return out;
}
