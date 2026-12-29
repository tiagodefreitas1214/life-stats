// When a category of today's Log folds by itself (design/log.md, "What folds a category"), with no DOM: once nothing in
// it is left to answer. A metric waits for an answer when it is required, or optional with nothing to show without one;
// an optional yes or no, or a +1 that starts at 0, never holds its category open.
import type { MetricVersionRow } from '../model/types';
import { isAnswered, shownOf, type Card, type Draft } from './model';

/** Only an answer can say what the day was: it is required, or a day without one stays blank. */
export const waits = (v: Pick<MetricVersionRow, 'required' | 'when_blank'>): boolean =>
  v.required === 1 || v.when_blank === 'blank';

const answered = (c: Card, draft: Draft) => isAnswered(shownOf(c, draft));
/** Not asked for that day: skipped, or paused. A value logged on it counts all the same. */
const letGo = (c: Card) => c.reading.kind === 'skipped' || c.reading.paused;

/** "2 of 4": how many of the metrics that wait for an answer that day have one. None waiting: 0 of 0. */
export function countOf(cards: readonly Card[], draft: Draft): { done: number; total: number } {
  const asked = cards.filter((c) => waits(c.version) && (!letGo(c) || answered(c, draft)));
  return { done: asked.filter((c) => answered(c, draft)).length, total: asked.length };
}

/**
 * Nothing left to answer: every metric that waits has its answer, or is skipped or paused; where none ever waits, every
 * metric was touched. Something in it must have been answered or skipped that day, so a category paused whole, or one
 * with nothing to answer, isn't folded before the user does anything.
 */
export function isFinished(cards: readonly Card[], draft: Draft): boolean {
  const touched = (c: Card) => answered(c, draft) || c.reading.kind === 'skipped';
  if (!cards.some(touched)) return false;
  const waiting = cards.filter((c) => waits(c.version));
  return (waiting.length ? waiting : cards).every((c) => touched(c) || c.reading.paused);
}
