// Which pair the correlation panel explains, whether it compares the same day or the next, and whose links it lists: a
// small store. The first two are kept in the address ("pair=<id>,<id>&lag=1"). Apart from the Stats place, so picking a
// pair redraws only the panel.
import { flushSync } from 'react-dom';
import { isMetric } from '../data';
import type { Place } from '../shell/hash';
import { scrollToView } from '../util';

interface CorrSelection {
  /** The pair picked, in its order; null: the clearest one is shown. */
  pair: [string, string] | null;
  /** 0: the same day; 1: each metric against another one the next day. */
  lag: 0 | 1;
  /** Only the links of this metric are listed; null: the strongest of all. */
  only: string | null;
}

let selection: CorrSelection = { pair: null, lag: 0, only: null };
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
  update({ pair, lag: at.lag === '1' ? 1 : 0, only: null });
}

/** Explain the pair of these two metrics, by id. */
export const pickPair = (a: string, b: string) => update({ ...selection, pair: [a, b] });
export const chooseLag = (lag: 0 | 1) => update({ ...selection, lag });
/** List only the links of one metric, by id, or of all of them again; the pair explained stays. */
export const chooseOnly = (only: string | null) => update({ ...selection, only });

/** Explain one pair from elsewhere on the page (the compare chart): on the same day, drawn, then brought into view. */
export function openPair(a: string, b: string) {
  flushSync(() => update({ ...selection, pair: [a, b], lag: 0 }));
  const detail = document.getElementById('corr-pair');
  if (detail) scrollToView(detail);
}

/** A metric deleted while the page is open: a pair it was in is no longer picked, nor are its links listed. */
export function forgetPairMetric(id: string) {
  const { pair, only } = selection;
  if (pair?.includes(id) || only === id)
    update({ ...selection, pair: pair?.includes(id) ? null : pair, only: only === id ? null : only });
}

/** The pair and the lag for the address; a pair whose metric is gone is left out. */
export const corrHashParts = (): string[] =>
  (selection.pair?.every(isMetric) ? ['pair=' + selection.pair.join(',')] : []).concat(selection.lag ? ['lag=1'] : []);
