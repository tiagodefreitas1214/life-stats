// A <dialog> shown as a modal for as long as its component is drawn: the creator, History, Pause, Delete and "Start my
// own" open and close through it.
import { useEffect, type KeyboardEvent, type RefObject, type SyntheticEvent } from 'react';

/**
 * Show `dialog` as a modal once drawn, put the focus on `first` (a ref, or an element's id), and when it closes give
 * the focus back to what had it when it opened. The browser does that only for a dialog closed while it is in the page,
 * and React takes ours out with their component before this cleanup runs, so the focus would fall to the page's top
 * and a keyboard would start again from there. Not when that element is gone (a deleted card's menu), nor when
 * something else has taken the focus meanwhile (a message's Undo, the card a Save opens).
 */
export function useModal(dialog: RefObject<HTMLDialogElement | null>, first?: RefObject<HTMLElement | null> | string) {
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const had = document.activeElement;
    const opener = had instanceof HTMLElement && had !== document.body ? had : null;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    // showModal() focuses the dialog's first control (✕); each dialog says what should have it instead.
    (typeof first === 'string' ? document.getElementById(first) : first?.current)?.focus();
    return () => {
      if (node.open && typeof node.close === 'function') node.close();
      const now = document.activeElement;
      const lost = !now || now === document.body || node.contains(now);
      if (lost && opener?.isConnected) opener.focus();
    };
  }, [dialog, first]);
}

/**
 * The props that leave a dialog's closing to the app, so a form with something typed asks each time. Escape is taken
 * before the browser sees it: on the second one in a row it closes by itself, with nobody able to stop it, and
 * everything that was opened without a press goes together. What closes it in another way, as a phone's Back, is asked
 * first or, too late for that, undone.
 */
export const closesWith = (close: () => void) => ({
  onKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key !== 'Escape' || e.defaultPrevented || hasItsEscape(e.target as Element)) return;
    e.preventDefault();
    close();
  },
  onCancel(e: SyntheticEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    close();
  },
  onClose(e: SyntheticEvent<HTMLDialogElement>) {
    const node = e.currentTarget;
    // Development's StrictMode opens the dialog, closes it and opens it again: the first close's event arrives once it
    // is open again, and must not close it.
    if (e.target !== node || node.open || !node.isConnected) return;
    node.showModal();
    close();
  },
});

/** Escape is first of an open list, which it closes, and of a search with something in it, which it empties. */
function hasItsEscape(target: Element): boolean {
  if (target instanceof HTMLInputElement) return target.type === 'search' && target.value !== '';
  const list = target.closest('select');
  return !!list && CSS.supports('selector(:open)') && list.matches(':open');
}
