// The numbers the app chooses for every year goal, the same for everyone and with the user's word (29 and 30 December 2026).
// Each has its line in docs/specs/app-numbers.md. Everything else in a goal is the user's.
import { MAX_DECIMALS } from '../metrics/validate';

export const CARD = {
  /** The most pieces a sum or a checklist is drawn in; past it, a bar. */
  pieces: 16,
  /** The largest number to reach that is counted with "+1". */
  plusOne: 100,
  /** The reached goals in view, before "See all". */
  reached: 3,
  /** The items of a checklist still to do in view, before "See all". */
  items: 5,
  /** What was written last in a goal in view, open, before "See all". */
  entries: 10,
};

/** The box a goal is written in. */
export const BOX = {
  /** The usual amounts of a sum on offer, once this many different ones were written. */
  usual: { count: 4, different: 3 },
  /** What − and + move a value or an average by, once a number in use has decimals; any other number moves by 1. */
  step: 0.1,
};

/** What is offered as a goal is made. */
export const MAKING = {
  /** The tags in view, before "See all". */
  tags: 4,
  /** The last days: this many months on, and the end of the year. */
  months: [3, 6],
  /** And the ones a goal that is out of time is given more time to. */
  moreMonths: [1, 3],
  /** The decimals of a value that says none: all that a number can have, so whatever is measured can be written. */
  valueDecimals: MAX_DECIMALS,
  /** Those of an average that says none: the ones it is written with (`averageRounded`). */
  averageDecimals: 2,
} as const;

/** The celebration of a goal just reached. */
export const CELEBRATION = {
  /** How long it waits after the last "+1", in ms: every press counts, and none falls on its sheet. */
  afterTap: 400,
} as const;

export const PACE = {
  /** A term of up to this many months is divided in weeks, and a longer one in months. */
  weeksUpTo: 3,
  /** A part of the term is judged this many days after it ends. */
  judgedAfter: 7,
  /** Far behind: needing, from now on, this many times the first pace. */
  farBehind: 2,
};
