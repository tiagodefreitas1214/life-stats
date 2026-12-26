// Going to a metric's row on the Log: after the creator or the editor saves it, from "Next" on another row, and from
// "Recover", which opens it.
import { finePointer, scrollToView } from '../util';

/** What answers a row: the button at its end, or its number while it is open. Not its menu, whose choices are hidden. */
export const rowControl = (row: ParentNode): HTMLElement | null =>
  row.querySelector<HTMLElement>('.answer .tap-add') ?? row.querySelector<HTMLElement>('.answer :is(input, button)');

/** What takes the focus as a row opens: its bar, its number, the value chosen, or the first one. */
export const FIRST =
  '.metric-panel :is(input[type="range"], .figure input), .metric-panel [aria-pressed="true"], .metric-panel .picks button';

/** Where the focus goes on a row: open, its bar or its number, but with a finger, which would bring the keyboard up. */
const focusOf = (row: HTMLElement): HTMLElement | null =>
  (row.classList.contains('is-open') && finePointer() ? row.querySelector<HTMLElement>(FIRST) : null) ??
  rowControl(row);

/** The focus back on the ring that opened Stats, once the Log is shown again. */
export const focusRing = (id: string): void =>
  document
    .getElementById('card-' + id)
    ?.querySelector<HTMLElement>('.place')
    ?.focus({ preventScroll: true });

/**
 * Once a metric's row is drawn, scroll to it and put the focus on its control. The Log may draw it a
 * few frames later (the first metric, saved on the welcome screen, brings the tabs first), so it looks again each frame
 * for up to two seconds; a card drawn but hidden (the Log not open, an edit from Settings) is left alone.
 */
export function showCard(id: string, until = performance.now() + 2000): void {
  requestAnimationFrame(() => {
    const node = document.getElementById('card-' + id);
    if (!node) {
      if (performance.now() < until) showCard(id, until);
      return;
    }
    if (node.closest('[hidden]')) return;
    scrollToView(node, 'center');
    focusOf(node)?.focus({ preventScroll: true });
  });
}
