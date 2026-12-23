// Which pair the correlation panel explains, and whether it compares the same day or the next: a small store, kept
// in the address ("pair=<id>,<id>&lag=1"). Apart from the Stats place, so picking a pair redraws only the panel.
import { flushSync } from 'react-dom';
import { isMetric } from '../data';
import type { Place } from '../shell/hash';
import { scrollToView } from '../util';

interface CorrSelection {
  /** The pair picked in the grid or the findings; null: the clearest one is shown. */
  pair: [string, string] | null;
  /** 0: the same day; 1: each metric against another one the next day. */
  lag: 0 | 1;
}

let selection: CorrSelection = { pair: null, lag: 0 };
const listeners = new Set<() => void>();

export function subscribeCorr(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const getCorr = () => selection;

function update(next: CorrSelection) {
  selection = next;
  for (const listener of listeners) listener();
}

/** Pick up the pair and the lag from the address. */
export function startCorr(at: Place) {
  const keys = at.pair ? at.pair.split(',') : [];
  const pair = keys.length === 2 && keys.every(isMetric) ? (keys as [string, string]) : null;
  update({ pair, lag: at.lag === '1' ? 1 : 0 });
}

/** Explain the pair of these two metrics, by id. */
export const pickPair = (a: string, b: string) => update({ ...selection, pair: [a, b] });
export const chooseLag = (lag: 0 | 1) => update({ ...selection, lag });

/** Explain one pair from elsewhere on the page (the compare chart): on the same day, drawn, then brought into view. */
export function openPair(a: string, b: string) {
  flushSync(() => update({ pair: [a, b], lag: 0 }));
  const detail = document.getElementById('corr-detail');
  if (detail) scrollToView(detail);
}

/** A metric deleted while the page is open: a pair it was in is no longer picked. */
export function forgetPairMetric(id: string) {
  if (selection.pair?.includes(id)) update({ ...selection, pair: null });
}

/** The pair and the lag for the address; a pair whose metric is gone is left out. */
export const corrHashParts = (): string[] =>
  (selection.pair?.every(isMetric) ? ['pair=' + selection.pair.join(',')] : []).concat(selection.lag ? ['lag=1'] : []);
