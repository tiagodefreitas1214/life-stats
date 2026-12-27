// The timeline's rules, with no DOM: what may be saved, which events the search and tags show, how they group by
// year and month, and which days a month's numbers cover.
import { t } from '../i18n';
import { dateProblem } from '../parts/readDate';
import type { TimelineEvent } from '../repository/types';
import { addDays, lastOfMonth, monthOf, plural } from '../util';

const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Oldest first; events on the same day in the order they were added (when, then id: as the repositories list them). */
export const byDay = (a: TimelineEvent, b: TimelineEvent): number =>
  order(a.day, b.day) || order(a.createdAt ?? '', b.createdAt ?? '') || order(a.id, b.id);

/** Why an event can't be saved yet, or null. */
export function problem(day: string, title: string, text: string, today: string): string | null {
  if (!day) return t('timeline.pickDate');
  // The same words as under the box: a day to come, one that doesn't exist, or something that isn't a date.
  const wrong = dateProblem(day, { today, max: today });
  if (wrong) return wrong;
  if (!title && !text) return t('timeline.writeSomething');
  return null;
}

/** The events the search (title and description) and the chosen tags (any of them) let through, newest first. */
export function shownEvents(events: TimelineEvent[], query: string, tags: readonly string[]): TimelineEvent[] {
  const q = query.trim().toLowerCase();
  return events
    .filter(
      (e) =>
        (!q || (e.title + '\n' + e.text).toLowerCase().includes(q)) &&
        (!tags.length || e.tags.some((k) => tags.includes(k))),
    )
    .slice()
    .sort(byDay)
    .reverse();
}

/** "3 events", or "1 event of 12" while the search or tags hide some. */
export const countText = (shown: number, total: number): string =>
  shown < total ? t('timeline.countOf', { count: shown, total }) : plural(total, 'event');

export interface YearGroup {
  year: string;
  months: { month: string; list: TimelineEvent[] }[];
}

/** Events (newest first) grouped by year, then month, keeping their order. */
export function groupByMonth(shown: TimelineEvent[]): YearGroup[] {
  const years: YearGroup[] = [];
  for (const ev of shown) {
    const y = ev.day.slice(0, 4),
      m = monthOf(ev.day);
    let year = years.at(-1);
    if (!year || year.year !== y) {
      year = { year: y, months: [] };
      years.push(year);
    }
    let month = year.months.at(-1);
    if (!month || month.month !== m) {
      month = { month: m, list: [] };
      year.months.push(month);
    }
    month.list.push(ev);
  }
  return years;
}

/** The days a month's numbers cover: like Stats, none before the data starts (`start`, derived) and none after today. */
export function monthSpan(month: string, start: string | null, today: string): [string, string] {
  const first = month + '-01',
    last = lastOfMonth(first);
  return [start && first < start ? start : first, last > today ? today : last];
}

/** The month before ('YYYY-MM'). */
export const monthBefore = (month: string): string => monthOf(addDays(month + '-01', -1));
