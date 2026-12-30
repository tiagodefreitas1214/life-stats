// The order a checklist's items are shown in, everywhere: the alphabetical one of the page's language (ADR 0027), so that none
// looks more important than another. Nothing of it is stored, and the user never moves one.
import type { GoalItemRow } from '../model/types';

/** By name, as a dictionary does: accents and capitals aside, and numbers as numbers, "Chapter 2" before "Chapter 10". */
const alike = new Map<string, Intl.Collator>();
/** What tells apart two names that differ only in an accent or a capital, so their order is always the same. */
const exact = new Map<string, Intl.Collator>();

function collator(kept: Map<string, Intl.Collator>, language: string, sensitivity: 'base' | 'variant') {
  let one = kept.get(language);
  if (!one) kept.set(language, (one = new Intl.Collator(language, { numeric: true, sensitivity })));
  return one;
}

/** Items, or anything with a name, in the alphabetical order of `language` ("en", "es"). */
export function inAlphabet<T extends Pick<GoalItemRow, 'name' | 'id'>>(items: readonly T[], language: string): T[] {
  const [first, then] = [collator(alike, language, 'base'), collator(exact, language, 'variant')];
  return [...items].sort(
    (a, b) => first.compare(a.name, b.name) || then.compare(a.name, b.name) || (a.id < b.id ? -1 : 1),
  );
}
