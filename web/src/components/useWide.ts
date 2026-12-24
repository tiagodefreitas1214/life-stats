// Whether there is room for two columns side by side: a laptop, or a tablet on its side. One place for the width, so
// what a screen draws in two and what the header holds change together.
import { useSyncExternalStore } from 'react';

const WIDE = '(min-width: 1000px)';
/** Null where the browser can't say (a test without it): one column. */
const query = () => (typeof matchMedia === 'function' ? matchMedia(WIDE) : null);

function subscribe(listener: () => void): () => void {
  const wide = query();
  wide?.addEventListener?.('change', listener);
  return () => wide?.removeEventListener?.('change', listener);
}

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => query()?.matches ?? false);
