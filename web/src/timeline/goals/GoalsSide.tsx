// The second side of Timeline: the year goals, the active ones first as cards and the rest in their groups
// (docs/specs/design/goals.md, "The section").
import { memo } from 'react';
import { CardBoundary } from '../../components/CardBoundary';
import { usePhone } from '../../components/useWide';
import { goalReading, today as todayNow, yearGoals } from '../../data';
import { goalsByGroup } from '../../goals/groups';
import { stateOf } from '../../goals/state';
import { t, useLanguage } from '../../i18n';
import { Button } from '../../parts/Button';
import { Empty } from '../../parts/surfaces';
import type { YearGoal } from '../../repository/types';
import { GoalCard } from './GoalCard';
import { Abandoned, OutOfTime, Reached } from './GoalGroups';
import { goToGoal, useSession, useSessionState } from './desk';
import { useOpened } from './open';
import { activeSaid } from './say';
import { lookOf } from './shown';

interface GoalsSideProps {
  /** The goals that the search and the tags let through. */
  shown: readonly YearGoal[];
  /** Opens the creator. */
  onNew: () => void;
  /** Something else is on screen: it stays as it was drawn. */
  skip: boolean;
}

export const GoalsSide = memo(Goals, (_, { skip }) => skip);

function Goals({ shown, onNew }: GoalsSideProps) {
  useLanguage();
  const phone = usePhone();
  const today = todayNow();
  const { open, taps } = useSessionState();
  const stays = useSession().staying();
  const inSheet = useOpened()?.id;
  if (!yearGoals().length)
    return (
      <Empty
        icon="flag"
        title={t('yearGoals.emptyTitle')}
        actions={
          <Button kind="main" icon="plus" onClick={onNew}>
            {t('goalMaker.newFirst')}
          </Button>
        }
      >
        {t('yearGoals.empty')}
      </Empty>
    );
  if (!shown.length) return <div className="empty">{t('yearGoals.noMatch')}</div>;

  const { active, out_of_time, reached, abandoned } = goalsByGroup(shown, today, stays);
  // One that was just reached is still here, but it isn't one of the active ones any more.
  const states = active
    .filter((goal) => goalReading(goal).group === 'active')
    .map((goal) => stateOf(goal, goalReading(goal), today));
  const groups = [
    out_of_time.length ? <OutOfTime key="out" goals={out_of_time} today={today} /> : null,
    reached.length ? <Reached key="reached" goals={reached} today={today} /> : null,
    abandoned.length ? <Abandoned key="abandoned" goals={abandoned} today={today} /> : null,
  ];
  // The reached ones have a column of their own on a laptop, with the other two beside them.
  const split = reached.length > 0 && out_of_time.length + abandoned.length > 0;
  return (
    <>
      {active.length ? (
        <section className="goal-active" aria-labelledby="goals-active">
          <div className="goal-heading">
            <h3 id="goals-active">{t('yearGoals.group.active')}</h3>
            <span className="hint">{activeSaid(states, phone)}</span>
          </div>
          <div className="goal-cards">
            {active.map((goal) => (
              <div key={goal.goal.id} className="goal-place">
                <CardBoundary name="goal">
                  <GoalCard
                    goal={goal}
                    today={today}
                    open={open?.goal === goal.goal.id && inSheet !== goal.goal.id ? open : null}
                    taps={taps[goal.goal.id] ?? 0}
                    onOpen={goToGoal}
                    {...lookOf(goal)}
                  />
                </CardBoundary>
              </div>
            ))}
          </div>
        </section>
      ) : shown.length === yearGoals().length ? (
        <Empty
          icon="flag"
          actions={
            <Button kind="main" icon="plus" onClick={onNew}>
              {t('goalMaker.new')}
            </Button>
          }
        >
          {t('yearGoals.noActive')}
        </Empty>
      ) : null}
      {groups.some(Boolean) ? <div className={'goal-groups' + (split ? ' is-split' : '')}>{groups}</div> : null}
    </>
  );
}
