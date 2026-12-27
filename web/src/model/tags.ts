// The built-in tags, for the Timeline's events (and later the year goals): the page offers every one of them, translated
// by its key, and a log keeps a row for each from the first time an event uses it. No DOM.

/** Each tag's key and its name in English, in the order they are offered. */
export const BUILT_IN_TAGS: readonly (readonly [key: string, name: string])[] = [
  ['milestone', 'Milestone'],
  ['change', 'Life change'],
  ['health', 'Health'],
  ['travel', 'Travel'],
  ['work', 'Work & study'],
  ['social', 'Social'],
];
