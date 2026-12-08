// Which pair the correlation panel explains, and whether it compares the same day or the next: a small store, kept
// in the address ("pair=sleep,happiness&lag=1"). Apart from the Stats place, so picking a pair redraws only the panel.
import { flushSync } from 'react-dom';
import { isMetric } from '../data';
import type { Place } from '../shell/hash';
import type { Metric } from '../types';
import { scrollToView } from '../util';

export interface CorrSelection {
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

export const pickPair = (a: Metric, b: Metric) => update({ ...selection, pair: [a.key, b.key] });
export const chooseLag = (lag: 0 | 1) => update({ ...selection, lag });

/** Explain one pair from elsewhere on the page (the compare chart): on the same day, drawn, then brought into view. */
export function openPair(a: Metric, b: Metric) {
  flushSync(() => update({ pair: [a.key, b.key], lag: 0 }));
  const detail = document.getElementById('corr-detail');
  if (detail) scrollToView(detail);
}

/** The pair and the lag for the address. */
export const corrHashParts = (): string[] =>
  (selection.pair ? ['pair=' + selection.pair.join(',')] : []).concat(selection.lag ? ['lag=1'] : []);
