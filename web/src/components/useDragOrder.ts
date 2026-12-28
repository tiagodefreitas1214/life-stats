// Dragging rows into order (step 5.9d), on Pointer Events, so the mouse and touch work alike; no library. A row is
// dragged by its handle (touch-action: none, so a touch drags instead of scrolling); the drag starts once the pointer
// has moved a little, so a tap does nothing. While it lasts, the row is marked `.is-dragging` and follows the pointer up and
// down, within the rows it can go among, and the place it would land is shown: `.drop-before` on the row it goes before, `.drop-end` on its group, or `.drop-after` on the last row.
// Near the top or the bottom of what scrolls, the page or a sheet, that scrolls. Releasing drops it (only when that changes
// something), and it settles from where it was let go once the new order is drawn (motion.ts); Esc, or the pointer taken
// away, puts it back. The rules are in dragOrder.ts; the keyboard has its own ways,
// Move up and Move down in a row's "⋯", or the arrow keys on the handle.
//
// The rows are found on the page by their attributes: `data-drag-row="<kind>"` with `data-id` and `data-group`, and
// the groups by `data-drag-group="<kind>"` with `data-id`. A kind with no group element drops in one group, 'all'.
import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { holdUntilDrawn, settle, SETTLING } from '../motion';
import { DRAG_START_PX, dropAt, edgeScroll, isSamePlace, type Drop, type Group, type Slot } from './dragOrder';

interface Held {
  id: string;
  pointer: number;
  x: number;
  y: number;
  /** The pointer's last height in the window, and how far below the row's top it took hold of it. */
  at: number;
  grip: number;
  started: boolean;
  drop: Drop | null;
  frame: number;
}

type OnDrop = (id: string, drop: Drop) => Promise<unknown> | void;
export type HandleProps = ReturnType<DragOrder['handle']>;

const boxOf = (el: Element) => el.getBoundingClientRect();

/** The rows and groups of `kind` as they are on screen now. */
function measure(kind: string): { slots: Slot[]; groups: Group[] } {
  const slots = [...document.querySelectorAll<HTMLElement>(`[data-drag-row="${kind}"]`)].map((el) => {
    const { top, bottom } = boxOf(el);
    return { id: el.dataset.id ?? '', group: el.dataset.group ?? 'all', top, bottom };
  });
  const found = [...document.querySelectorAll<HTMLElement>(`[data-drag-group="${kind}"]`)].map((el) => {
    const { top, bottom } = boxOf(el);
    return { id: el.dataset.id ?? '', top, bottom };
  });
  return { slots, groups: found.length ? found : [{ id: 'all', top: -Infinity, bottom: Infinity }] };
}

/** The element matching `selector` whose `data-id` is `id` (compared as text, so an id needs no escaping). */
const byId = (selector: string, id: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.dataset.id === id);

/** Takes away every mark a drag of `kind` put on the page. */
function unmark(kind: string) {
  for (const cls of ['is-dragging', 'drop-before', 'drop-end', 'drop-after']) {
    for (const el of document.querySelectorAll(`[data-drag-row="${kind}"].${cls}, [data-drag-group="${kind}"].${cls}`))
      el.classList.remove(cls);
  }
}

/** Shows where `drop` lands, and which row is held. */
function mark(kind: string, held: string, drop: Drop | null) {
  unmark(kind);
  const row = (id: string) => byId(`[data-drag-row="${kind}"]`, id);
  row(held)?.classList.add('is-dragging');
  if (!drop) return;
  if (drop.before) {
    row(drop.before)?.classList.add('drop-before');
    return;
  }
  // At the end: of its group, or, for rows in no group element, after the last row.
  const group = byId(`[data-drag-group="${kind}"]`, drop.group);
  if (group) group.classList.add('drop-end');
  else [...document.querySelectorAll(`[data-drag-row="${kind}"]`)].at(-1)?.classList.add('drop-after');
}

/** How far from its place in the list a row is drawn. */
const pulled = (row: HTMLElement) => parseFloat(row.style.translate?.split(' ')[1] ?? '') || 0;
const pull = (row: HTMLElement, by: number) => {
  row.style.translate = by ? `0 ${by.toFixed(1)}px` : '';
};

/** One kind of row's drags: at most one at a time, from a handle's pointer going down to it coming up. */
class DragOrder {
  private held: Held | null = null;
  constructor(
    private readonly kind: string,
    public onDrop: OnDrop,
  ) {}

  /** Ends the drag: dropped where it is shown (`commit`), or put back. */
  end(commit: boolean) {
    const h = this.held;
    if (!h) return;
    this.held = null;
    cancelAnimationFrame(h.frame);
    unmark(this.kind);
    if (!h.started) return;
    const row = this.row(h.id);
    if (row) {
      row.classList.add(SETTLING);
      holdUntilDrawn(row, () => {
        row.classList.remove(SETTLING);
        pull(row, 0);
      });
    }
    const drop = commit && h.drop && !isSamePlace(h.drop, measure(this.kind).slots, h.id) ? h.drop : null;
    // Whatever becomes of it, a move refused too, the row ends in a place of its own.
    if (drop) void Promise.resolve(this.onDrop(h.id, drop)).finally(settle);
    else settle();
  }

  private row = (id: string) => byId(`[data-drag-row="${this.kind}"]`, id);

  private follow(h: Held) {
    const { slots, groups } = measure(this.kind);
    h.drop = dropAt(h.at, slots, groups, h.id);
    mark(this.kind, h.id, h.drop);
    this.carry(h, slots, groups);
  }

  /** The row goes where the pointer is, never past the first or the last place it could be dropped. */
  private carry(h: Held, slots: Slot[], groups: Group[]) {
    const row = this.row(h.id);
    if (!row) return;
    const { top, bottom } = boxOf(row);
    const own = top - pulled(row);
    const others = slots.filter((s) => s.id !== h.id);
    const ends = groups.every((g) => Number.isFinite(g.top)) ? groups : others;
    const first = Math.min(own, ...ends.map((b) => b.top));
    const last = Math.max(own + bottom - top, ...ends.map((b) => b.bottom)) - (bottom - top);
    pull(row, Math.min(Math.max(h.at - h.grip, first), last) - own);
  }

  /** Each frame while dragging: scroll near the edges, and follow what moves under the pointer. */
  private tick = () => {
    const h = this.held;
    if (!h?.started) return;
    const sheet = byId(`[data-drag-row="${this.kind}"]`, h.id)?.closest('.sheet-body');
    const { top, height } = sheet ? boxOf(sheet) : { top: 0, height: window.innerHeight };
    const step = edgeScroll(h.at - top, height);
    if (step) {
      (sheet ?? window).scrollBy(0, step);
      this.follow(h);
    }
    h.frame = requestAnimationFrame(this.tick);
  };

  /** Esc puts the row back, and so does leaving the window. Returns how to stop listening. */
  listen(): () => void {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !this.held?.started) return;
      e.preventDefault();
      e.stopPropagation();
      this.end(false);
    };
    const away = () => this.end(false);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', away);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', away);
      this.end(false);
    };
  }

  /** The props of the handle of row `id`. */
  handle(id: string) {
    return {
      'data-drag-handle': this.kind,
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.button !== 0 || this.held) return;
        e.preventDefault(); // no text selected, no focus moved
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const at = e.clientY;
        const row = this.row(id);
        const grip = row ? at - boxOf(row).top : 0;
        this.held = { id, pointer: e.pointerId, x: e.clientX, y: at, at, grip, started: false, drop: null, frame: 0 };
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const h = this.held;
        if (!h || e.pointerId !== h.pointer) return;
        h.at = e.clientY;
        if (!h.started) {
          if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < DRAG_START_PX) return;
          h.started = true;
          h.frame = requestAnimationFrame(this.tick);
        }
        this.follow(h);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        if (this.held?.pointer === e.pointerId) this.end(true);
      },
      // The handle taken away (its row drawn again elsewhere) or the touch taken over: put back.
      onPointerCancel: () => this.end(false),
      onLostPointerCapture: () => this.end(false),
    };
  }
}

/**
 * The props for the handles of rows of `kind`: `handle(id)`. `onDrop(id, drop)` is called once a row is released
 * somewhere new, worked out from the page as it is then; the row stays where it was let go until the new order is drawn,
 * or what `onDrop` returned is over.
 */
export function useDragOrder(kind: string, onDrop: OnDrop): (id: string) => HandleProps {
  const [drag] = useState(() => new DragOrder(kind, onDrop));
  useEffect(() => {
    drag.onDrop = onDrop;
  });
  useEffect(() => drag.listen(), [drag]);
  return (id: string) => drag.handle(id);
}
