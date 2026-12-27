// The creator and the editor: one modal dialog with four steps (name, answer, goal, preview and save) over one form, so
// "Back" and the bars above never lose what was typed. Its size stays the same from step to step, so "Back" and "Next"
// are always in one place. A screen's problems show once Next or Save was pressed
// on it; Save sends the draft through the Repository (the planner it runs is the one that checked the preview) and
// puts the metric in the store. Editing opens on screen 4 with every screen reachable, says under each field and
// above Save what the edit will do (effects.ts), and asks from when a change that starts from a day applies. Closing
// with something typed asks first. EditorHost, drawn once by App, opens it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  categoryLabel,
  DEFS,
  metricLog,
  putCategories,
  putMetric,
  rawDefOf,
  repository,
  today as todayOf,
} from '../data';
import { language, t } from '../i18n';
import { Button, IconButton } from '../parts/Button';
import { groupCategory } from '../templates/choose';
import { asShown } from '../templates/names';
import { templateOf, type Template } from '../templates/templates';
import type { MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import type { Issue } from '../metrics/validate';
import { ask, type Question } from '../parts/ask';
import { isDay } from '../parts/readDate';
import { useOver } from '../parts/useOver';
import { newCategoryIssues } from '../repository/categories';
import { draftOf, fieldsChanged, MetricRefused } from '../repository/edit';
import type { EditChoices } from '../repository/types';
import { useStore } from '../useStore';
import { AnswerScreen } from './AnswerScreen';
import { effectsOf, isDated, type Effect } from './effects';
import { inputId, NotesContext, type Problems } from './fields';
import type { Problem } from './numbers';
import { Named } from '../components/Named';
import { closesWith, useModal } from '../components/useModal';
import { showCard } from '../log/showCard';
import {
  draftOfForm,
  fieldOfIssue,
  formOfDraft,
  formOfTemplate,
  newForm,
  screenOf,
  withChange,
  type Form,
} from './form';
import { GoalScreen } from './GoalScreen';
import { History } from './History';
import { NameScreen } from './NameScreen';
import { closeEditor, getEditorState, openEditor, setEditorUnsaved, subscribeEditor, type Editing } from './open';
import { previewEdit, previewOf } from './preview';
import { SaveScreen, type Blocker, type Said } from './SaveScreen';
import { categoryOf, issueText, say } from './say';
import { changedLines } from './entries';
import { goalPreview } from './goalPreview';
import { CategorySheet } from './CategorySheet';
import { DeleteDialog } from './DeleteDialog';
import { PauseDialog } from './PauseDialog';
import { askDelete, bringBack, changeNow } from './lifecycle';

type Screen = 1 | 2 | 3 | 4;
const NO_LOG: MetricLog = new Map();
const SCREENS: readonly Screen[] = [1, 2, 3, 4];

/**
 * Draws the creator, the editor, a metric's History, a category's name and colour, or the questions of a delete or a
 * pause, while it is open; each opening starts a new form.
 */
export function EditorHost() {
  const s = useSyncExternalStore(subscribeEditor, getEditorState);
  if (s.deleting) return <DeleteDialog key={s.opens} open={s.deleting} />;
  if (s.pausing) return <PauseDialog key={s.opens} open={s.pausing} />;
  if (s.naming) return <CategorySheet key={s.opens} id={s.naming} />;
  const shown = s.history ? DEFS?.metrics.find((d) => d.metric.id === s.history!.id) : undefined;
  if (s.history && shown) return <History key={s.opens} open={s.history} def={shown} />;
  if (!s.open) return null;
  // The editor starts from the metric as stored: a template's words as the row has them (form.ts shows them).
  const def =
    s.editing && DEFS?.metrics.some((d) => d.metric.id === s.editing!.id) ? rawDefOf(s.editing.id) : undefined;
  if (s.editing && !def) return null;
  return (
    <Creator
      key={s.opens}
      name={s.name}
      template={s.editing ? null : (templateOf(s.template) ?? null)}
      category={s.category}
      editing={s.editing && def ? { ...s.editing, def } : null}
    />
  );
}

/** Closing with something typed. */
const discardTyped = (): Question => ({
  title: t('editor.discard.title'),
  text: t('editor.discard.text'),
  action: t('editor.discard.action'),
  safe: t('editor.discard.keep'),
});

/** The sentences of what an edit will do, at their fields. */
function notesOf(effects: readonly Effect[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of effects) out.set(e.field, [...(out.get(e.field) ?? []), say(e.key, e.values)]);
  return out;
}

/** Every problem of the form, in words, at its field. */
function problemsOf(form: Form, problems: readonly Problem[], issues: readonly Issue[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (field: string, text: string) => {
    const list = out.get(field) ?? [];
    if (!list.includes(text)) list.push(text);
    out.set(field, list);
  };
  for (const p of problems) add(p.field, t(p.key, p.values));
  for (const i of issues) add(fieldOfIssue(i, form), issueText(i));
  return out;
}

function Creator({
  name,
  template,
  category,
  editing,
}: {
  name: string;
  /** Opened filled in from a template (the welcome screen's), on its last screen. */
  template: Template | null;
  /** The category whose menu opened it, null being "Other": it wins over a template's group. */
  category?: string | null;
  editing: (Editing & { def: MetricDef }) | null;
}) {
  useStore(); // the categories and the other metrics can change while it is open
  const today = todayOf();
  // Editing: the metric as it was when the editor opened, which the edit is planned against.
  const [before] = useState(() => editing?.def ?? null);
  const filledFrom = (tpl: Template) =>
    formOfTemplate(
      tpl,
      today,
      category === undefined ? groupCategory(tpl.group, DEFS?.categories ?? []) : { id: category, made: null },
    );
  const [form, setForm] = useState(() =>
    before
      ? formOfDraft(draftOf(before), today)
      : template
        ? filledFrom(template)
        : { ...newForm(name, today), categoryId: category ?? null },
  );
  const [choices, setChoices] = useState<EditChoices>({ from: today });
  const [touched, setTouched] = useState(!!template);
  const [screen, setScreen] = useState<Screen>(before || template ? 4 : 1);
  const [reached, setReached] = useState<Screen>(before || template ? 4 : 1);
  const [checked, setChecked] = useState<ReadonlySet<Screen>>(new Set(before ? SCREENS : []));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** The screen whose heading had the focus last; the one it opens on needs none (its first control has it). */
  const focused = useRef(screen);

  const drafted = draftOfForm(form);
  // A change that applies to every day has no "from": the planner gets today.
  const dated = !!(form.base && drafted.draft && isDated(form.base, drafted.draft, choices));
  // What was typed as that day and isn't one: today is previewed, and Save waits.
  const badFrom = dated && !isDay(choices.from);
  const applied: EditChoices = dated && !badFrom ? choices : { ...choices, from: today };
  const plan = (draft: NonNullable<typeof drafted.draft>) =>
    before && editing ? previewEdit(before, draft, applied, editing.context, today) : previewOf(draft, today);
  const preview = drafted.draft ? plan(drafted.draft) : null;
  // While the goal is half filled in, the answer is still checked: the metric without its goal.
  const withoutGoal = drafted.draft ? null : draftOfForm({ ...form, goal: null }).draft;
  const plain = withoutGoal && plan(withoutGoal);
  // A category made here is named by what was typed, before it is saved.
  const made = form.newCategory;
  const namedCategory = (id: string | null) =>
    made && id === made.id
      ? made.name.trim()
        ? { text: made.name.trim(), user: true as const }
        : { text: categoryLabel({ ...made, key: made.key ?? null }) }
      : categoryOf(id);
  const categoryName = (id: string | null) => namedCategory(id).text;
  const issues = [
    ...((preview ?? plain)?.issues ?? []),
    // A category made on screen 4 is checked as the repository will before writing it with the metric.
    ...(drafted.draft ? newCategoryIssues(drafted.draft, DEFS?.categories ?? []) : []),
  ];
  const log = before ? metricLog(before.metric.id) : NO_LOG;
  const effects =
    before && editing && form.base && drafted.draft && preview?.def
      ? effectsOf({
          before,
          after: preview.def,
          base: form.base,
          draft: drafted.draft,
          choices: applied,
          log,
          hasValues: editing.context.hasValues,
          today,
          categoryName,
        })
      : [];
  const all = problemsOf(form, drafted.problems, issues);
  if (badFrom) all.set('from', [t('date.unclear')]);
  const onScreen = (n: Screen) => [...all.keys()].filter((field) => screenOf(field) === n);
  const shown: Problems = new Map([...all].filter(([field]) => checked.has(screenOf(field))));

  // The name box first: React's autoFocus doesn't write the attribute showModal() looks for.
  useModal(dialog, inputId('name'));
  useEffect(() => setEditorUnsaved(touched), [touched]);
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
  const choose = (patch: Partial<EditChoices>) => {
    setChoices((c) => ({ ...c, ...patch }));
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
  /** Whether what was typed may go: at once when there is nothing, else asked. Not while it is being saved. */
  const mayDiscard = async (question = discardTyped()): Promise<boolean> => {
    if (saving) return false;
    if (!touched) return true;
    const { opens } = getEditorState();
    const yes = await ask(question);
    // Only the form that was asked about.
    return yes && getEditorState().open && getEditorState().opens === opens;
  };
  const close = async () => {
    if (await mayDiscard()) closeEditor();
  };
  useOver(() => void close());
  const save = async () => {
    setChecked(new Set(SCREENS));
    const firstBad = SCREENS.find((n) => onScreen(n).length);
    if (firstBad !== undefined && firstBad !== 4) return go(firstBad);
    if (firstBad === 4 || !drafted.draft) return void check(4);
    if (before && !preview?.changed) return void closeEditor();
    setSaving(true);
    try {
      const def = before
        ? await repository().editMetric(before.metric.id, drafted.draft, applied)
        : await repository().createMetric(drafted.draft);
      // A category made with it is in the store too, before the metric lands in it.
      if (drafted.draft.newCategory) putCategories((await repository().getDefinitions()).categories);
      putMetric(def);
      closeEditor();
      showCard(def.metric.id);
    } catch (e) {
      setSaving(false);
      setFailed(
        e instanceof MetricRefused
          ? e.issues.map(issueText).join(' ')
          : t('common.notSaved', { message: e instanceof Error ? e.message : String(e) }),
      );
    }
  };
  /**
   * Archive or delete the metric being edited (step 5.14a), as its card's menu and its Settings row do: with changes
   * not saved, it asks first whether to leave them. The editor closes; Delete then asks its own questions.
   */
  const lifecycle = async (action: 'archive' | 'delete') => {
    if (!before) return;
    const shown = asShown(before, language());
    const name = shown.metric.name;
    const question = {
      title: t('editor.save.unsavedTitle'),
      text: t('editor.save.unsavedText', { name }),
      names: [name],
      action: t('editor.save.' + action + 'Unsaved'),
      safe: t('editor.discard.keep'),
    };
    if (!(await mayDiscard(question))) return;
    closeEditor();
    if (action === 'archive') void changeNow(shown, 'archive', { focus: true });
    else void askDelete({ metric: before.metric.id });
  };
  /** Open a metric already yours in the editor; one archived or deleted is brought back first, with its values. */
  const openExisting = async (def: MetricDef) => {
    if (!(await mayDiscard())) return;
    bringBack(def)
      .then(() => openEditor(def.metric.id))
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

  const blockers: Blocker[] = SCREENS.flatMap((n) =>
    n === 4 ? [] : onScreen(n).flatMap((field) => (all.get(field) ?? []).map((text) => ({ screen: n, text }))),
  );
  const edit = editing ? { choices, choose, hasValues: editing.context.hasValues } : null;
  const props = { form, change, problems: shown, today, onNext: next, edit };
  // As the page shows a metric: a template's words in the page's language where it follows them.
  const asSeen = (def: MetricDef | null | undefined) => (def ? asShown(def, language()) : null);
  // On the first step its name is still being searched for.
  const called = screen > 1 || before ? form.name.trim() : '';
  const said: Said[] = effects.map((e) => ({ text: say(e.key, e.values), startToday: e.startToday }));
  const lines =
    before && preview?.def && preview.changed
      ? changedLines(asShown(before, language()), asShown(preview.def, language()), today, namedCategory)
      : [];
  const judged = before && preview?.def ? goalPreview(before, preview.def, log, today) : null;
  const goalEdited = !!(
    form.base &&
    drafted.draft &&
    fieldsChanged(form.base, drafted.draft).some((f) => f.field === 'goal')
  );
  const notes = notesOf(effects);
  // With nothing typed yet, a new metric has nothing to go on with: a template, or a name.
  const nameless = screen === 1 && !before && !form.name.trim();

  return (
    <dialog ref={dialog} className="creator" aria-labelledby="ed-heading" {...closesWith(() => void close())}>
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
      <NotesContext.Provider value={notes}>
        {/* Each step starts from its top. */}
        <div className="cr-body ed-body" key={screen}>
          <h2 id="ed-heading" tabIndex={-1} ref={heading}>
            {t('editor.title.' + screen)}
          </h2>
          {screen === 1 ? (
            <NameScreen
              {...props}
              onOpen={(def) => void openExisting(def)}
              onTemplate={before ? undefined : (tpl) => void fromTemplate(tpl)}
              self={before?.metric.id}
            />
          ) : null}
          {screen === 2 ? <AnswerScreen {...props} def={asSeen((preview ?? plain)?.def)} log={log} /> : null}
          {/* The two steps still to be drawn again keep their look on one card (S3b.8b, S3b.9a). */}
          {screen === 3 ? (
            <div className="surface cr-old">
              <GoalScreen {...props} />
            </div>
          ) : null}
          {screen === 4 ? (
            <SaveScreen
              {...props}
              def={asSeen(preview?.def)}
              self={before?.metric.id ?? null}
              onLifecycle={before && before.metric.state === 'active' ? (action) => void lifecycle(action) : null}
              warnings={(preview?.warnings ?? []).map(issueText)}
              blockers={blockers}
              onGo={go}
              log={log}
              lines={lines}
              effects={said}
              // Without a draft (a goal half filled in) something was typed: not "nothing has changed".
              changed={!before || !drafted.draft || !!preview?.changed}
              dated={dated}
              goal={judged}
              goalEdited={goalEdited}
            />
          ) : null}
        </div>
      </NotesContext.Provider>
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
            {screen === 1 && !before ? (
              <span>
                <Named text={t('editor.create', { name: form.name.trim() })} names={[form.name.trim()]} />
              </span>
            ) : (
              t('editor.next')
            )}
          </Button>
        ) : (
          <Button kind="main" saving={saving} onClick={() => void save()}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        )}
      </div>
    </dialog>
  );
}
