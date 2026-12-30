// The one short message at the bottom of the page after something was done at once instead of asked about first
// (archiving or deleting a metric, Clarification h), or after a row of the Log closed with something not stored: what
// happened, in words, and Undo, or "Recover". The next message replaces it;
// it goes on its own after NOTICE_MS unless the pointer or the focus is on it (NoticeBar). No DOM.
import type { Piece } from '../editor/entries';
import { t } from '../i18n';

export interface Notice {
  /** Counts the messages, so a new one with the same words is still new. */
  id: number;
  words: Piece[];
  /** What its button does and its whole name, and its word when it isn't "Undo"; null when there is nothing to undo. */
  undo: { label: string; word?: string; run: () => Promise<void> } | null;
  /** Put the focus on Undo: what had it (a card's menu) is gone. */
  focus: boolean;
}

/** How long a message stays when nobody is on it. */
export const NOTICE_MS = 12_000;

let notice: Notice | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function subscribeNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getNotice = (): Notice | null => notice;

/** How many sheets have the message bar in them: over a sheet, the page's own is behind it, where nothing can be pressed. */
let sheets = 0;
export const isInSheet = (): boolean => sheets > 0;
/** Said by the bar of a sheet while it is there; returns how to say that it is gone. */
export function shownInSheet(): () => void {
  sheets++;
  update(notice);
  return () => {
    sheets--;
    update(notice);
  };
}

function update(next: Notice | null) {
  notice = next;
  for (const listener of listeners) listener();
}

export function showNotice(words: Piece[], undo: Notice['undo'] = null, focus = false) {
  update({ id: ++count, words, undo, focus });
}

/** Close the message; with an id, only if it is still that one. */
export function closeNotice(id?: number) {
  if (notice && (id === undefined || notice.id === id)) update(null);
}

const MARK = '\u0000';

/**
 * A sentence with the user's own name in it, as pieces: the name is marked as theirs (never translated), the rest is
 * the page's words. `key` holds {{name}}.
 */
export function named(key: string, name: string, values: Record<string, unknown> = {}): Piece[] {
  return t(key, { ...values, name: MARK })
    .split(MARK)
    .flatMap((text, i): Piece[] => (i ? [{ text: name, user: true }, { text }] : [{ text }]))
    .filter((p) => p.text);
}
