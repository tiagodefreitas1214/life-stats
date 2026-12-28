// Which screen of Settings is open: its first page, or what one of its lines opens. It is in the address
// ("#settings&screen=metrics"), so a reload comes back to it. A line pressed is a step in the browser's history, and Back
// returns to the first page, at the line it left. No DOM but the address.
import { useSyncExternalStore } from 'react';
import { saveHash, showView, stepBack } from '../nav';
import { hashFor, type Place } from '../shell/hash';

/** What the lines of the first page open, in their order. */
export const SCREENS = ['metrics', 'lists', 'paused', 'archived', 'deleted', 'export', 'import'] as const;
export type Screen = (typeof SCREENS)[number];
const isScreen = (s: string | undefined): s is Screen => (SCREENS as readonly string[]).includes(s ?? '');

/** The state of a history entry that the first page is behind of. */
const FROM_FIRST = { settings: true };
const isFromFirst = (state: unknown) => (state as { settings?: unknown } | null)?.settings === true;

let screen: Screen | null = null;
/** How far down the first page was when one of its lines was pressed. */
let leftAt = 0;
const listeners = new Set<() => void>();

function show(next: Screen | null) {
  if (screen === next) return;
  screen = next;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** The open screen; null for the first page. */
export const useScreen = (): Screen | null => useSyncExternalStore(subscribe, () => screen);
export const firstPageAt = () => leftAt;

/** The screen an address asks for, as the page starts and when Back or Forward goes to it. */
export const startSettings = (at: Place) => show(isScreen(at.screen) ? at.screen : null);

/** Its part of the address. */
export const settingsHashParts = (): string[] => (screen ? ['screen=' + screen] : []);

/** A line of the first page was pressed. */
export function openScreen(to: Screen) {
  leftAt = window.scrollY;
  history.pushState(FROM_FIRST, '', hashFor('settings', ['screen=' + to]));
  show(to);
}

/**
 * Back to the first page: the browser's own Back when that is where it leads, so Forward works too. False when it is the
 * first page that is open.
 */
export function closeScreen(): boolean {
  if (screen === null) return false;
  // Shown at once, not once the browser has gone back: a second press in between would go back twice.
  const step = isFromFirst(history.state);
  if (!step) leftAt = 0;
  show(null);
  if (step) stepBack();
  else saveHash();
  return true;
}

/** A screen of Settings from another section, with the page there once this ends. */
export async function goToScreen(to: Screen): Promise<void> {
  show(to);
  await showView('settings');
}
