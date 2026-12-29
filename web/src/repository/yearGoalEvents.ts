// The event a reached goal has on the Timeline (docs/specs/year-goals.md, "The event on the Timeline"): what to write for it
// after a step of its goal, and when a day begins or the database opens. No I/O.
//
// - One for each goal, whatever happens: its id comes from the goal's, so it is made once and then only hidden or brought back.
// - It is like one the user wrote. Its day follows the goal's while nobody changed it (`goal_day` keeps the one the app gave),
//   and its words are the app's until the user changes them.
// - It is there when the goal is reached and its switch is on. The switch off takes it away. A goal that stops being reached
//   doesn't, by itself: the user says whether it stays.
// - A deleted goal makes and changes no event.
import { live, type YearGoalDef } from '../goals/defs';
import { reachedOn } from '../goals/groups';
import { derivedId } from '../model/ids';
import { makeRows } from '../model/rows';
import type { EventRow, Flag, TagRow, YearGoalRow } from '../model/types';
import { planDeleteEvent, planRestoreEvent } from './events';
import type { EventChoice } from './types';
import { goalIn, recorded, refuseGoal, type GoalWrite, type YearGoalWorld } from './yearGoals';

/** The event of a goal, shown or not. */
const eventOf = (w: YearGoalWorld, goal: YearGoalRow): EventRow | undefined =>
  w.events.find((e) => e.id === derivedId('goal_reached', goal.id));

/** What the app writes in it: what the user said when it was done, or the goal's name. */
const wordsOf = (goal: YearGoalRow): string => goal.done_words ?? goal.name;

/** Whether a step takes a goal back under its number while its event is on the Timeline: then the user says if it stays. */
export function asksAboutEvent(before: YearGoalDef, next: YearGoalDef, w: YearGoalWorld): boolean {
  const { goal } = next;
  if (goal.deleted_at !== null || !goal.on_timeline || eventOf(w, goal)?.deleted_at !== null) return false;
  return reachedOn(before, w.today) !== null && reachedOn(next, w.today) === null;
}

/**
 * What to write for a goal's event after a step from `before` to `next`, with the tags the step made; with no `before`, to
 * bring it up to date. Refused when the step has to ask about it and `choice` doesn't say.
 */
export function eventWrites(
  before: YearGoalDef | null,
  next: YearGoalDef,
  w: YearGoalWorld,
  choice?: EventChoice,
  made: readonly TagRow[] = [],
): GoalWrite[] {
  const { goal } = next;
  if (goal.deleted_at !== null) return [];
  const event = eventOf(w, goal);
  const shown = event?.deleted_at === null;
  const change = (set: Partial<EventRow>): GoalWrite[] =>
    Object.keys(set).length ? [{ table: 'events', id: event!.id, set: { ...set, updated_at: w.now } }] : [];

  if (!goal.on_timeline) return shown ? change({ deleted_at: w.now }) : [];
  const day = reachedOn(next, w.today);
  if (day === null) {
    if (!before || !asksAboutEvent(before, next, w) || choice === 'keep') return [];
    if (choice !== 'remove')
      refuseGoal(goal.id, 'event', 'issue.yearGoalEvent', 'it stops being reached: say whether its event stays');
    // Words that were the app's go with it: reached again, it takes the ones of then.
    return change({ deleted_at: w.now, ...(event!.title === wordsOf(before.goal) ? { title: '' } : {}) });
  }
  if (!event) {
    const rows = makeRows(w.profileId, w.now);
    const row = rows.event(day, { kind: 'goal_reached', goal_id: goal.id, goal_day: day, title: wordsOf(goal) });
    const tag = live([...w.tags, ...made]).find((t) => t.id === goal.tag_id);
    return [
      { table: 'events', insert: row },
      ...(tag ? [{ table: 'event_tags' as const, insert: rows.eventTag(row.id, tag.id) }] : []),
    ];
  }
  const said = before && before.goal.done_words !== goal.done_words && event.title === wordsOf(before.goal);
  const title = said ? wordsOf(goal) : event.title || wordsOf(goal);
  return change({
    ...(shown ? {} : { deleted_at: null }),
    ...(event.day === event.goal_day && event.day !== day ? { day, goal_day: day } : {}),
    ...(title === event.title ? {} : { title }),
  });
}

/**
 * Every goal's event brought up to date, for one reached because a day ended or two devices came together: what to write, and
 * the goals it was for. A goal that stopped being reached leaves its event: there is nobody to ask.
 */
export function planSettle(w: YearGoalWorld): { writes: GoalWrite[]; goals: string[] } {
  const each = live(w.goals).map((g) => ({ id: g.id, writes: eventWrites(null, goalIn(w, g.id), w) }));
  const changed = each.filter((x) => x.writes.length);
  return { writes: changed.flatMap((x) => x.writes), goals: changed.map((x) => x.id) };
}

// ------------------------------------------------------------------ from the Timeline

/** An event deleted on the Timeline. A goal's turns its switch off, so it doesn't come back; what was done stays. */
export const planDeleteAnyEvent = (id: string, w: YearGoalWorld): GoalWrite[] => [
  ...planDeleteEvent(id, w, w.now),
  ...switched(id, 0, w),
];

/** The Undo of a delete: the event back, and its goal's switch on. */
export const planRestoreAnyEvent = (id: string, w: YearGoalWorld): GoalWrite[] => [
  ...planRestoreEvent(id, w, w.now),
  ...switched(id, 1, w),
];

/** The switch of an event's goal, with its entry in the goal's History; nothing for any other event. */
function switched(id: string, on_timeline: Flag, w: YearGoalWorld): GoalWrite[] {
  const goalId = w.events.find((e) => e.id === id)?.goal_id;
  if (!goalId || !w.goals.some((g) => g.id === goalId)) return [];
  const def = goalIn(w, goalId, true);
  return recorded(def, { ...def, goal: { ...def.goal, on_timeline } }, 'edit', w).writes;
}
