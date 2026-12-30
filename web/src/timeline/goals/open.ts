// Which year goal is open, in the sheet over Timeline (docs/specs/design/goals.md, "The goal, open"). It is in the address
// ("#timeline&side=goals&goal=…"), so a reload comes back to it, and it is a step in the browser's history: Back closes it,
// and one opened from the Log's notice goes back to the Log. No DOM but the address.
import { useSyncExternalStore } from 'react';
import { hashFor, type Place } from '../../shell/hash';
import { saveHash, stepBack } from '../../nav';
import { sideHashParts } from '../side';

export interface Opened {
  id: string;
  /** Opened on what is done of its list, already moved down to it. */
  atDone: boolean;
}

/** The state of a history entry that Timeline without the goal is behind of. */
const FROM_TIMELINE = { goal: true };
const isFromTimeline = (state: unknown) => (state as { goal?: unknown } | null)?.goal === true;

let opened: Opened | null = null;
const listeners = new Set<(was: string | null) => void>();

function show(next: Opened | null) {
  if (opened?.id === next?.id) return;
  const was = opened?.id ?? null;
  opened = next;
  for (const listener of listeners) listener(was);
}
/** Be told after another goal, or none, is open, with the one that was; returns how to stop. */
export function subscribeOpened(listener: (was: string | null) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useOpened = (): Opened | null => useSyncExternalStore(subscribeOpened, () => opened);
export const openedGoal = (): string | null => opened?.id ?? null;

/** The goal an address asks for, as the page starts and when Back or Forward goes to it: none outside Timeline. */
export const startGoal = (at: Place) => show(at.view === 'timeline' && at.goal ? { id: at.goal, atDone: false } : null);

const partOf = (id: string) => 'goal=' + encodeURIComponent(id);
/** Its part of the address. */
export const goalHashParts = (): string[] => (opened ? [partOf(opened.id)] : []);

/**
 * A goal pressed on Timeline, or its "See what's done". Over another one, it takes its place; and so it does over Timeline when
 * that was opened only to show it (`isStep` false), so Back goes on to what was before.
 */
export function openGoal(id: string, { atDone = false, isStep = true } = {}) {
  if (opened?.id === id) return;
  const address = hashFor('timeline', [...sideHashParts(), partOf(id)]);
  if (opened || !isStep) history.replaceState(history.state, '', address);
  else history.pushState(FROM_TIMELINE, '', address);
  show({ id, atDone });
}

/**
 * Its ✕, or Escape: the browser's own Back when Timeline is what it leads to, so Forward works too. It ends once the browser
 * has gone back: something else that opens over the page keeps its place there.
 */
export async function closeGoal(): Promise<void> {
  if (!opened) return;
  // Shown at once, not once the browser has gone back.
  const step = isFromTimeline(history.state);
  show(null);
  if (!step) return saveHash();
  const back = new Promise((resolve) => window.addEventListener('popstate', () => setTimeout(resolve), { once: true }));
  stepBack();
  await back;
}
