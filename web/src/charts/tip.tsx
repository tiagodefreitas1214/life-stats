// One floating tooltip for the small charts. Hover (mouse) or tap (touch) a mark with data-tip="text" to show its text; a
// tap elsewhere or a scroll hides it. The main chart has a label of its own (Reading.tsx).
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';

interface Tip {
  text: string;
  /** Where the pointer is, in viewport pixels: the box goes above it, or below when there is no room. */
  x: number;
  y: number;
}

let tip: Tip | null = null;
const listeners = new Set<() => void>();

function set(next: Tip | null) {
  tip = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function hideTip() {
  if (tip) set(null);
}

/** Find the mark under the pointer and show its text; anything else in the box hides it. */
function handle(box: Element, target: EventTarget | null, x: number, y: number) {
  const mark = target instanceof Element ? target.closest('[data-tip]') : null;
  if (mark && box.contains(mark)) set({ text: mark.getAttribute('data-tip')!, x, y });
  else hideTip();
}

/** The props that give a React chart its tooltips. */
export function tipProps() {
  const move = (e: ReactPointerEvent<HTMLElement>) => handle(e.currentTarget, e.target, e.clientX, e.clientY);
  return {
    'data-tips': '',
    onPointerMove: move,
    onPointerDown: move,
    onPointerLeave: (e: ReactPointerEvent) => {
      if (e.pointerType === 'mouse') hideTip();
    },
  };
}

/** The tooltip box itself, once per page (App). */
export function TipLayer() {
  const shown = useSyncExternalStore(subscribe, () => tip);
  const box = useRef<HTMLDivElement>(null);

  // Placed once its size is known: above the pointer, inside the window.
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || !shown) return;
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    node.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, shown.x + 14)) + 'px';
    node.style.top = (shown.y - h - 14 >= 8 ? shown.y - h - 14 : shown.y + 18) + 'px';
  }, [shown]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest('[data-tips]'))) hideTip();
    };
    document.addEventListener('pointerdown', down);
    window.addEventListener('scroll', hideTip, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('scroll', hideTip, { capture: true });
    };
  }, []);

  return createPortal(
    <div className="tip" role="tooltip" hidden={!shown} ref={box}>
      {shown?.text}
    </div>,
    document.body,
  );
}
