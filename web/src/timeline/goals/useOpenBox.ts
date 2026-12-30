// A box as it opens and closes, in a card, in the goal, open, or in a row of it (docs/specs/design/goals.md, "Writing in a
// goal"): where the focus goes, the keys that store it or leave it, and the press outside that closes it.
import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { onPressOutside } from '../../log/pressOutside';
import { finePointer } from '../../util';
import { useSession } from './desk';

/** What takes the focus as a box opens: its number, or with none its first button. */
const firstOf = (node: Element | null) =>
  node?.querySelector<HTMLElement>('.openbox .figure input') ?? node?.querySelector<HTMLElement>('.openbox button');

/** What closes over `pressed` leaves it where it was on the screen: the page, or the sheet, scrolls by what is gone. */
function keepUnderFinger(pressed: Element | undefined, close: () => void) {
  const before = pressed?.getBoundingClientRect().top;
  flushSync(close);
  if (pressed?.isConnected && before !== undefined)
    (pressed.closest('.sheet-body, .cr-body') ?? window).scrollBy({
      top: pressed.getBoundingClientRect().top - before,
      behavior: 'instant',
    });
}

/** `root` holds the box and the button that opens it; the answer goes on `root` as its `onKeyDown`. */
export function useOpenBox(root: RefObject<HTMLElement | null>, isOpen: boolean): (e: KeyboardEvent) => void {
  const { closeBox, saveBox } = useSession();
  const wasOpen = useRef(false);
  useEffect(() => {
    if (isOpen === wasOpen.current) return;
    wasOpen.current = isOpen;
    const node = root.current;
    if (isOpen) {
      // With a mouse or a keyboard the number is ready to type. A finger gets no keyboard over the page unasked.
      if (finePointer()) firstOf(node)?.focus({ preventScroll: true });
      node?.querySelector('.openbox')?.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    // Closed from inside it, what had the focus is gone: its button takes it, or what holds it once there is none.
    const now = document.activeElement;
    if (now && now !== document.body) return;
    (node?.querySelector<HTMLElement>('[data-opens], .goal-foot button') ?? node)?.focus({ preventScroll: true });
  }, [isOpen, root]);

  useEffect(
    () =>
      isOpen
        ? onPressOutside(
            () => root.current,
            (pressed) => keepUnderFinger(pressed, closeBox),
          )
        : undefined,
    [isOpen, root, closeBox],
  );

  return (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeBox();
    } else if (
      (e.key === 'Enter' && e.target instanceof HTMLInputElement) ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')
    ) {
      e.preventDefault();
      void saveBox();
    }
  };
}
