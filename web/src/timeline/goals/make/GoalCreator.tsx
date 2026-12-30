// Making a year goal (docs/specs/design/goals.md): four steps, its name, how it is measured, its days and how it will look,
// over one form in the creators' own frame (editor/CreatorFrame.tsx), so nothing typed is lost on the way back. A step's
// problems show once "Next" or "Make goal" was pressed on it. Every tag there is, is a page of the same dialog. Closing with
// something typed asks first.
import { useEffect, useState } from 'react';
import { repository, today as todayOf } from '../../../data';
import { CreatorFrame } from '../../../editor/CreatorFrame';
import { problemOf } from '../../../editor/say';
import { useSteps, type Step } from '../../../editor/steps';
import { t } from '../../../i18n';
import { ask, discardTyped } from '../../../parts/ask';
import { Button } from '../../../parts/Button';
import { useOver } from '../../../parts/useOver';
import type { YearGoal } from '../../../repository/types';
import { NoticeBar } from '../../../shell/NoticeBar';
import { useStore } from '../../../useStore';
import { useTagPages } from '../../TagPages';
import { setGoalUnsaved } from '../../unsaved';
import { DateStep } from './DateStep';
import { madeOf, newGoalForm, stepOf, tagOf } from './form';
import { MeasureStep } from './MeasureStep';
import { NameStep } from './NameStep';
import { SaveStep, type Blocker } from './SaveStep';
import type { StepProps } from './step';

/** The steps a mistake is said about on the last one, with the way there. */
const EARLIER = [1, 2, 3] as const;

interface GoalCreatorProps {
  onClose: () => void;
  onMade: (goal: YearGoal) => void;
}

export function GoalCreator({ onClose, onMade }: GoalCreatorProps) {
  useStore(); // a tag, or the day, can change while it is open
  const today = todayOf();
  const [form, setForm] = useState(newGoalForm);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const { draft, goal, problems } = madeOf(form, today);
  const steps = useSteps(problems, stepOf);
  const { at, go, next, shown } = steps;

  const change: StepProps['change'] = (to) => {
    const next = typeof to === 'function' ? to(form) : { ...form, ...to };
    setForm(next);
    // Another way of measuring starts with nothing said about it.
    if (next.kind !== form.kind) steps.uncheck();
    setTouched(true);
    setFailed('');
  };
  const tags = useTagPages({
    several: false,
    selected: [tagOf(form) ?? []].flat(),
    onChange: ([tag = null]) => change({ tag }),
  });

  const typed = touched || tags.typed;
  useEffect(() => {
    setGoalUnsaved(typed);
    return () => setGoalUnsaved(false);
  }, [typed]);
  const close = async () => {
    if (!saving && (!typed || (await ask(discardTyped())))) onClose();
  };
  const page = tags.shown;
  useOver(page ? page.onBack : () => void close());

  const create = async () => {
    if (!steps.checkAll()) return;
    setSaving(true);
    try {
      onMade(await repository().createYearGoal(draft));
    } catch (e) {
      setSaving(false);
      setFailed(problemOf(e));
    }
  };

  const blockers: Blocker[] = EARLIER.flatMap((step) =>
    steps.wrongIn(step).flatMap((field) => (problems.get(field) ?? []).map((text) => ({ step, text }))),
  );
  const props: StepProps = { form, change, problems: shown, today, goal, onNext: next };
  // On the first step it is still being written.
  const called = at > 1 ? form.name.trim() : '';

  return (
    <CreatorFrame
      title={called || t('goalMaker.new')}
      own={!!called}
      whole
      steps={steps}
      nameOf={(n) => t('goalMaker.step.' + n)}
      heading={t('goalMaker.title.' + at)}
      onClose={() => void close()}
      onEscape={() => void close()}
      over={page}
      message={page ? <NoticeBar inSheet /> : undefined}
      foot={
        <>
          {failed ? (
            <div className="ed-problem" role="alert">
              {failed}
            </div>
          ) : null}
          {at > 1 ? (
            <Button kind="line" onClick={() => go((at - 1) as Step)}>
              {t('editor.back')}
            </Button>
          ) : (
            <p className="hint">{t('goalMaker.nameFoot')}</p>
          )}
          {at < 4 ? (
            <Button kind="main" onClick={next}>
              {t('editor.next')}
            </Button>
          ) : (
            <Button kind="main" saving={saving} onClick={() => void create()}>
              {saving ? t('common.saving') : t('goalMaker.create')}
            </Button>
          )}
        </>
      }
    >
      {at === 1 ? <NameStep {...props} onAllTags={tags.open} onIdea={() => go(2)} /> : null}
      {at === 2 ? <MeasureStep {...props} /> : null}
      {at === 3 ? <DateStep {...props} /> : null}
      {at === 4 ? <SaveStep {...props} blockers={blockers} onGo={go} /> : null}
    </CreatorFrame>
  );
}
