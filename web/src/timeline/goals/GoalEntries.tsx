// "What you wrote", in the goal, open (docs/specs/design/goals.md, "The goal, open"): the latest first, each with its day, its
// note and its amount. A press on one opens it in place, in the same box it was written with, to change it or delete it.
import { useEffect, useRef } from 'react';
import { isWritable } from '../../goals/box';
import { entriesOf } from '../../goals/done';
import { CARD } from '../../goals/numbers';
import { t } from '../../i18n';
import type { Day } from '../../model/types';
import type { YearGoal } from '../../repository/types';
import { GoalBox } from './GoalBox';
import { amountText } from './amounts';
import { useSession } from './desk';
import { shortDay, signed } from './say';
import type { OpenBox } from './session';
import { useOpenBox } from './useOpenBox';

/** Something written in a goal, in words. */
export interface Written {
  id: string;
  day: Day;
  note: string;
  /** Null for "I did it", which has only its words. */
  amount: string | null;
}

/** All that was written in a goal, the latest first; of one that is done or not, that it was done. */
export function writtenIn(def: YearGoal): Written[] {
  const { goal } = def;
  if (goal.kind === 'once')
    return goal.done_on ? [{ id: goal.id, day: goal.done_on, note: goal.done_words ?? goal.name, amount: null }] : [];
  const said = (n: number) => (goal.kind === 'sum' ? signed(goal, n) : amountText(goal, n));
  return entriesOf(def)
    .map((e): Written => ({ id: e.id, day: e.day, note: e.note, amount: said(e.amount) }))
    .reverse();
}

interface GoalEntriesProps {
  goal: YearGoal;
  today: Day;
  /** The box that is open in this goal. */
  open: OpenBox | null;
  written: readonly Written[];
}

export function GoalEntries({ goal, today, open, written }: GoalEntriesProps) {
  const list = useRef<HTMLUListElement>(null);
  // One that is deleted takes the focus with it: the list has it then.
  useEffect(() => {
    const now = document.activeElement;
    if (list.current?.closest('dialog[open]') && (!now || now === document.body)) list.current.focus();
  }, [written.length]);
  const canWrite = isWritable(goal, today);
  return (
    <ul className="goal-list" ref={list} tabIndex={-1} aria-label={t('yearGoals.wrote')}>
      {written.map((w) => (
        <Entry
          key={w.id}
          goal={goal}
          today={today}
          open={open?.on === w.id ? open : null}
          written={w}
          canWrite={canWrite}
        />
      ))}
    </ul>
  );
}

interface EntryProps {
  goal: YearGoal;
  today: Day;
  open: OpenBox | null;
  written: Written;
  canWrite: boolean;
}

function Entry({ goal, today, open, written: { id, day, note, amount }, canWrite }: EntryProps) {
  const root = useRef<HTMLLIElement>(null);
  const { openBox, closeBox, saveBox } = useSession();
  const keys = useOpenBox(root, open !== null);
  const when = shortDay(day, today);
  const words = (
    <>
      <span className="goal-entryday">{when}</span>
      <span data-user-text>{note}</span>
      {amount === null ? null : <b>{amount}</b>}
    </>
  );
  if (!canWrite) return <li className="goal-entry">{words}</li>;
  const label =
    amount === null || !note
      ? t('yearGoals.rowOf', { day: when, n: amount ?? note })
      : t('yearGoals.rowNoted', { day: when, note, n: amount });
  return (
    <li ref={root} tabIndex={-1} onKeyDown={keys}>
      <button
        type="button"
        className="goal-entry"
        data-opens
        aria-expanded={open !== null}
        aria-label={label}
        onClick={() => (open ? closeBox() : openBox(goal.goal.id, id))}
      >
        {words}
      </button>
      {open ? <GoalBox goal={goal} open={open} today={today} onDone={() => void saveBox()} /> : null}
    </li>
  );
}

/** The last ones, and how many there are in all; null when they are all in view. */
export const lastOf = (written: readonly Written[]): { last: readonly Written[]; all: number | null } => ({
  last: written.slice(0, CARD.entries),
  all: written.length > CARD.entries ? written.length : null,
});
