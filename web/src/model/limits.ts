// How long a text and how big a number can be, wherever the user writes one: an event, a metric's value, a year goal.
// The limits of a metric's definition (its name, unit and decimals) are its validator's (metrics/validate.ts).

/** An event's title, and what the user writes when saying "I did it", which becomes one. */
export const MAX_TITLE = 120;
/** An event's description, a goal's "why" and the note of what was done. */
export const MAX_TEXT = 5000;
/** The highest amount that can be written where nothing says a lower one. */
export const MAX_AMOUNT = 1e9;
/** A tag's name. */
export const MAX_TAG_NAME = 40;
