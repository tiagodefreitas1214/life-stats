// Move up and Move down in the "⋯" of a row in Settings: done in turn (moves.ts), then the focus back on its "⋯" if the row
// lost it as it was moved, and where it is now said to a screen reader. What couldn't be saved is said in a message, as for a drop.
import { useState, type ReactNode } from 'react';
import type { Moves } from '../editor/choices';
import { problemOf } from '../editor/say';
import { t } from '../i18n';
import { showNotice } from '../shell/notice';
import { focusRow } from './focusRow';

export const sayFailed = (e: unknown) => showNotice([{ text: problemOf(e) }]);

interface Movable {
  /** The element of its row. */
  row: string;
  id: string;
  name: string;
  /** Its place now, from 0, among `count`. */
  place: number;
  count: number;
}

export function useMoves(moveBy: (id: string, by: -1 | 1) => Promise<boolean>): {
  movesOf: (what: Movable) => Moves;
  said: ReactNode;
} {
  const [said, setSaid] = useState('');
  const go =
    ({ row, id, name, place, count }: Movable, by: -1 | 1) =>
    () =>
      void moveBy(id, by)
        .then((moved) => moved && setSaid(t('settings.moved', { name, place: place + by + 1, count })))
        .catch(sayFailed)
        .finally(() => focusRow(row, { ifLost: true }));
  return {
    movesOf: (what) => ({
      up: what.place > 0 ? go(what, -1) : undefined,
      down: what.place < what.count - 1 ? go(what, 1) : undefined,
    }),
    said: (
      <p className="vh" aria-live="polite">
        {said}
      </p>
    ),
  };
}
