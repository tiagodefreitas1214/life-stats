// The Log's lists (step 5.9c), with no DOM: which cards a list shows, what it hides, and choosing one.
// - With a list open the Log keeps its categories, in their order, and shows in each only the list's metrics, in the
//   list's order; a category with none of them is left out. Each category's "x / y done" still counts every metric in
//   it, and one line says how many required metrics the list hides that are still to answer (none: no line).
// - "Delete this day" still means the whole day: its confirmation says how many of the day's values are not on screen.
// - The choice is the device setting `logList`, kept as soon as a chip is pressed.
// - Shown or not through a list, the important metrics (step 5.10) come first in each category, each part in the
//   order the user gave (the categories' own, or the list's).
import { importantFirst, isImportant } from '../metrics/defs';
import { activeGroups, loggedDay, repository, setLogList, type CategoryWithSlot } from '../data';
import type { ListDef } from '../repository/lists';
import { isAnswered, shownOf, type Card, type Draft } from './model';

export interface LogGroup {
  cat: CategoryWithSlot;
  /** Every card of the category: what its "x / y done" counts. */
  all: Card[];
  /** The cards the Log shows: all of them, or the open list's, in its order; the important ones first. */
  cards: Card[];
}

const first = (cards: readonly Card[]) => importantFirst(cards, (c) => isImportant(c.def));

/** The groups the Log draws with `list` open (null: every metric), and the cards it hides. */
export function filterGroups(
  groups: readonly { cat: CategoryWithSlot; cards: Card[] }[],
  list: ListDef | null,
): { shown: LogGroup[]; hidden: Card[] } {
  if (!list) return { shown: groups.map((g) => ({ cat: g.cat, all: g.cards, cards: first(g.cards) })), hidden: [] };
  const place = new Map(list.metrics.map((id, i) => [id, i]));
  const hidden: Card[] = [];
  const shown: LogGroup[] = [];
  for (const g of groups) {
    const cards = g.cards
      .filter((c) => place.has(c.def.metric.id))
      .sort((a, b) => place.get(a.def.metric.id)! - place.get(b.def.metric.id)!);
    hidden.push(...g.cards.filter((c) => !place.has(c.def.metric.id)));
    if (cards.length) shown.push({ cat: g.cat, all: g.cards, cards: first(cards) });
  }
  return { shown, hidden };
}

/**
 * How many of `hidden` are required that day and have nothing logged yet, the draft included, nor a skip. Optional
 * ones are left out: counted, the line would show every day, and nobody would read it.
 */
export const stillToAnswer = (hidden: readonly Card[], draft: Draft): number =>
  hidden.filter(
    (c) =>
      c.version.required === 1 && c.reading.kind !== 'skipped' && !c.reading.paused && !isAnswered(shownOf(c, draft)),
  ).length;

/** How many metrics the Log asks for have something logged on `day` that `list` doesn't show. */
export function loggedNotShown(day: string, list: ListDef | null): number {
  const logged = loggedDay(day);
  if (!list || !logged) return 0;
  const inList = new Set(list.metrics);
  return activeGroups()
    .flatMap((g) => g.metrics)
    .filter((m) => !inList.has(m.metric.id) && (m.metric.id in logged.values || m.metric.id in logged.taps)).length;
}

/**
 * Show a list ('all': every metric) at once, and keep the choice for the next start. A choice that can't be kept
 * still shows: it is how this screen looks, not data, and the next start falls back to "All".
 */
export function chooseList(id: string) {
  setLogList(id);
  repository()
    .saveSettings({ logList: id })
    .catch(() => undefined);
}
