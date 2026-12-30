// The year goals that wait to be checked, first on the Log's notice (design/goals.md, "On the Log"): a card for each, with
// what is asked, its name and how it is. A press opens the goal, which is what checks it.
import { CardBoundary } from '../components/CardBoundary';
import { goalReading } from '../data';
import type { Waiting } from '../goals/reminders';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import type { YearGoal } from '../repository/types';
import { GoalIcon } from '../timeline/goals/GoalCard';
import { waitingSaid } from '../timeline/goals/say';
import { lookOf } from '../timeline/goals/shown';
import { openWaiting, waitingId } from './toGoal';

/** A goal, and why it waits. */
export interface ToCheck {
  goal: YearGoal;
  why: Waiting['why'];
}

export const GoalsToCheck = ({ goals, today }: { goals: readonly ToCheck[]; today: Day }) => (
  <div className="fill-cards" id="missing-goals">
    {goals.map(({ goal, why }) => (
      <CardBoundary key={goal.goal.id} name="goal">
        <GoalToCheck goal={goal} why={why} today={today} />
      </CardBoundary>
    ))}
  </div>
);

function GoalToCheck({ goal, why, today }: ToCheck & { today: Day }) {
  const { id, name, icon } = goal.goal;
  const { asks, how } = waitingSaid(goal, goalReading(goal), why, today);
  return (
    <button type="button" id={waitingId(id)} className="surface fill-goal" onClick={() => void openWaiting(id)}>
      <GoalIcon icon={icon} color={lookOf(goal).color} />
      <span className="fill-goalwords">
        <span className="hint">{asks}</span> <b data-user-text>{name}</b> <span className="hint">{how}</span>
      </span>
      <UiIcon name="chevron-right" />
    </button>
  );
}
