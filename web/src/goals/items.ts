// What the card of a checklist shows of it (docs/specs/design/goals.md, "A checklist"): the first items that are still to do,
// or, with none left, the ones that are done; and what the button after them opens.
import type { GoalItemRow } from '../model/types';
import { live, type YearGoalDef } from './defs';
import { askedOf, tickedOf } from './done';
import { CARD } from './numbers';
import { inAlphabet } from './order';

/** A checklist's items in their two parts, each in alphabetical order. */
export interface TwoParts {
  toGo: GoalItemRow[];
  done: GoalItemRow[];
}

export function inTwoParts(def: YearGoalDef, language: string): TwoParts {
  const ticked = new Set(tickedOf(def).map((i) => i.id));
  const all = inAlphabet(live(def.items), language);
  return { toGo: all.filter((i) => !ticked.has(i.id)), done: all.filter((i) => ticked.has(i.id)) };
}

export interface ItemsOnCard {
  /** The first that are still to do, to tick right there. */
  first: GoalItemRow[];
  /** With nothing left to do, the ones that are done. */
  done: GoalItemRow[];
  /** How many more it asks for, and how many there are still to do: fewer are asked for when only some of them count. */
  left: number;
  toGo: number;
  /** The button after them: all of it, or what is done, and how many that is. Null when everything is in view. */
  rest: { is: 'all' | 'done'; count: number } | null;
}

export function itemsOnCard(def: YearGoalDef, language: string): ItemsOnCard {
  const { toGo, done } = inTwoParts(def, language);
  const rest: ItemsOnCard['rest'] =
    toGo.length > CARD.items
      ? { is: 'all', count: toGo.length + done.length }
      : done.length
        ? { is: 'done', count: done.length }
        : null;
  return {
    first: toGo.slice(0, CARD.items),
    done: toGo.length ? [] : done,
    left: Math.max(0, askedOf(def) - done.length),
    toGo: toGo.length,
    rest,
  };
}
