// Which of a year goal's dialogs is open over Timeline, the card that edits it, its History, more time or doing it again: one at
// a time, and never over the goal, open, which closes first (acts.ts). No DOM.
import { useSyncExternalStore } from 'react';
import { repository } from '../../../data';
import type { YearGoalChange } from '../../../repository/types';

export interface GoalDialog {
  is: 'edit' | 'history' | 'more_time' | 'again';
  goal: string;
  /** Its History's entries, newest first. */
  changes: YearGoalChange[];
  /** Counts them, so each one starts anew. */
  count: number;
}

let dialog: GoalDialog | null = null;
let count = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function show(next: GoalDialog | null) {
  dialog = next;
  for (const listener of listeners) listener();
}

export const useDialog = (): GoalDialog | null => useSyncExternalStore(subscribe, () => dialog);

export async function openDialog(is: GoalDialog['is'], goal: string): Promise<void> {
  const changes = is === 'history' ? await repository().getYearGoalHistory(goal) : [];
  show({ is, goal, changes, count: ++count });
}

/** The entries read again, once one of them was undone. */
export async function refreshHistory(): Promise<void> {
  const { goal } = dialog!;
  const changes = await repository().getYearGoalHistory(goal);
  if (dialog?.goal === goal) show({ ...dialog, changes });
}

export const closeDialog = () => show(null);
