// The step Date: when it ends, with the days most goals end on one press away; when it starts, today unless it is changed;
// whether it asks to be checked on the way, with the days it will; and what it takes to get there.
import { useState } from 'react';
import { FieldProblems, inputId } from '../../../editor/fields';
import { reminderDays } from '../../../goals/reminders';
import { lastDays, type LastDay } from '../../../goals/making';
import { t } from '../../../i18n';
import { UiIcon } from '../../../icons/UiIcon';
import type { Day, YearGoalReminders } from '../../../model/types';
import { Button } from '../../../parts/Button';
import { Chip } from '../../../parts/choices';
import { DateBox, DateField } from '../../../parts/DateField';
import { isDay, writeDate } from '../../../parts/readDate';
import type { YearGoal } from '../../../repository/types';
import { fmtDate } from '../../../util';
import { takesSaid } from '../say';
import { canRemind, firstOf, needsLast } from './form';
import type { StepProps } from './step';

const REMINDERS: readonly YearGoalReminders[] = ['none', 'half', 'thirds', 'quarters'];

type DateStepProps = Omit<StepProps, 'onNext'> & { isShown?: boolean };

const lastText = (d: LastDay) =>
  d.is === 'months' ? t('goalMaker.inMonths', { count: d.months }) : t('goalMaker.endOfYear', { year: d.year });

/** `isShown`: what the last day is, over it too, where the heading says something else. */
export function DateStep({ form, change, problems, today, goal, isShown }: DateStepProps) {
  const first = firstOf(form, today);
  const [changing, setChanging] = useState(form.first !== null && !isDay(form.first));
  if (problems.has('first') && !changing) setChanging(true);
  const takes = goal && takesSaid(goal, today);
  return (
    <>
      <LastDay {...{ form, change, problems, today, isShown }} label={t('goalMaker.title.3')} />
      {changing ? (
        <FirstDay {...{ form, change, problems, today }} hint={t('goalMaker.firstHint')} />
      ) : (
        <div className="mk-first">
          <UiIcon name="flag" />
          <p>
            <First day={first} today={today} />
          </p>
          <Button kind="text" aria-label={t('goalMaker.changeFirst')} onClick={() => setChanging(true)}>
            {t('goalMaker.change')}
          </Button>
        </div>
      )}
      {canRemind(form) ? <Reminders {...{ form, change, problems, today, goal }} /> : null}
      {takes ? (
        <p className="hint mk-takes">
          <Bold text={(what) => t('goalMaker.takes', { what })} bold={takes} />
        </p>
      ) : null}
    </>
  );
}

type DayProps = Pick<StepProps, 'form' | 'change' | 'problems' | 'today'>;

/** The day it ends, typed or picked, with the ones most goals end on one press away. `isShown`: what it is, over it too. */
export function LastDay({
  form,
  change,
  problems,
  today,
  label,
  isShown,
}: DayProps & { label: string; isShown?: boolean }) {
  const first = firstOf(form, today);
  return (
    <div className="mk-last">
      {isShown ? (
        <label className="ed-label" htmlFor={inputId('last')}>
          {label}
        </label>
      ) : null}
      <DateBox
        id={inputId('last')}
        label={label}
        value={form.last ?? ''}
        onChange={(last) => change({ last })}
        today={today}
        min={first > today ? first : today}
        toCome
        placeholder={form.last === null ? t('yearGoals.untilReached') : undefined}
        problem={problems.get('last')?.[0]}
      />
      <div className="tagpick">
        {lastDays(first, today).map((d) => (
          <Chip key={lastText(d)} on={form.last === d.day} onClick={() => change({ last: d.day })}>
            {lastText(d)}
          </Chip>
        ))}
        {needsLast(form) ? null : (
          <Chip on={form.last === null} onClick={() => change({ last: null })}>
            {t('yearGoals.untilReached')}
          </Chip>
        )}
      </div>
    </div>
  );
}

export function FirstDay({ form, change, problems, today, hint }: DayProps & { hint?: string }) {
  return (
    <DateField
      id={inputId('first')}
      label={t('goalMaker.first')}
      hint={hint}
      value={form.first ?? today}
      onChange={(day) => change({ first: day === today ? null : day })}
      today={today}
      max={form.last && isDay(form.last) ? form.last : undefined}
      problem={problems.get('first')?.[0]}
    />
  );
}

const MARK = '\u0000';
/** A sentence with one part of it in bold. */
function Bold({ text, bold }: { text: (part: string) => string; bold: string }) {
  const [before = '', after = ''] = text(MARK).split(MARK);
  return (
    <>
      {before}
      <b>{bold}</b>
      {after}
    </>
  );
}

function First({ day, today }: { day: Day; today: Day }) {
  if (day === today) return <b>{t('goalMaker.startsToday')}</b>;
  const key = day > today ? 'goalMaker.starts' : 'goalMaker.began';
  return <Bold text={(part) => t(key, { day: part })} bold={writeDate(day)} />;
}

// ------------------------------------------------------------ the reminders

/** The days a goal would ask to be checked with a choice; as many as the choice says while the goal isn't whole yet. */
const daysWith = (goal: YearGoal | null, reminders: YearGoalReminders): Day[] =>
  goal ? reminderDays({ ...goal, goal: { ...goal.goal, reminders } }) : [];

export function Reminders({ form, change, problems, today, goal }: Omit<StepProps, 'onNext'>) {
  const days = daysWith(goal, form.reminders);
  return (
    <section className="surface cr-details mk-remind" aria-labelledby="mk-remind">
      <div>
        <h3 id="mk-remind">{t('goalMaker.remind')}</h3>
        <p className="hint">{t('goalMaker.remindHint')}</p>
      </div>
      <div className="mk-tiles" role="radiogroup" aria-labelledby="mk-remind">
        {REMINDERS.map((value, count) => (
          <label key={value} className="cr-answer">
            <input
              type="radio"
              name="ed-reminders"
              checked={form.reminders === value}
              onChange={() => change({ reminders: value })}
            />
            <b>{t('goalMaker.reminders.' + value)}</b>{' '}
            <span>{t('goalMaker.times', { count: goal ? daysWith(goal, value).length : count })}</span>
          </label>
        ))}
      </div>
      {goal && days.length ? <ReminderLine goal={goal} days={days} today={today} /> : null}
      <FieldProblems field="reminders" problems={problems} />
    </section>
  );
}

/** The term as a line, with a dot for each day it asks to be checked: the ones already over are quiet, and said. */
function ReminderLine({ goal, days, today }: { goal: YearGoal; days: readonly Day[]; today: Day }) {
  const { first_day: first, last_day: last } = goal.goal;
  const all = [first, ...days, last!];
  const isOver = (day: Day) => days.includes(day) && day <= today;
  return (
    <>
      <ol className="mk-line" aria-label={t('goalMaker.remindDays')}>
        {all.map((day, i) => (
          <li key={day} className={i === 0 || i === all.length - 1 ? 'is-end' : isOver(day) ? 'is-over' : undefined}>
            <span>{fmtDate(day, { day: 'numeric', month: 'short' })}</span>{' '}
            {day.slice(0, 4) === first.slice(0, 4) ? null : <span>{day.slice(0, 4)}</span>}
          </li>
        ))}
      </ol>
      {days.some(isOver) ? <p className="hint">{t('goalMaker.remindOver')}</p> : null}
    </>
  );
}
