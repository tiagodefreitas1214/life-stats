// Going to a metric's card on the Log: after the creator or the editor saves it, and from "Next" on another card.
import { scrollToView } from '../util';

/** A card's control: its value box, its buttons, its slider. Not its ⋯ menu, whose choices a closed menu hides. */
export const CARD_CONTROL = '.answer :is(input, button, select, textarea)';

/**
 * After saving a metric: once its card is drawn, scroll to it and put the focus on its control. The Log may draw it a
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
    node.querySelector<HTMLElement>(CARD_CONTROL)?.focus({ preventScroll: true });
  });
}
