// One floating tooltip for every chart. Hover (mouse) or tap (touch) a mark to show it; a tap elsewhere or a scroll
// hides it. A mark with data-i="n" shows the chart's n-th tip; one with data-tip="text" shows that text.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

interface Tip {
  content: ReactNode;
  /** Where the pointer is, in viewport pixels: the box goes above it, or below when there is no room. */
  x: number;
  y: number;
}

let tip: Tip | null = null;
let onHide: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(next: Tip | null) {
  tip = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Show `content` near (x, y). `hidden` is called once when the tip goes away (a chart then clears its crosshair). */
export function showTip(content: ReactNode, x: number, y: number, hidden?: () => void) {
  if (hidden) onHide = hidden;
  set({ content, x, y });
}

export function hideTip() {
  if (tip) set(null);
  const hidden = onHide;
  onHide = null;
  hidden?.();
}

/** Options for a chart's marks: the n-th tip, and what to do as the pointer moves onto a mark and off the chart. */
export interface TipOptions {
  tips?: (i: number) => ReactNode;
  onIndex?: (i: number) => void;
  onLeave?: () => void;
}

/** Find the mark under the pointer and show its tip; anything else in the box hides it. */
function handle(box: Element, target: EventTarget | null, x: number, y: number, o: TipOptions) {
  const mark = target instanceof Element ? target.closest('[data-i],[data-tip]') : null;
  if (!mark || !box.contains(mark)) {
    hideTip();
    return;
  }
  const i = mark.getAttribute('data-i');
  if (i !== null) {
    o.onIndex?.(Number(i));
    showTip(o.tips?.(Number(i)), x, y, o.onLeave);
  } else showTip(mark.getAttribute('data-tip'), x, y);
}

/** The props that give a React chart its tooltips. */
export function tipProps(o: TipOptions = {}) {
  const move = (e: ReactPointerEvent<HTMLElement>) => handle(e.currentTarget, e.target, e.clientX, e.clientY, o);
  return {
    'data-tips': '',
    onPointerMove: move,
    onPointerDown: move,
    onPointerLeave: (e: ReactPointerEvent) => {
      if (e.pointerType === 'mouse') hideTip();
    },
  };
}

/** The same for a box drawn outside React (the correlation panel until plan step 3.6.7): data-tip marks only. */
export function bindTips<T extends HTMLElement>(box: T): T {
  box.setAttribute('data-tips', '');
  const move = (e: PointerEvent) => handle(box, e.target, e.clientX, e.clientY, {});
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerdown', move);
  box.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hideTip();
  });
  return box;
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
      {shown?.content}
    </div>,
    document.body,
  );
}
