// The creator of a year goal that Timeline opens, and what follows it: the goal in the store, its card in view, and a
// message with Undo, which takes the goal out again. Counted, so each one starts anew.
import { useState, type ReactNode } from 'react';
import { putYearGoal, repository, setYearGoals } from '../../../data';
import { problemOf } from '../../../editor/say';
import { t } from '../../../i18n';
import type { YearGoal } from '../../../repository/types';
import { named, showNotice } from '../../../shell/notice';
import type { Filter } from '../../useFilter';
import { showGoalCard } from '../showCard';
import { shownGoals } from '../shown';
import { GoalCreator } from './GoalCreator';

export interface GoalMaker {
  open: () => void;
  draw: () => ReactNode;
}

export function useGoalMaker({ query, tags, showAll }: Filter): GoalMaker {
  const [making, setMaking] = useState({ count: 0, open: false });
  const close = () => setMaking((was) => ({ ...was, open: false }));
  const made = (goal: YearGoal) => {
    putYearGoal(goal);
    close();
    // One that the search or the tags would hide brings every goal back.
    if (!shownGoals([goal], query, tags).length) showAll();
    showGoalCard(goal.goal.id);
    sayMade(goal);
  };
  return {
    open: () => setMaking((was) => ({ count: was.count + 1, open: true })),
    draw: () => (making.open ? <GoalCreator key={making.count} onClose={close} onMade={made} /> : null),
  };
}

/** Says that a goal was made, or done again, with Undo. */
export function sayMade({ goal: { id, name } }: YearGoal) {
  showNotice(named('goalMaker.made', name), {
    label: t('goalMaker.undoLabel', { name }),
    run: async () => {
      try {
        // The first entry of its History is that it was made.
        const [first] = (await repository().getYearGoalHistory(id)).slice(-1);
        await repository().undoYearGoalChange(first!.id);
        setYearGoals(await repository().getYearGoals());
        showNotice(named('goalMaker.unmade', name));
      } catch (e) {
        showNotice([{ text: t('lifecycle.notChanged', { message: problemOf(e) }) }]);
      }
    },
  });
}
