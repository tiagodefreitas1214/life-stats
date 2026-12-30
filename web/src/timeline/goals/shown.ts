// Which year goals the search and the tags of their side let through, and how each one looks: its colour and its tag. No DOM.
import { colorVar, isColor } from '../../colors';
import type { YearGoal } from '../../repository/types';
import { searchable } from '../../text';
import { isBuiltIn, tagColor, tagLabel } from '../tags';

/** Every text of a goal that the user wrote: its name, why, its items, the notes, and the words of "I did it". */
const textsOf = ({ goal, entries, items }: YearGoal): (string | null)[] => [
  goal.name,
  goal.why,
  goal.done_words,
  ...items.flatMap((i) => [i.name, i.note]),
  ...entries.map((e) => e.note),
];

/** The goals with the search in one of their texts, accents and capitals aside, and with one of the chosen tags. */
export function shownGoals(goals: readonly YearGoal[], query: string, tags: readonly string[]): readonly YearGoal[] {
  const q = searchable(query);
  if (!q && !tags.length) return goals;
  return goals.filter(
    (g) =>
      (!q || textsOf(g).some((words) => words && searchable(words).includes(q))) &&
      (!tags.length || (g.tag !== null && tags.includes(g.tag))),
  );
}

/** What a goal is drawn with that isn't in its rows. In plain texts, so a card knows whether it changed. */
export interface Look {
  /** Its own colour, else its tag's, else grey. */
  color: string;
  /** Its tag's name, '' with none, and the tag's own colour. */
  tag: string;
  tagColor: string;
  /** The user wrote that name, so it is never translated. */
  own: boolean;
}

export function lookOf({ goal, tag }: YearGoal): Look {
  const ofTag = tagColor(tag);
  return {
    color: isColor(goal.color) ? colorVar(goal.color) : ofTag,
    tag: tag === null ? '' : tagLabel(tag),
    tagColor: ofTag,
    own: tag !== null && !isBuiltIn(tag),
  };
}
