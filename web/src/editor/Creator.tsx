// The creator: four steps (name, answer, goal, preview and save) in its frame (CreatorFrame.tsx) over one form, so "Back"
// and the bars above never lose what was typed. A step's problems show once Next or Create was pressed on it (steps.ts);
// that sends the draft through the Repository (the planner it runs is the one that checked the preview) and puts the
// metric in the store. Closing with something typed asks first. A metric that exists is changed in the card that edits
// (EditCard.tsx), on the same form.
import { useState } from 'react';
import { Named } from '../components/Named';
import { DEFS, repository, today as todayOf } from '../data';
import { language, t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import { Button } from '../parts/Button';
import { groupCategory } from '../templates/choose';
import { asShown } from '../templates/names';
import type { Template } from '../templates/templates';
import { useStore } from '../useStore';
import { AnswerScreen } from './AnswerScreen';
import { CreatorFrame } from './CreatorFrame';
import { formOfTemplate, newForm, screenOf, withChange, type Form } from './form';
import { GoalScreen } from './GoalScreen';
import { bringBack } from './lifecycle';
import { madeOf } from './made';
import { NameScreen } from './NameScreen';
import { openEditor } from './open';
import { previewOf } from './preview';
import { SaveScreen, type Blocker } from './SaveScreen';
import { issueText } from './say';
import { useSteps, type Step } from './steps';
import { useMetricForm } from './useMetricForm';

const NO_LOG: MetricLog = new Map();
/** The steps a mistake is said about on the last one, with the way there. */
const EARLIER = [1, 2, 3] as const;

interface CreatorProps {
  name: string;
  /** Opened filled in from a template (the welcome screen's), on its last screen. */
  template: Template | null;
  /** The category whose menu opened it, null being "Other": it wins over a template's group. */
  category?: string | null;
}

export function Creator({ name, template, category }: CreatorProps) {
  useStore(); // the categories and the other metrics can change while it is open
  const today = todayOf();
  const filledFrom = (tpl: Template) =>
    formOfTemplate(
      tpl,
      today,
      category === undefined ? groupCategory(tpl.group, DEFS?.categories ?? []) : { id: category, made: null },
    );
  const [form, setForm] = useState(() =>
    template ? filledFrom(template) : { ...newForm(name, today), categoryId: category ?? null },
  );
  const [touched, setTouched] = useState(!!template);
  const { draft, preview, def, problems: all } = madeOf(form, (d) => previewOf(d, today));
  const steps = useSteps(all, screenOf, template ? 4 : 1);
  const { at: screen, go, next, shown } = steps;

  const { saving, failed, setFailed, mayDiscard, close, back, save } = useMetricForm({ typed: touched });

  const change = (patch: Partial<Form>) => {
    setForm((f) => withChange(f, patch));
    setTouched(true);
    setFailed('');
  };
  const create = () => {
    if (steps.checkAll() && draft) void save(draft, () => repository().createMetric(draft));
  };
  /** Open a metric already yours in the card that edits; one archived or deleted is brought back first, with its values. */
  const openExisting = async (yours: MetricDef) => {
    if (!(await mayDiscard())) return;
    bringBack(yours)
      .then(() => openEditor(yours.metric.id))
      .catch((e: unknown) =>
        setFailed(t('lifecycle.notChanged', { message: e instanceof Error ? e.message : String(e) })),
      );
  };

  /**
   * A template chosen on screen 1 (step 5.13a): every screen filled in from it, in its group's category or the one whose
   * menu opened the creator, and screen 4 open to look it over and save. Work on the other screens is asked about first.
   */
  const fromTemplate = async (tpl: Template) => {
    if (steps.reached > 1 && !(await mayDiscard())) return;
    setForm(filledFrom(tpl));
    setTouched(true);
    steps.uncheck();
    setFailed('');
    go(4);
  };

  const blockers: Blocker[] = EARLIER.flatMap((n) =>
    steps.wrongIn(n).flatMap((field) => (all.get(field) ?? []).map((text) => ({ screen: n, text }))),
  );
  const props = { form, change, problems: shown, today, onNext: next, edit: null };
  // As the page shows a metric: a template's words in the page's language where it follows them.
  const asSeen = (d: MetricDef | null | undefined) => (d ? asShown(d, language()) : null);
  // On the first step its name is still being searched for.
  const called = screen > 1 ? form.name.trim() : '';
  // With nothing typed yet there is nothing to go on with: a template, or a name.
  const nameless = screen === 1 && !form.name.trim();

  return (
    <CreatorFrame
      title={called || t('editor.newMetric')}
      own={!!called}
      steps={steps}
      nameOf={(n) => t('editor.step.' + n)}
      heading={t('editor.title.' + screen)}
      quiet={screen === 4}
      onClose={() => void close()}
      onEscape={back}
      foot={
        <>
          {failed ? (
            <div className="ed-problem" role="alert">
              {failed}
            </div>
          ) : null}
          {screen > 1 ? (
            <Button kind="line" onClick={() => go((screen - 1) as Step)}>
              {t('editor.back')}
            </Button>
          ) : null}
          {nameless ? (
            <p className="hint">{t('editor.name.foot')}</p>
          ) : screen < 4 ? (
            <Button kind="main" onClick={next}>
              {screen === 1 ? (
                <span>
                  <Named text={t('editor.create', { name: form.name.trim() })} names={[form.name.trim()]} />
                </span>
              ) : (
                t('editor.next')
              )}
            </Button>
          ) : (
            <Button kind="main" saving={saving} onClick={create}>
              {saving ? t('common.saving') : t('editor.createMetric')}
            </Button>
          )}
        </>
      }
    >
      {screen === 1 ? (
        <NameScreen
          {...props}
          onOpen={(yours) => void openExisting(yours)}
          onTemplate={(tpl) => void fromTemplate(tpl)}
        />
      ) : null}
      {screen === 2 ? <AnswerScreen {...props} def={asSeen(def)} log={NO_LOG} /> : null}
      {screen === 3 ? <GoalScreen {...props} def={asSeen(preview?.def)} /> : null}
      {screen === 4 ? (
        <SaveScreen
          {...props}
          def={asSeen(preview?.def)}
          warnings={(preview?.warnings ?? []).map(issueText)}
          blockers={blockers}
          onGo={go}
        />
      ) : null}
    </CreatorFrame>
  );
}
