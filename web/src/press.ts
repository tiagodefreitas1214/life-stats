// Whose a press is where what was pressed moves away by itself (design.md, "Movement": it never takes a press). The browser
// gives a press to what is under the pointer as it is let go. While a card widens, or rows close the room of one that went,
// that can be a button that slid in there meanwhile: "Chart it" in place of "See less", or a neighbour's records. So:
// - What the pointer went down on gets the press, if it was what moved, and not the pointer.
// - A second press in the same place, while what the first one set off still moves, is of the same button: nobody can see
//   and press something else that soon.
import { isMoving } from './motion';

/** What a person presses. What has the pointer to itself while it is dragged, as a bar, isn't here. */
const CONTROLS = 'button, summary, label, input, a[href]';

interface Pressed {
  control: HTMLElement;
  /** Where it was then. */
  box: DOMRect;
}

const controlOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>(CONTROLS) : null);

/** The pointer is where `control` was, and `control` isn't there any more: it is somewhere else on the page. */
function movedAway({ control, box }: Pressed, { clientX: x, clientY: y }: MouseEvent): boolean {
  if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return false;
  const now = control.getBoundingClientRect(); // nothing, once it is out of the page or hidden
  if (!now.width || control.closest('[inert]')) return false;
  return Math.abs(now.left - box.left) > 1 || Math.abs(now.top - box.top) > 1;
}

/** Keeps every press on the page with what it was meant for, from now on; returns how to stop. */
export function keepPresses(): () => void {
  let down: Pressed | null = null;
  let last: Pressed | null = null;
  let sameMovement = false;

  const onDown = (e: PointerEvent) => {
    const control = controlOf(e);
    down = control && { control, box: control.getBoundingClientRect() };
    sameMovement = isMoving();
  };
  // Heard before anything on the page. A key's press has no place, nor has one made by code: `detail` is 0.
  const onClick = (e: MouseEvent) => {
    if (!e.detail) return;
    const meant = [sameMovement ? last : null, down].find((p) => p && movedAway(p, e));
    last = meant ?? down;
    if (!meant || meant.control.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    meant.control.focus({ preventScroll: true });
    meant.control.click();
  };
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('click', onClick, true);
  return () => {
    window.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('click', onClick, true);
  };
}
