// The focus on a row of a list in Settings, on its "⋯", once it is drawn: after a move, a save, or an Undo that brings it
// back. The row comes into view, clear of the bars.
import { focusMenu } from '../parts/Menu';

/** How long a row is waited for, so one that is drawn much later never takes the focus. */
const WAIT_MS = 1000;

/** `ifLost`: only when nothing has the focus any more, for what may end after the person has already gone on. */
export function focusRow(id: string, { ifLost = false } = {}): void {
  const until = performance.now() + WAIT_MS;
  const look = () => {
    const row = document.getElementById(id);
    if (!row) {
      if (performance.now() < until) requestAnimationFrame(look);
      return;
    }
    row.scrollIntoView?.({ block: 'nearest' });
    const has = document.activeElement;
    if (!ifLost || !has || has === document.body) focusMenu(row);
  };
  requestAnimationFrame(look);
}
