// What can be done with a year goal (docs/specs/design/goals.md, "Changing a goal, and its end"), by its group: the one place that
// decides it, wherever its menu opens.
import type { Group } from './groups';

export type GoalAct = 'edit' | 'more_time' | 'again' | 'see_event' | 'history' | 'abandon' | 'take_up' | 'delete';

const ACTS: Readonly<Record<Group, readonly GoalAct[]>> = {
  active: ['edit', 'history', 'abandon'],
  out_of_time: ['edit', 'more_time', 'again', 'history', 'abandon'],
  reached: ['see_event', 'again', 'edit', 'history', 'delete'],
  abandoned: ['take_up', 'history', 'delete'],
};

/** All that a goal's menu offers, in its order. `hasEvent`: its event is on the Timeline, to go to. */
export const actsOf = (group: Group, hasEvent: boolean): readonly GoalAct[] =>
  ACTS[group].filter((act) => act !== 'see_event' || hasEvent);

/** What stands beside the menu where the goal is open, as buttons: what is done most with it. */
const NEAR: Readonly<Record<Group, readonly GoalAct[]>> = {
  active: ['edit'],
  out_of_time: ['more_time', 'edit'],
  reached: ['again', 'edit'],
  abandoned: ['take_up', 'delete'],
};
export const nearActs = (group: Group): readonly GoalAct[] => NEAR[group];

/** What ends the card that edits a goal: the rest of its menu, so that nothing is only behind a "⋯". */
export const actsUnder = (group: Group, hasEvent: boolean): readonly GoalAct[] =>
  actsOf(group, hasEvent).filter((act) => act !== 'edit' && !NEAR[group].includes(act));

/** The buttons on the line of a goal that is out of time, the main one first: one of yes or no asks whether it was done. */
export const actsOnLine = (isOnce: boolean): readonly (GoalAct | 'did_it')[] =>
  isOnce ? ['did_it', 'more_time'] : ['more_time', 'again'];
