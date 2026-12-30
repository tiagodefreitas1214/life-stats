// Closing an open row by a press anywhere else on the page (design/log.md, "Saving with Done"), with the mouse, a
// finger or the keyboard. It listens for the click, not for the button going down: scrolling with a finger and moving
// the focus with Tab press nothing. It hears it before what was pressed does, so the row is closed first and then that
// does its own thing, once. A press on one of the app's own questions, or its Escape, leaves the row under it as it is.
import { isAsking } from '../parts/over';

/** The messages at the foot of the page belong to the row that was closed or to the save: pressing one isn't outside. */
const NOT_OUTSIDE = '.noticebar, .savefail';

/** Calls `close` on a press outside `row`, with what was pressed, or on Esc with the focus out of it; returns how to stop. */
export function onPressOutside(row: () => HTMLElement | null, close: (pressed?: Element) => void): () => void {
  let startedInside = false;
  const isInside = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return !!row()?.contains(target) || target.closest(NOT_OUTSIDE) !== null;
  };
  const down = (e: PointerEvent) => {
    startedInside = isInside(e.target);
  };
  const click = (e: MouseEvent) => {
    // A drag that starts on the row's bar and ends out of it is a click on what holds both. One made with the keyboard
    // (detail 0) started nowhere.
    const drag = startedInside && e.detail !== 0;
    startedInside = false;
    if (!drag && !isInside(e.target) && !isAsking()) close(e.target instanceof Element ? e.target : undefined);
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !isAsking()) close();
  };
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('click', click, true);
  document.addEventListener('keydown', escape);
  return () => {
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('click', click, true);
    document.removeEventListener('keydown', escape);
  };
}
