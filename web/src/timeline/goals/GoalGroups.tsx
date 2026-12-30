// The goals that aren't active, each group in one card (docs/specs/design/goals.md, "The section"): out of time, a line for
// each; reached, the last three by year and the rest behind "See all"; abandoned, folded to one line.
import { useId, useState, type ReactNode } from 'react';
import { CardBoundary } from '../../components/CardBoundary';
import { goalReading } from '../../data';
import type { Group } from '../../goals/groups';
import { CARD } from '../../goals/numbers';
import { t } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import type { UiIconName } from '../../icons/interface';
import type { Day } from '../../model/types';
import { Button } from '../../parts/Button';
import type { YearGoal } from '../../repository/types';
import { shortDate } from '../../util';
import { goToGoal } from './desk';
import { GoalMenu, LineButtons } from './edit/GoalMenu';
import { GoalIcon, GoalName } from './GoalCard';
import { endSaid } from './say';
import { cardId } from './showCard';
import { lookOf } from './shown';

const ICONS: Record<Exclude<Group, 'active'>, UiIconName> = {
  out_of_time: 'hourglass',
  reached: 'trophy',
  abandoned: 'circle-pause',
};

interface GroupProps {
  goals: readonly YearGoal[];
  today: Day;
}

/** What is over a group: its sign, its name and how many. */
const Head = ({ group, count }: { group: Exclude<Group, 'active'>; count: ReactNode }) => (
  <>
    <UiIcon name={ICONS[group]} />
    <h3>{t('yearGoals.group.' + group)}</h3>
    <span className="hint">{count}</span>
  </>
);

/** A goal in a line: its icon, its name, and how it ended. */
function GoalLine({ goal, today, day, children }: { goal: YearGoal; today: Day; day?: string; children?: ReactNode }) {
  const { id, name, icon } = goal.goal;
  const said = endSaid(goal, goalReading(goal), today);
  return (
    <li className="goal-row" id={cardId(id)} data-moves={cardId(id)} tabIndex={-1}>
      <CardBoundary name="goal">
        <GoalIcon icon={icon} color={lookOf(goal).color} />
        <div className="goal-names">
          <span className="goal-name">
            <GoalName id={id} name={name} onOpen={goToGoal} />
          </span>
          {said ? (
            // The words of "I did it" are the user's.
            <span className="hint" data-user-text={said === goal.goal.done_words ? true : undefined}>
              {said}
            </span>
          ) : null}
        </div>
        {day ? <span className="hint goal-day">{day}</span> : null}
        <GoalMenu goal={goal} />
        {children}
      </CardBoundary>
    </li>
  );
}

export function OutOfTime({ goals, today }: GroupProps) {
  return (
    <section className="goal-group surface">
      <div className="goal-grouphead">
        <Head group="out_of_time" count={goals.length} />
      </div>
      <ul className="goal-rows">
        {goals.map((goal) => (
          <GoalLine key={goal.goal.id} goal={goal} today={today}>
            <div className="goal-nexts">
              <LineButtons goal={goal} />
            </div>
          </GoalLine>
        ))}
      </ul>
    </section>
  );
}

export function Reached({ goals, today }: GroupProps) {
  const [all, setAll] = useState(false);
  const list = useId();
  const more = goals.length > CARD.reached;
  const inView = all ? goals : goals.slice(0, CARD.reached);
  const yearOf = (goal: YearGoal) => goalReading(goal).day!.slice(0, 4);
  const years = [...new Set(inView.map(yearOf))];
  return (
    <section className="goal-group is-reached surface">
      <div className="goal-grouphead">
        <Head group="reached" count={t('yearGoals.inAll', { count: goals.length })} />
      </div>
      <div id={list} className="goal-years">
        {years.map((year) => (
          <div key={year}>
            <h4 className="goal-year">
              {year}{' '}
              <span className="hint">
                {t('yearGoals.count', { count: goals.filter((g) => yearOf(g) === year).length })}
              </span>
            </h4>
            <ul className="goal-path">
              {inView
                .filter((goal) => yearOf(goal) === year)
                .map((goal) => (
                  <GoalLine key={goal.goal.id} goal={goal} today={today} day={shortDate(goalReading(goal).day!)} />
                ))}
            </ul>
          </div>
        ))}
      </div>
      {more ? (
        <Button kind="text" className="goal-more" aria-expanded={all} aria-controls={list} onClick={() => setAll(!all)}>
          {t(all ? 'yearGoals.seeFewer' : 'yearGoals.seeAll', { count: goals.length })}
          <UiIcon name="chevron-down" />
        </Button>
      ) : null}
    </section>
  );
}

export function Abandoned({ goals, today }: GroupProps) {
  const [open, setOpen] = useState(false);
  const list = useId();
  return (
    <section className="goal-group surface">
      <button
        type="button"
        className="goal-grouphead"
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen(!open)}
      >
        <Head group="abandoned" count={goals.length} />
        <UiIcon name="chevron-down" className="goal-chevron" />
      </button>
      <ul id={list} className="goal-rows" hidden={!open}>
        {open ? goals.map((goal) => <GoalLine key={goal.goal.id} goal={goal} today={today} />) : null}
      </ul>
    </section>
  );
}
