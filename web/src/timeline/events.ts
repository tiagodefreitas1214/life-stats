// The timeline's rules, with no DOM: what may be saved, which events the search and tags show, and how they group by
// month.
import { t } from '../i18n';
import { searchable } from '../icons/icons';
import { dateProblem } from '../parts/readDate';
import type { EventDraft, TimelineEvent } from '../repository/types';
import { monthOf } from '../util';

const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Oldest first; events on the same day in the order they were added (when, then id: as the repositories list them). */
export const byDay = (a: TimelineEvent, b: TimelineEvent): number =>
  order(a.day, b.day) || order(a.createdAt ?? '', b.createdAt ?? '') || order(a.id, b.id);

/** Why an event can't be saved yet, at the box that has to change; both null once it can. */
export interface Problems {
  title: string | null;
  day: string | null;
}

export function problemsOf({ day, title, text }: EventDraft, today: string): Problems {
  return {
    title: title.trim() || text.trim() ? null : t('timeline.writeSomething'),
    // The same words as under the box: a day to come, one that doesn't exist, or something that isn't a date.
    day: day ? dateProblem(day, { today, max: today }) : t('timeline.pickDate'),
  };
}

/** Whether a form holds something else than it opened with; spaces around don't count, as they aren't saved. */
export function isChanged(now: EventDraft, first: EventDraft): boolean {
  const said = (d: EventDraft) => JSON.stringify([d.day, d.title.trim(), d.text.trim(), [...d.tags].sort()]);
  return said(now) !== said(first);
}

/**
 * The events the search (title and description, accents and capitals aside) and the chosen tags (any of them) let
 * through, newest first.
 */
export function shownEvents(events: TimelineEvent[], query: string, tags: readonly string[]): TimelineEvent[] {
  const q = searchable(query);
  return events
    .filter(
      (e) =>
        (!q || [e.title, e.text].some((words) => searchable(words).includes(q))) &&
        (!tags.length || e.tags.some((k) => tags.includes(k))),
    )
    .sort(byDay)
    .reverse();
}

/** "1 event of 12", while the search or the tags hide some. */
export const countText = (shown: number, total: number): string => t('timeline.countOf', { count: shown, total });

export interface MonthGroup {
  month: string;
  list: TimelineEvent[];
}

/** Events (newest first) grouped by month, keeping their order. */
export function groupByMonth(shown: TimelineEvent[]): MonthGroup[] {
  const months: MonthGroup[] = [];
  for (const ev of shown) {
    const m = monthOf(ev.day);
    const last = months.at(-1);
    if (last?.month === m) last.list.push(ev);
    else months.push({ month: m, list: [ev] });
  }
  return months;
}
