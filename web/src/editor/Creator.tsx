// The creator: one modal dialog with four steps (name, answer, goal, preview and save) over one form, so "Back" and the
// bars above never lose what was typed. Its size stays the same from step to step, so "Back" and "Next" are always in
// one place. A step's problems show once Next or Create was pressed on it; that sends the draft through the Repository
// (the planner it runs is the one that checked the preview) and puts the metric in the store. Closing with something
// typed asks first. A metric that exists is changed in the card that edits (EditCard.tsx), on the same form.
import { useEffect, useRef, useState } from 'react';
import { Named } from '../components/Named';
import { closesWith, useModal } from '../components/useModal';
import { DEFS, repository, today as todayOf } from '../data';
import { language, t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import { useSlide } from '../motion';
import { Button, IconButton } from '../parts/Button';
import { groupCategory } from '../templates/choose';
import { asShown } from '../templates/names';
import type { Template } from '../templates/templates';
import { useStore } from '../useStore';
import { AnswerScreen } from './AnswerScreen';
import { inputId, type Problems } from './fields';
import { formOfTemplate, newForm, screenOf, withChange, type Form } from './form';
import { GoalScreen } from './GoalScreen';
import { bringBack } from './lifecycle';
import { madeOf } from './made';
import { NameScreen } from './NameScreen';
import { openEditor } from './open';
import { previewOf } from './preview';
import { SaveScreen, type Blocker } from './SaveScreen';
import { issueText } from './say';
import { useMetricForm } from './useMetricForm';

type Screen = 1 | 2 | 3 | 4;
const NO_LOG: MetricLog = new Map();
const SCREENS: readonly Screen[] = [1, 2, 3, 4];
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
  const [screen, setScreen] = useState<Screen>(template ? 4 : 1);
  const [reached, setReached] = useState<Screen>(template ? 4 : 1);
  const [checked, setChecked] = useState<ReadonlySet<Screen>>(new Set());
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = useRef<HTMLDivElement>(null);
  useSlide(step, screen);
  /** The screen whose heading had the focus last; the one it opens on needs none (its first control has it). */
  const focused = useRef(screen);

  const { draft, preview, def, problems: all } = madeOf(form, (d) => previewOf(d, today));
  const onScreen = (n: Screen) => [...all.keys()].filter((field) => screenOf(field) === n);
  const shown: Problems = new Map([...all].filter(([field]) => checked.has(screenOf(field))));

  const { saving, failed, setFailed, mayDiscard, close, back, save } = useMetricForm({ typed: touched });
  // The name box first: React's autoFocus doesn't write the attribute showModal() looks for.
  useModal(dialog, inputId('name'));
  useEffect(() => {
    // Each new screen says where it is: its heading takes the focus (the first one's name box has it already). The
    // screen last focused is kept, not whether this ran before: StrictMode (npm run dev) runs it twice on opening.
    if (focused.current === screen) return;
    focused.current = screen;
    heading.current?.focus();
  }, [screen]);

  const change = (patch: Partial<Form>) => {
    setForm((f) => withChange(f, patch));
    setTouched(true);
    setFailed('');
  };
  const go = (n: Screen) => {
    setScreen(n);
    setReached((r) => (n > r ? n : r));
  };
  /** Show the problems of a screen, and put the focus on the first of them. */
  const check = (n: Screen): boolean => {
    setChecked((c) => new Set([...c, n]));
    const fields = onScreen(n);
    if (!fields.length) return true;
    requestAnimationFrame(() => document.getElementById(inputId(fields[0]!))?.focus());
    return false;
  };
  const next = () => {
    if (check(screen) && screen < 4) go((screen + 1) as Screen);
  };
  const create = () => {
    setChecked(new Set(SCREENS));
    const firstBad = SCREENS.find((n) => onScreen(n).length);
    if (firstBad !== undefined && firstBad !== 4) return go(firstBad);
    if (firstBad === 4 || !draft) return void check(4);
    void save(draft, () => repository().createMetric(draft));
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
    if (reached > 1 && !(await mayDiscard())) return;
    setForm(filledFrom(tpl));
    setTouched(true);
    setChecked(new Set());
    setFailed('');
    go(4);
  };

  const blockers: Blocker[] = EARLIER.flatMap((n) =>
    onScreen(n).flatMap((field) => (all.get(field) ?? []).map((text) => ({ screen: n, text }))),
  );
  const props = { form, change, problems: shown, today, onNext: next, edit: null };
  // As the page shows a metric: a template's words in the page's language where it follows them.
  const asSeen = (d: MetricDef | null | undefined) => (d ? asShown(d, language()) : null);
  // On the first step its name is still being searched for.
  const called = screen > 1 ? form.name.trim() : '';
  // With nothing typed yet there is nothing to go on with: a template, or a name.
  const nameless = screen === 1 && !form.name.trim();

  return (
    <dialog ref={dialog} className="creator" aria-labelledby="ed-heading" {...closesWith(back)}>
      <div className="cr-head">
        <div className="cr-title" data-user-text={called ? true : undefined}>
          {called || t('editor.newMetric')}
        </div>
        <IconButton icon="x" label={t('editor.close')} onClick={() => void close()} />
        <nav aria-label={t('editor.steps')}>
          <ol className="cr-steps">
            {SCREENS.map((n) => {
              const name = t('editor.step.' + n);
              return (
                <li key={n} data-done={n <= screen || undefined}>
                  <button
                    type="button"
                    aria-current={n === screen ? 'step' : undefined}
                    aria-label={t('editor.stepN', { n, name })}
                    disabled={n > reached}
                    onClick={() => go(n)}
                  >
                    {name}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
      {/* Each step starts from its top. */}
      <div className="cr-body ed-body" key={screen} ref={step}>
        <h2 id="ed-heading" tabIndex={-1} ref={heading} className={screen === 4 ? 'is-quiet' : undefined}>
          {t('editor.title.' + screen)}
        </h2>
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
      </div>
      <div className="cr-foot">
        {failed ? (
          <div className="ed-problem" role="alert">
            {failed}
          </div>
        ) : null}
        {screen > 1 ? (
          <Button kind="line" onClick={() => go((screen - 1) as Screen)}>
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
      </div>
    </dialog>
  );
}
