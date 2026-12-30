// The page's own session of writing in the year goals (session.ts): on its store and its Repository, with what it does said in
// the message bar. The cards get it through a context, so the creator can give them one that stores nothing.
import { createContext, useContext, useSyncExternalStore } from 'react';
import { events, putYearGoal, repository, setEvents, yearGoals } from '../../data';
import { isOpenView, showView } from '../../nav';
import { closeNotice, showNotice } from '../../shell/notice';
import { showSide } from '../side';
import { goalsSession, type GoalsSession, type GoalsState } from './session';

export const pageGoals: GoalsSession = goalsSession({
  find: (id) => yearGoals().find((g) => g.goal.id === id),
  repository,
  hasEvent: (id) => events.some((e) => e.goal === id),
  put: async (goal, reached) => {
    if (reached) setEvents(await repository().listEvents());
    putYearGoal(goal);
  },
  say: showNotice,
  show: async () => {
    closeNotice();
    if (!isOpenView('timeline')) await showView('timeline');
    showSide('goals');
  },
});

/** The session the goals around are written with. */
export const WrittenIn = createContext(pageGoals);
export const useSession = (): GoalsSession => useContext(WrittenIn);
export function useSessionState(): GoalsState {
  const session = useSession();
  return useSyncExternalStore(session.subscribe, session.get);
}
