// "Before saving", at the end of the card that edits a metric: from when a change that starts from a day applies (today,
// a day before it, or the past too, with what that would do to how the goal did), then everything the edit will do, in
// words, and the past judged again. Every sentence and count comes from effects.ts and goalPreview.ts.
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { addDays } from '../metrics/calendar';
import type { Day } from '../model/types';
import { Button } from '../parts/Button';
import { Options } from '../parts/choices';
import { DateBox } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { FieldProblems, inputId, NO_PROBLEMS, type Problems } from './fields';
import { sideWords, type GoalPreview } from './goalPreview';
import type { EditProps } from './screen';

/** One thing the edit will do, in words; it may offer to start today instead. */
export interface Said {
  text: string;
  startToday?: boolean;
}

type From = 'today' | 'day' | 'start';

interface BeforeSavingProps {
  edit: EditProps;
  today: Day;
  problems: Problems;
  /** It has parts that start from a day. */
  dated: boolean;
  /** The metric's first day as the form has it: the earliest it can apply from. */
  firstDay: string;
  /** What the past keeps when it applies from today, in words. */
  pastKeeps: string;
  /** The goal changed, so it may apply to the past too: what that would do, in words. Null when it didn't. */
  pastToo: string | null;
  effects: readonly Said[];
  warnings: readonly string[];
  /** The goal's days judged again, when the edit changes a goal or a level's ranking for days gone by. */
  goal: GoalPreview | null;
}

export function BeforeSaving(p: BeforeSavingProps) {
  const { edit, today, dated, effects, warnings, goal } = p;
  if (!dated && !effects.length && !warnings.length && !goal) return null;
  return (
    <section className="surface cr-details cr-before is-chosen" aria-labelledby="cr-before">
      <h3 id="cr-before">
        <UiIcon name="info" lead />
        {t('editor.save.before')}
      </h3>
      {dated ? <FromWhen {...p} /> : null}
      {effects.length || warnings.length ? (
        <ul>
          {effects.map((e) => (
            <li key={e.text}>
              {e.text}
              {e.startToday ? (
                <Button kind="text" onClick={() => edit.choose({ from: today })}>
                  {t('editor.edit.startToday')}
                </Button>
              ) : null}
            </li>
          ))}
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      {goal ? <GoalJudged goal={goal} /> : null}
    </section>
  );
}

/**
 * From when: today, or a day before it from the first day on (the planner refuses one before the current measurement
 * began, at this field), or, for a goal, the past too.
 */
function FromWhen({ edit, today, problems, firstDay, pastKeeps, pastToo }: BeforeSavingProps) {
  const { choices, choose } = edit;
  const from: From =
    pastToo !== null && choices.goalFrom === 'start' ? 'start' : choices.from === today ? 'today' : 'day';
  const earliest = isDay(firstDay) && firstDay < today ? firstDay : today;
  const yesterday = addDays(today, -1);
  const pick: Record<From, () => void> = {
    today: () => choose({ from: today, goalFrom: 'from' }),
    day: () => choose({ from: yesterday < earliest ? earliest : yesterday, goalFrom: 'from' }),
    start: () => choose({ from: today, goalFrom: 'start' }),
  };
  const offered: From[] = [
    'today',
    ...(earliest < today ? ['day' as const] : []),
    ...(pastToo ? ['start' as const] : []),
  ];
  const lines: Record<From, string> = { today: pastKeeps, day: t('editor.edit.fromDayLine'), start: pastToo ?? '' };
  return (
    <>
      <Options
        labelledBy="cr-before"
        value={from}
        onChange={(value) => pick[value]()}
        options={offered.map((value) => ({ value, name: t('editor.edit.fromWhen.' + value), line: lines[value] }))}
      />
      {from === 'day' ? (
        <div className="ed-field">
          <label htmlFor={inputId('from')}>{t('editor.edit.fromDate')}</label>
          <DateBox
            id={inputId('from')}
            label={t('editor.edit.fromDate')}
            value={choices.from}
            today={today}
            min={earliest}
            max={today}
            onChange={(day) => day && choose({ from: day })}
          />
        </div>
      ) : null}
      {from === 'start' ? <p className="hint">{t('editor.edit.fromStartHint')}</p> : null}
      {/* What was typed and isn't a day is said by the box itself. */}
      <FieldProblems field="from" problems={isDay(choices.from) ? problems : NO_PROBLEMS} />
    </>
  );
}

/** The goal's days judged again: the streak now, the best, the periods met, and the Records rows that change. */
function GoalJudged({ goal }: { goal: GoalPreview }) {
  const line = (label: string, before: string, after: string) => (
    <li key={label}>
      <span className="hist-label">{label}:</span> {before} → {after}
    </li>
  );
  const side = (what: 'current' | 'best' | 'met') =>
    line(t('goalPreview.' + what), sideWords(goal.before, what), sideWords(goal.after, what));
  return (
    <section className="cr-judged" aria-labelledby="cr-judged">
      <h4 id="cr-judged">{t('goalPreview.title')}</h4>
      <ul>
        {side('current')}
        {side('best')}
        {goal.before?.met != null || goal.after?.met != null ? side('met') : null}
        {goal.records.map((r) => line(r.label, r.before, r.after))}
      </ul>
      {goal.restarts ? <p className="hint">{t('goalPreview.restarts')}</p> : null}
    </section>
  );
}
