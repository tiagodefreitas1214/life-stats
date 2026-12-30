// Says for a sheet, a question or the creator that it is open over the page, for as long as it is drawn (over.ts).
import { useEffect, useRef } from 'react';
import { openedOver } from './over';

/**
 * `close` is its Escape: the browser's Back does the same. `enabled` false: something else says it. `step`: it is a step of
 * its own in the browser's history now, and Back leaves it by itself.
 */
export function useOver(close: () => void, { question = false, enabled = true, step = false } = {}) {
  const now = useRef({ close, step });
  useEffect(() => {
    now.current = { close, step };
  });
  useEffect(() => {
    if (enabled) return openedOver({ question, close: () => now.current.close(), isStep: () => now.current.step });
  }, [question, enabled]);
}
