// Where the Log was when a ring opened Stats (design/log.md, "From the ring to Stats"), or its notice a year goal
// (design/goals.md, "On the Log"): kept in the browser's own history entry, so Back returns there, also after a reload. No DOM: App.tsx writes it and comes back to it.
import type { Day } from '../model/types';

export type LogPlace = {
  /** The day that was open. */
  day: Day;
  /** How far down the page was, in px. */
  y: number;
} & Pressed;
/** What was pressed, which takes the focus again: the ring of a metric, or a goal that waited to be checked. */
type Pressed = { metric: string } | { goal: string };

/** The state of a history entry that holds a place. */
export const stateOf = (log: LogPlace) => ({ log });

/** The place a history entry holds, or null: any other state, or one from another version of the page. */
export function placeIn(state: unknown): LogPlace | null {
  const log = (state as { log?: Partial<Record<'day' | 'y' | 'metric' | 'goal', unknown>> } | null)?.log;
  if (typeof log !== 'object' || log === null) return null;
  const { day, y, metric, goal } = log;
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof y !== 'number') return null;
  if (typeof metric === 'string') return { day, y, metric };
  return typeof goal === 'string' ? { day, y, goal } : null;
}
