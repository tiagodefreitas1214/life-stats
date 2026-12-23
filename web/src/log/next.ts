// "After Coffee: Journal" on the Log (step 5.12): once a metric is answered on the open day, the metrics that come
// after it and are still to answer then. A chain shows only while both ends are in use: an archived or deleted end
// hides it (the row stays, so bringing the metric back brings the chain back). It never moves the page or opens
// anything by itself: the card offers "Next: Journal", which goes there when pressed. No DOM.
import { DEFS, isArchived } from '../data';
import { cueOf, type MetricDef } from '../metrics/defs';
import { cardOf, isAnswered, shownOf, type Card, type Draft, type Shown } from './model';

/** True when a card's answer sets its chain going: a Yes, or any value of another kind. */
export const cues = (card: Card, shown: Shown): boolean =>
  card.version.type === 'bool' ? shown.value === 1 : isAnswered(shown);

/**
 * The metrics that come after `def` and are still to answer on `day`: in use that day, not answered (logged, or in
 * the draft), not skipped and not paused. In the Log's order.
 */
export function nextAfter(def: MetricDef, day: string, draft: Draft): MetricDef[] {
  if (!DEFS || isArchived(def)) return [];
  return DEFS.metrics.filter((d) => {
    if (cueOf(d) !== def.metric.id || isArchived(d)) return false;
    const card = cardOf(d, day);
    if (!card) return false;
    const r = card.reading;
    if (r.paused || r.kind === 'skipped' || r.kind === 'logged' || r.kind === 'before' || r.kind === 'later')
      return false;
    return !isAnswered(shownOf(card, draft));
  });
}
