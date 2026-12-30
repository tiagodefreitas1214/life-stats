// The numbers the app chooses for every year goal, the same for everyone and with the user's word (29 and 30 December 2026).
// Each has its line in docs/specs/app-numbers.md. Everything else in a goal is the user's.
export const CARD = {
  /** The most pieces a sum or a checklist is drawn in; past it, a bar. */
  pieces: 16,
  /** The largest number to reach that is counted with "+1". */
  plusOne: 100,
  /** The reached goals in view, before "See all". */
  reached: 3,
};

export const PACE = {
  /** A term of up to this many months is divided in weeks, and a longer one in months. */
  weeksUpTo: 3,
  /** A part of the term is judged this many days after it ends. */
  judgedAfter: 7,
  /** Far behind: needing, from now on, this many times the first pace. */
  farBehind: 2,
};
