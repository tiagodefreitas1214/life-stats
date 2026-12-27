// Says for a sheet, a question or the creator that it is open over the page, for as long as it is drawn (over.ts).
import { useEffect, useRef } from 'react';
import { openedOver } from './over';

/** `close` is its Escape: the browser's Back does the same. `enabled` false: something else says it. */
export function useOver(close: () => void, { question = false, enabled = true } = {}) {
  const now = useRef(close);
  useEffect(() => {
    now.current = close;
  });
  useEffect(() => {
    if (enabled) return openedOver({ question, close: () => now.current() });
  }, [question, enabled]);
}
