// Something small that opens from a button, over whatever holds the button, a sheet too: beside it on a laptop, always
// whole inside the window; from the bottom edge on a phone. One place decides which. Escape closes it and gives the focus
// back; a press outside, or the focus going elsewhere, closes it and does what it was for. It is out of the page at
// once, so it never takes a press meant for what is under it. Where the focus starts, its content says with `data-first`.
// Over a sheet, the browser's Back closes only this, as its Escape does.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { usePhone } from '../components/useWide';
import { beside } from './month';
import { isSomethingOpen } from './over';
import { Sheet } from './Sheet';
import { useOver } from './useOver';

export interface PopupProps {
  /** The button it opened from. */
  opener: RefObject<HTMLElement | null>;
  /** Its name, for a screen reader. */
  label: string;
  onClose: () => void;
  children: ReactNode;
}

export function Popup(props: PopupProps) {
  const phone = usePhone();
  if (!phone) return <Beside {...props} />;
  return (
    <Sheet title={props.label} bare onClose={props.onClose}>
      {props.children}
    </Sheet>
  );
}

/** A browser without popovers draws it over what is around it, in its place. */
export const TOP_LAYER = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';

function Beside({ opener, label, onClose, children }: PopupProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [overSheet] = useState(isSomethingOpen);
  useOver(onClose, { enabled: overSheet });
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    const node = panel.current;
    const button = opener.current;
    if (!node || !button) return;
    // Over everything, a dialog too, and cut by nothing around it.
    if (TOP_LAYER && !node.matches(':popover-open')) node.showPopover();
    const put = () => {
      // As tall as it can get, so a longer month never moves its arrows.
      const height = node.offsetHeight + Number(node.querySelector<HTMLElement>('[data-grows]')?.dataset.grows ?? 0);
      const room = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const at = beside(button.getBoundingClientRect(), { width: node.offsetWidth, height }, room);
      node.style.left = `${at.left}px`;
      node.style.top = `${at.top}px`;
    };
    put();
    node.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, { passive: true });
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put);
      const now = document.activeElement;
      const lost = !now || now === document.body || node.contains(now);
      if (TOP_LAYER && node.matches(':popover-open')) node.hidePopover();
      if (lost && button.isConnected) button.focus({ preventScroll: true });
    };
  }, [opener]);

  useEffect(() => {
    const elsewhere = (e: Event) => {
      const inside = [panel, opener].some((r) => r.current?.contains(e.target as Node));
      if (!inside) close.current();
    };
    // Heard before anything else, as a menu's: Escape closes this, and not the dialog under it.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
    };
    document.addEventListener('pointerdown', elsewhere, true);
    document.addEventListener('focusin', elsewhere);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', elsewhere, true);
      document.removeEventListener('focusin', elsewhere);
      document.removeEventListener('keydown', escape, true);
    };
  }, [opener]);

  return (
    <div ref={panel} popover={TOP_LAYER ? 'manual' : undefined} className="popup" role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
