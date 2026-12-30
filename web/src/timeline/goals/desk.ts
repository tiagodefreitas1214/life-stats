// The page's own session of writing in the year goals (session.ts): on its store and its Repository, with what it does said in
// the message bar, and what it reached celebrated. The cards get it through a context, so the creator can give them one that stores
// nothing.
import { createContext, useContext, useSyncExternalStore } from 'react';
import { events, goalReading, putYearGoal, repository, setEvents, today, yearGoals } from '../../data';
import { isOpenView, showView } from '../../nav';
import { standingOf } from '../../goals/groups';
import { howManyOpen, subscribeOver } from '../../parts/over';
import { closeNotice, showNotice } from '../../shell/notice';
import { showSide } from '../side';
import { celebrations, type Celebrations } from './celebrate';
import type { OpenIt } from './GoalCard';
import { closeGoal, openedGoal, openGoal, subscribeOpened } from './open';
import { goalsSession, type GoalsSession, type GoalsState } from './session';

const find = (id: string) => yearGoals().find((g) => g.goal.id === id);

export const pageGoals: GoalsSession = goalsSession({
  today,
  find,
  repository,
  hasEvent: (id) => events.some((e) => e.goal === id),
  put: async (goal, reached) => {
    if (reached) setEvents(await repository().listEvents());
    putYearGoal(goal);
  },
  say: showNotice,
  show: async ({ goal, on }) => {
    closeNotice();
    if (!isOpenView('timeline')) await showView('timeline');
    if (openedGoal() === goal) return;
    const def = find(goal);
    const hasCard = def && (goalReading(def).group === 'active' || pageGoals.staying().has(goal));
    // Its own box is on its card, if it has one; what was written in it is changed in the goal, open.
    if (on !== null || !hasCard) return openGoal(goal);
    closeGoal();
    showSide('goals');
  },
  celebrate: {
    reached: (id, how) => pageParty.reached(id, how),
    tapped: () => pageParty.tapped(),
    calm: (id) => pageParty.calm(id),
  },
});

/** The page's celebrations, in whatever section the user is. */
export const pageParty: Celebrations = celebrations({
  isReached: (id) => {
    const goal = find(id);
    return goal !== undefined && standingOf(goal, today()).group === 'reached';
  },
  isBusy: (id) => pageGoals.get().open !== null || howManyOpen() > (openedGoal() === id ? 1 : 0),
  makeRoom: async (id) => {
    if (openedGoal() === id) await closeGoal();
  },
});
// Something that closes may have been in its way.
subscribeOver(pageParty.look);
pageGoals.subscribe(pageParty.look);

// A goal that closes, by any way, closes the box that was open in it before anything is drawn again.
subscribeOpened((was) => {
  if (was !== null && pageGoals.get().open?.goal === was) pageGoals.closeBox();
});

/** Opens a goal from its card or its line: a box that was open closes first. */
export const goToGoal: OpenIt = (id, how) => {
  pageGoals.closeBox();
  openGoal(id, how);
};

/** The session the goals around are written with. */
export const WrittenIn = createContext(pageGoals);
export const useSession = (): GoalsSession => useContext(WrittenIn);
export function useSessionState(): GoalsState {
  const session = useSession();
  return useSyncExternalStore(session.subscribe, session.get);
}
