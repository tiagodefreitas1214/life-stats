// The Log's first state (design/welcome.md, "The first days of a new user"), with no DOM: while there are only one or
// two metrics, what it says in place of its rows when it has none, and which row explains how a yes or no works.
import { activeGroups, archivedCategories, DEFS, everLogged, isArchived, today } from '../data';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { cardOf, howAnswered, type Card } from './model';

/** Up to this many metrics, the Log is one column in the middle of a laptop, and nothing folds by itself. */
export const FEW_METRICS = 2;

const active = () => activeGroups().flatMap((g) => g.metrics);

export const hasFew = (): boolean => active().length <= FEW_METRICS;

/**
 * Why the Log has no rows: the open list has none of the metrics in use; or every metric is archived or deleted, said
 * by where Settings has them; or there is none to bring back. Any past day can be filled in, so no day is before them.
 */
export type NoRows = 'list' | 'archived' | 'deleted' | 'none';

export function noRows(listOpen: boolean): NoRows {
  if (listOpen && active().length) return 'list';
  if (DEFS?.metrics.some(isArchived) || archivedCategories().length) return 'archived';
  return DEFS?.deleted.length || DEFS?.deletedCategories.length ? 'deleted' : 'none';
}

/** The first yes or no answered with one tap that the user made, of the ones still here. */
function firstTick(day: Day): MetricDef | null {
  let first: MetricDef | null = null;
  for (const def of DEFS?.metrics ?? []) {
    if (first && def.metric.created_at >= first.metric.created_at) continue;
    const card = cardOf(def, day);
    if (card && howAnswered(card) === 'tick') first = def;
  }
  return first;
}

/**
 * Whether a row says "Tap when you did it. A day you don't tap counts as no.": today's, of the first yes or no answered
 * so, until the day after its first tap.
 */
export const explainsYesNo = (card: Card, day: Day): boolean =>
  howAnswered(card) === 'tick' &&
  day === today() &&
  !everLogged(card.def.metric.id, day) &&
  firstTick(day)?.metric.id === card.def.metric.id;
