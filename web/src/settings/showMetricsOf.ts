// From a category's menu on the Log to where its metrics are put in order: Settings, on that category.
import type { CategoryWithSlot } from '../data';
import { focusMenu } from '../parts/Menu';
import { scrollToView } from '../util';
import { goToScreen } from './screens';

export async function showMetricsOf(cat: CategoryWithSlot): Promise<void> {
  await goToScreen('metrics');
  const head = document.getElementById('set-cat-' + cat.key);
  const card = head?.closest<HTMLElement>('.set-cat');
  if (!card) return;
  scrollToView(card);
  // Its first metric's menu, where Move down is; with fewer than two there is nothing to put in order but the category.
  const rows = card.querySelectorAll('li');
  focusMenu(rows.length > 1 ? rows[0]! : head);
}
