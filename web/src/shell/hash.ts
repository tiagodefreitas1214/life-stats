// The address keeps the open tab and, on Stats, the range and charted metrics: "#stats&range=3m&metric=sleep". A
// reload or a bookmark comes back to the same place.
import { isView, type View } from './views';

export interface Place {
  view: View;
  /** The other parts, by name (range, metric, …): the Stats and correlation views read them at start. */
  [part: string]: string;
}

/** An address of Missing data, a page until its days went to a notice on the Log (R.4d): the Log, with them open. */
export const asksToFill = (hash: string): boolean => /^#missing(&|$)/.test(hash);

/** What became of a tab that is gone: the records are behind each card of Stats (R.5c). */
const MOVED: Readonly<Record<string, View>> = { records: 'stats' };

/** Where an address points. An unknown or missing tab is the Log. */
export function readHash(hash: string): Place {
  const parts = hash.replace(/^#/, '').split('&');
  const first = parts[0] ?? '';
  const place: Place = { view: isView(first) ? first : (MOVED[first] ?? 'today') };
  for (const p of parts.slice(1)) {
    const i = p.indexOf('=');
    if (i > 0) place[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1));
  }
  return place;
}

/** The address of a tab, with the parts its view adds ("range=3m", already encoded). */
export const hashFor = (view: View, parts: string[] = []) => '#' + [view, ...parts].join('&');
