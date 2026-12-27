// From a category's menu on the Log to where its metrics are put in order: Settings, on that category.
import type { CategoryWithSlot } from '../data';
import { scrollToView } from '../util';
import { goToScreen } from './screens';

export async function showMetricsOf(cat: CategoryWithSlot): Promise<void> {
  await goToScreen('metrics');
  const head = document.getElementById('set-cat-' + cat.key);
  const group = head?.closest<HTMLElement>('.metriclist');
  if (!group) return;
  scrollToView(group);
  // Its first metric that can move; with one metric there is nothing to move it past, and the category has the focus.
  (
    group.querySelector<HTMLElement>('[data-move]:not(:disabled)') ??
    head?.querySelector<HTMLElement>('button:not(:disabled)')
  )?.focus({ preventScroll: true });
}
