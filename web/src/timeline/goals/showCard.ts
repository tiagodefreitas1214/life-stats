// Where a goal is on its side, as a card or a line of its group, and how it is brought into view.
import { scrollToView } from '../../util';

export const cardId = (id: string) => 'goal-' + id;

/**
 * Brings a goal into view, with the focus on it: once it is drawn. With `block` 'nearest', one that is already in view stays
 * where it is. One behind "See all", or folded, isn't there.
 */
export function showGoalCard(id: string, block: ScrollLogicalPosition = 'center') {
  requestAnimationFrame(() => {
    const card = document.getElementById(cardId(id));
    if (!card) return;
    card.focus({ preventScroll: true });
    scrollToView(card, block);
  });
}
