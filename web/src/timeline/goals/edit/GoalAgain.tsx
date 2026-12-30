// "Do it again" (docs/specs/design/goals.md, "Changing a goal, and its end"): the creator's step Date alone, with the number, and
// where a value starts, over the form of the goal that ended (make/form.ts, `formAgain`). What is made is another goal, and the
// one before stays as it is. A problem shows once "Make goal" was pressed.
import { useEffect, useState, type ReactNode } from 'react';
import { repository, today as todayOf } from '../../../data';
import { inputId } from '../../../editor/fields';
import { FormFrame } from '../../../editor/FormFrame';
import { problemOf } from '../../../editor/say';
import { lastValue } from '../../../goals/box';
import { isNumberKind, meets } from '../../../goals/defs';
import { t } from '../../../i18n';
import { ask, discardTyped } from '../../../parts/ask';
import { Button } from '../../../parts/Button';
import { useOver } from '../../../parts/useOver';
import type { YearGoal } from '../../../repository/types';
import { useStore } from '../../../useStore';
import { setGoalUnsaved } from '../../unsaved';
import { amountText } from '../amounts';
import { DateStep } from '../make/DateStep';
import { NumberBox, type FieldsProps } from '../make/fields';
import { formAgain, madeOf } from '../make/form';
import { HowMany } from '../make/ListFields';
import type { StepProps } from '../make/step';

interface GoalAgainProps {
  goal: YearGoal;
  onClose: () => void;
  onMade: (goal: YearGoal) => void;
}

export function GoalAgain({ goal: was, onClose, onMade }: GoalAgainProps) {
  useStore(); // the day can change while it is open
  const today = todayOf();
  const [form, setForm] = useState(() => formAgain(was));
  const [touched, setTouched] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const { draft, goal, problems } = madeOf(form, today, was, { again: true });

  const change: StepProps['change'] = (to) => {
    setForm((now) => (typeof to === 'function' ? to(now) : { ...now, ...to }));
    setTouched(true);
    setFailed('');
  };
  useEffect(() => {
    setGoalUnsaved(touched);
    return () => setGoalUnsaved(false);
  }, [touched]);
  const close = async () => {
    if (!saving && (!touched || (await ask(discardTyped())))) onClose();
  };
  useOver(() => void close());

  const make = async () => {
    setChecked(true);
    const [field] = problems.keys();
    if (field !== undefined) {
      // Once its problem is drawn.
      setTimeout(() => document.getElementById(inputId(field))?.focus());
      return;
    }
    setSaving(true);
    try {
      const { first_day, last_day, target, start_value, decimals, reminders } = draft.goal;
      const again = { first_day, last_day, target, start_value, decimals, reminders };
      onMade(await repository().repeatYearGoal(was.goal.id, again));
    } catch (e) {
      setSaving(false);
      setFailed(problemOf(e));
    }
  };

  const props = { form, change, problems: checked ? problems : NONE };
  const number = <AgainNumber {...props} was={was} />;
  const asksNumber = form.kind !== null && (isNumberKind(form.kind) || form.only !== null);
  return (
    <FormFrame
      title={was.goal.name}
      own
      whole
      place={1}
      heading={t('goalEdit.act.again')}
      first={inputId(asksNumber ? (form.only === null ? 'target' : 'only') : 'last')}
      onClose={() => void close()}
      onEscape={() => void close()}
      foot={
        <>
          {failed ? (
            <div className="ed-problem" role="alert">
              {failed}
            </div>
          ) : null}
          <Button kind="line" onClick={() => void close()}>
            {t('common.cancel')}
          </Button>
          <Button kind="main" saving={saving} onClick={() => void make()}>
            {saving ? t('common.saving') : t('goalMaker.create')}
          </Button>
        </>
      }
    >
      <p className="hint">{t('goalEdit.againHint')}</p>
      {asksNumber ? <section className="surface cr-details">{number}</section> : null}
      <DateStep {...props} today={today} goal={goal} isShown />
    </FormFrame>
  );
}
const NONE = new Map<string, string[]>();

const WANTED = { sum: 'goalMaker.number', value: 'goalMaker.wanted', average: 'goalMaker.averageWanted' } as const;

/** Its number, with its unit said beside it; for a value also where it starts, and for some of a list, how many. */
function AgainNumber({ was, ...props }: FieldsProps & { was: YearGoal }): ReactNode {
  const { kind, unit } = was.goal;
  if (!isNumberKind(kind)) return <HowMany {...props} isShown />;
  const label = (words: string) => (
    <>
      {words}{' '}
      {unit ? (
        <span className="mk-optional" data-user-text>
          {unit}
        </span>
      ) : null}
    </>
  );
  const target = <NumberBox {...props} kind={kind} field="target" label={label(t(WANTED[kind]))} />;
  if (kind !== 'value') return target;
  const last = lastValue(was);
  return (
    <>
      <div className="cr-pair">
        <NumberBox
          {...props}
          kind="value"
          field="start"
          label={label(t('goalMaker.now'))}
          placeholder={was.goal.counts === 'any' ? t('editor.answer.optional') : undefined}
        />
        {target}
      </div>
      {last !== null && meets(was.goal, last) ? (
        <p className="hint">{t('goalEdit.againPast', { n: amountText(was.goal, last) })}</p>
      ) : null}
    </>
  );
}
