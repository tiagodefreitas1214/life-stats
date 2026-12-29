// Text as the app compares it: the searches, and the names that can't be the same. No DOM.

/** `s` with no accents and no capitals, its runs of spaces as one, and none at its ends. */
export const searchable = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
