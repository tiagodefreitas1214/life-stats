// A year goal as its rows: the goal, what was written in it and, for a checklist, its items. Everything in this folder
// starts from one, with its deleted rows or without them.
import type { GoalEntryRow, GoalItemRow, YearGoalKind, YearGoalRow } from '../model/types';

export interface YearGoalDef {
  goal: YearGoalRow;
  /** What was done, for a sum, a value or an average. */
  entries: readonly GoalEntryRow[];
  /** What a checklist asks for. */
  items: readonly GoalItemRow[];
}

/** The kinds that are written in numbers; a checklist is ticked, and something done once has its day. */
export type NumberKind = 'sum' | 'value' | 'average';
export const isNumberKind = (kind: YearGoalKind): kind is NumberKind =>
  kind === 'sum' || kind === 'value' || kind === 'average';

/**
 * Whether only the end of the term says if it was reached: an average, and a value that counts at the end. The others
 * are reached on a day, so they may have no last day.
 */
export const isJudgedAtTheEnd = (goal: Pick<YearGoalRow, 'kind' | 'counts'>): boolean =>
  goal.kind === 'average' || (goal.kind === 'value' && goal.counts === 'end');

/** Whether `n` is at the number, or past it, the way the goal goes. A sum only goes up. */
export const meets = (goal: Pick<YearGoalRow, 'direction' | 'target'>, n: number): boolean =>
  goal.target !== null && (goal.direction === 'down' ? n <= goal.target : n >= goal.target);

/** The rows that weren't deleted. */
export const live = <T extends { deleted_at: string | null }>(rows: readonly T[]): T[] =>
  rows.filter((r) => r.deleted_at === null);
