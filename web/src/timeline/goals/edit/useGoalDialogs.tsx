// The dialog that is open for a year goal, drawn over Timeline (open.ts), and what follows it: a goal that was changed is in the
// store and in view, whatever the search and the tags hid, and the focus goes back to the goal when what opened it is gone.
import { useEffect, type ReactNode } from 'react';
import { yearGoals } from '../../../data';
import type { GoalAct } from '../../../goals/acts';
import type { YearGoal } from '../../../repository/types';
import type { Filter } from '../../useFilter';
import { sayMade } from '../make/useGoalMaker';
import { showGoalCard } from '../showCard';
import { shownGoals } from '../shown';
import { doAct, putChanged, sayMoreTime } from './acts';
import { GoalAgain } from './GoalAgain';
import { GoalEditor } from './GoalEditor';
import { GoalHistory } from './GoalHistory';
import { MoreTime } from './MoreTime';
import { closeDialog, useDialog } from './open';

export function useGoalDialogs({ query, tags, showAll }: Filter): ReactNode {
  const dialog = useDialog();
  const goal = dialog ? yearGoals().find((g) => g.goal.id === dialog.goal) : undefined;
  const isGone = dialog !== null && !goal;
  useEffect(() => {
    if (isGone) closeDialog();
  }, [isGone]);
  if (!dialog || !goal) return null;

  const { id } = goal.goal;
  const close = () => {
    closeDialog();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) showGoalCard(id);
    });
  };
  const saved = async (now: YearGoal) => {
    await putChanged(now);
    closeDialog();
    if (!shownGoals([now], query, tags).length) showAll();
    showGoalCard(now.goal.id);
  };
  const props = { goal, onClose: close };
  switch (dialog.is) {
    case 'history':
      return <GoalHistory {...props} key={dialog.count} changes={dialog.changes} />;
    case 'more_time':
      return <MoreTime {...props} key={dialog.count} onGiven={(now) => void saved(now).then(() => sayMoreTime(now))} />;
    case 'again':
      return <GoalAgain {...props} key={dialog.count} onMade={(now) => void saved(now).then(() => sayMade(now))} />;
  }

  const act = (what: GoalAct) => {
    if (what !== 'history') closeDialog();
    void doAct(what, id);
  };
  return <GoalEditor key={dialog.count} goal={goal} onClose={close} onSaved={(now) => void saved(now)} onAct={act} />;
}
