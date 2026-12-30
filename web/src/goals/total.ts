// A new total for a sum, written beside its "+1" (docs/specs/design/goals.md, "The box"): which entries a lower one takes
// back, for the page to say before saving and for the Repository to do.
import type { GoalEntryRow } from '../model/types';
import type { YearGoalDef } from './defs';
import { entriesOf, fromUnits, sumUnits, toUnits } from './done';

/** What a lower total takes back: whole entries, and maybe one that is left smaller. */
export interface TakenBack {
  /** The ones that go, the one written last first. */
  gone: GoalEntryRow[];
  /** The last one it gets to, when it doesn't go whole, with what is left of it. */
  smaller: { entry: GoalEntryRow; amount: number } | null;
}

/** The one written last first, whatever the day of each. */
const byWritten = (a: GoalEntryRow, b: GoalEntryRow) =>
  a.created_at > b.created_at || (a.created_at === b.created_at && a.id > b.id) ? -1 : 1;

/** What was added last, as it was written: the first that a lower total would take back. */
export const lastAdded = (def: YearGoalDef): GoalEntryRow | null =>
  entriesOf(def)
    .sort(byWritten)
    .find((e) => e.amount > 0) ?? null;

/**
 * What goes for a sum to come down to `total`, 0 or more: what was written last, until it is enough. What was taken away
 * ("−200") stays, or taking it back would make the sum go up. Nothing goes for a total that isn't lower.
 */
export function takenBack(def: YearGoalDef, total: number): TakenBack {
  const gone: GoalEntryRow[] = [];
  let left = sumUnits(def) - toUnits(def, total);
  for (const entry of entriesOf(def).sort(byWritten)) {
    if (left <= 0) break;
    const units = toUnits(def, entry.amount);
    if (units <= 0) continue;
    if (units > left) return { gone, smaller: { entry, amount: fromUnits(def, units - left) } };
    gone.push(entry);
    left -= units;
  }
  return { gone, smaller: null };
}
