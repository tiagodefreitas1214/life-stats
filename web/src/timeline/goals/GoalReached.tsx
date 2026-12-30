// The celebration of a year goal just reached (docs/specs/design/goals.md, "A reached goal"), drawn once by App, over whatever
// section is open: its icon, its name or the words of "I did it", how it went, and its event on the Timeline, if it has one.
// When it comes is celebrate.ts.
import { useSyncExternalStore } from 'react';
import { events, goalReading, today as todayNow, yearGoals } from '../../data';
import { t, useLanguage } from '../../i18n';
import { UiIcon } from '../../icons/UiIcon';
import { Button } from '../../parts/Button';
import { Celebration } from '../../parts/Celebration';
import { useStore } from '../../useStore';
import { isOpenView } from '../../nav';
import { goToEvent } from '../toEvent';
import { pageParty } from './desk';
import { GoalSign } from './GoalCard';
import { feat, fullDay, goesOnSaid } from './say';
import { showGoalCard } from './showCard';
import { lookOf } from './shown';

/** The focus on the goal's card or line, in view, once the sheet is gone: unless what had it before is there to take it back. */
const backToCard = (id: string) =>
  setTimeout(() => {
    const now = document.activeElement;
    if (isOpenView('timeline') && (!now || now === document.body)) showGoalCard(id, 'nearest');
  });

export function GoalReached() {
  useLanguage();
  useStore();
  const id = useSyncExternalStore(pageParty.subscribe, pageParty.get);
  const goal = yearGoals().find((g) => g.goal.id === id);
  if (id === null || !goal) return null;
  const today = todayNow();
  const reading = goalReading(goal, today);
  const { name, icon, done_words } = goal.goal;
  const event = events.find((e) => e.goal === id);
  const close = () => {
    pageParty.close();
    backToCard(id);
  };
  return (
    <Celebration
      key={id}
      what={t('timeline.goalReached')}
      sign="trophy"
      name={done_words ?? name}
      icon={<GoalSign icon={icon} />}
      color={lookOf(goal).color}
      line={feat(goal, reading, today)}
      after={goesOnSaid(goal, reading, today)}
      done={t('yearGoals.party.great')}
      onClose={close}
    >
      {event ? (
        <div className="party-where">
          <UiIcon name="milestone" />
          <span>
            {event.day === today
              ? t('yearGoals.party.isToday')
              : t('yearGoals.party.isOn', { day: fullDay(event.day, today) })}
          </span>
          <Button
            kind="text"
            aria-label={t('goalEdit.act.see_event')}
            onClick={() => {
              pageParty.close();
              void goToEvent(event.id);
            }}
          >
            {t('yearGoals.party.see')}
          </Button>
        </div>
      ) : null}
    </Celebration>
  );
}
