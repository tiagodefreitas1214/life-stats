// Whether the list of days to fill in is open on the Log: a small store, since Stats' line and the old address of
// Missing data open it from outside. Kept while the page is open, and never stored.
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export function setFillOpen(to: boolean) {
  open = to;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useFillOpen = (): boolean => useSyncExternalStore(subscribe, () => open);
