// From a year goal on the Log's notice to that goal, open in Timeline (design/goals.md, "On the Log"). As from a ring to Stats
// (log/toStats.ts), it logs nothing: an open row closes with nothing stored, and what was answered is written first. Opening it
// is what checks it, and Back returns to the Log, to the same place.
import { today } from '../data';
import { closeRow, flushSave, getDayState } from '../log/session';
import { isOpenView, showView } from '../nav';
import { openGoal } from '../timeline/goals/open';
import { showSide } from '../timeline/side';

/** The id of a goal's card on the notice. */
export const waitingId = (id: string) => 'waiting-' + id;

let going = false;

export async function openWaiting(id: string): Promise<void> {
  if (going) return; // a second press while the first one saves would be a second step back
  going = true;
  try {
    const y = window.scrollY;
    closeRow();
    if (!(await flushSave())) return; // the Log says "Not saved", with Retry (SaveStatus.tsx)
    showSide('goals');
    await showView('timeline', { from: { day: getDayState().day ?? today(), y, goal: id } });
    if (isOpenView('timeline')) openGoal(id, { isStep: false }); // Timeline is the step already
  } finally {
    going = false;
  }
}

/** The focus back on the notice, once the Log is shown again: on the goal while it still waits, else on the line over them. */
export const focusWaiting = (id: string): void =>
  (
    document.getElementById(waitingId(id)) ??
    document.getElementById('fill-head') ??
    document.getElementById('day-eyebrow')
  )?.focus({ preventScroll: true });
