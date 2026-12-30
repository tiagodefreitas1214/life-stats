// "Give it more time" (docs/specs/design/goals.md, "Changing a goal, and its end"): a small sheet with the new last day of a goal
// that is out of time, the days most would choose one press away, and what it keeps. What may be chosen is the Repository's to
// say, on the planner it saves with.
import { useId, useState } from 'react';
import { goalReading, repository, today as todayOf } from '../../../data';
import { issueText, problemOf } from '../../../editor/say';
import { newLastDays, type LastDay } from '../../../goals/making';
import { t } from '../../../i18n';
import type { Day } from '../../../model/types';
import { Button } from '../../../parts/Button';
import { Chip } from '../../../parts/choices';
import { DateBox } from '../../../parts/DateField';
import { isDay } from '../../../parts/readDate';
import { Sheet } from '../../../parts/Sheet';
import type { YearGoal } from '../../../repository/types';
import { YearGoalRefused } from '../../../repository/yearGoals';
import { planMoreTime } from '../../../repository/yearGoalEnds';
import { useStore } from '../../../useStore';
import { worldOf } from '../make/form';
import { keepsSaid } from '../say';

interface MoreTimeProps {
  goal: YearGoal;
  onClose: () => void;
  /** With the goal as it is saved. */
  onGiven: (goal: YearGoal) => void;
}

export function MoreTime({ goal, onClose, onGiven }: MoreTimeProps) {
  useStore(); // the day can change while it is open
  const today = todayOf();
  const { id, name } = goal.goal;
  const form = useId();
  const field = useId();
  const [days] = useState(() => newLastDays(today));
  const [last, setLast] = useState<string>(days[0]!.day);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const keeps = keepsSaid(goal, goalReading(goal));

  const save = async () => {
    setSaving(true);
    try {
      onGiven(await repository().giveMoreTime(id, last));
    } catch (e) {
      setSaving(false);
      setFailed(problemOf(e));
    }
  };
  return (
    <Sheet
      title={t('goalEdit.act.more_time')}
      sub={
        <>
          <span data-user-text>{name}</span>
          {keeps ? ' · ' + keeps : null}
        </>
      }
      onClose={onClose}
      foot={
        <>
          <Button kind="line" className="at-start" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button kind="main" type="submit" form={form} saving={saving} disabled={!isDay(last) || last < today}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="mk-last"
        onSubmit={(e) => {
          e.preventDefault();
          if (!saving && isDay(last)) void save();
        }}
      >
        <label className="ed-label" htmlFor={field}>
          {t('goalEdit.newLast')}
        </label>
        <DateBox
          id={field}
          value={last}
          onChange={(day) => {
            setLast(day);
            setFailed('');
          }}
          today={today}
          min={today}
          toCome
          problem={failed || problemWith(goal, last, today)}
        />
        <div className="tagpick">
          {days.map((d) => (
            <Chip key={d.day} on={last === d.day} onClick={() => setLast(d.day)}>
              {wordsOf(d, today)}
            </Chip>
          ))}
        </div>
      </form>
    </Sheet>
  );
}

const wordsOf = (d: LastDay, today: Day): string => {
  if (d.is === 'months') return t('goalEdit.moreMonths', { count: d.months });
  return d.year === Number(today.slice(0, 4))
    ? t('goalEdit.endOfThisYear')
    : t('goalMaker.endOfYear', { year: d.year });
};

/** What is wrong with a day that is one: too far for a term, say. */
function problemWith(goal: YearGoal, last: string, today: Day): string | null {
  if (!isDay(last)) return null;
  try {
    planMoreTime(goal.goal.id, last, worldOf(today, goal));
    return null;
  } catch (e) {
    if (e instanceof YearGoalRefused) return issueText(e.issues[0]!);
    throw e;
  }
}
