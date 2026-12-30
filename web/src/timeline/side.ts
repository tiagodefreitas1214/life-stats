// Which side of Timeline is open, the events or the year goals. It is in the address ("#timeline&side=goals"), so a reload
// comes back to it, and it stays while another section is open. Changing it is not a step for Back
// (docs/specs/design/goals.md, "The section"). No DOM but the address.
import { useSyncExternalStore } from 'react';
import { saveHash } from '../nav';
import type { Place } from '../shell/hash';

/** The two sides, in the order of their switch. */
export const SIDES = ['events', 'goals'] as const;
export type Side = (typeof SIDES)[number];

let side: Side = 'events';
const listeners = new Set<() => void>();

function show(next: Side) {
  if (side === next) return;
  side = next;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useSide = (): Side => useSyncExternalStore(subscribe, () => side);

/** The side an address asks for, as the page starts and when Back or Forward goes to it. */
export const startTimeline = (at: Place) => show(at.side === 'goals' ? 'goals' : 'events');

/** The other side, from its switch. */
export function showSide(next: Side) {
  show(next);
  saveHash();
}

/** Its part of the address: none for the events, which it opens on. */
export const timelineHashParts = (): string[] => (side === 'goals' ? ['side=goals'] : []);
