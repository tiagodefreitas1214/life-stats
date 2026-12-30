// Going to an event from somewhere else: from the menu of the goal it says was reached. Timeline opens on its events, shows every
// one of them if the search or the tags would hide it, and brings it into view with the focus on it. No DOM.
import { useSyncExternalStore } from 'react';
import { isOpenView, showView } from '../nav';
import { showSide } from './side';

let asked: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function ask(id: string | null) {
  asked = id;
  for (const listener of listeners) listener();
}

export async function goToEvent(id: string): Promise<void> {
  if (!isOpenView('timeline')) await showView('timeline');
  showSide('events');
  ask(id);
}

/** The event Timeline was asked to show; `shown` once it is on its way into view. */
export const useAskedEvent = (): string | null => useSyncExternalStore(subscribe, () => asked);
export const shown = (): void => ask(null);
