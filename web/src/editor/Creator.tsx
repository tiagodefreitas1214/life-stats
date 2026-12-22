// The creator: one modal dialog with four screens (name, answer, goal, preview and save) over one form, so "Back"
// and the step bar never lose what was typed. A screen's problems show once Next or Save was pressed on it; Save
// sends the draft through the Repository (the planner it runs is the one that checked the preview) and puts the new
// metric in the store. Closing with something typed asks first. EditorHost, drawn once by App, opens it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { putMetric, repository, today as todayOf } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { Issue } from '../metrics/validate';
import { showView } from '../nav';
import { MetricRefused } from '../repository/edit';
import { useStore } from '../useStore';
import { fmt, scrollToView, shortDate } from '../util';
import { AnswerScreen } from './AnswerScreen';
import { inputId, type Problems } from './fields';
import { draftOfForm, fieldOfIssue, newForm, screenOf, withChange, type Form, type Problem } from './form';
import { GoalScreen } from './GoalScreen';
import { NameScreen } from './NameScreen';
import { closeEditor, getEditorState, setEditorUnsaved, subscribeEditor } from './open';
import { previewOf } from './preview';
import { SaveScreen, type Blocker } from './SaveScreen';

type Screen = 1 | 2 | 3 | 4;
const SCREENS: readonly Screen[] = [1, 2, 3, 4];

/** Draws the creator while it is open; each opening starts a new form. */
export function EditorHost() {
  const s = useSyncExternalStore(subscribeEditor, getEditorState);
  return s.open ? <Creator key={s.opens} name={s.name} /> : null;
}

/** A problem's words in the page's language: its numbers and days written the page's way. */
export function issueText(issue: Pick<Issue, 'code' | 'values'>): string {
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(issue.values ?? {})) {
    values[k] = typeof v === 'number' ? fmt(v) : /^\d{4}-\d\d-\d\d$/.test(v) ? shortDate(v) : v;
  }
  return t(issue.code, values);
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

function Creator({ name }: { name: string }) {
  useStore(); // the categories and the other metrics can change while it is open
  const today = todayOf();
  const [form, setForm] = useState(() => newForm(name, today));
  const [touched, setTouched] = useState(false);
  const [screen, setScreen] = useState<Screen>(1);
  const [reached, setReached] = useState<Screen>(1);
  const [checked, setChecked] = useState<ReadonlySet<Screen>>(new Set());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const drafted = draftOfForm(form);
  const preview = drafted.draft ? previewOf(drafted.draft, today) : null;
  // While the goal is half filled in, the answer is still checked: the metric without its goal.
  const plain = drafted.draft ? null : draftOfForm({ ...form, goal: null }).draft;
  const issues = preview ? preview.issues : plain ? previewOf(plain, today).issues : [];
  const all = problemsOf(form, drafted.problems, issues);
  const onScreen = (n: Screen) => [...all.keys()].filter((field) => screenOf(field) === n);
  const shown: Problems = new Map([...all].filter(([field]) => checked.has(screenOf(field))));

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    // showModal() focuses the dialog's first control (✕): React's autoFocus doesn't write the attribute it looks for.
    document.getElementById(inputId('name'))?.focus();
    return () => {
      if (node.open && typeof node.close === 'function') node.close();
    };
  }, []);
  useEffect(() => setEditorUnsaved(touched), [touched]);
  useEffect(() => {
    // Each new screen says where it is: its heading takes the focus (the first one's name box has it already).
    if (first.current) first.current = false;
    else heading.current?.focus();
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
  const close = () => {
    if (touched && !window.confirm(t('editor.discard'))) return;
    closeEditor();
  };
  const save = async () => {
    setChecked(new Set(SCREENS));
    const firstBad = SCREENS.find((n) => onScreen(n).length);
    if (firstBad !== undefined && firstBad !== 4) return go(firstBad);
    if (firstBad === 4 || !drafted.draft) return void check(4);
    setSaving(true);
    try {
      const def = await repository().createMetric(drafted.draft);
      putMetric(def);
      closeEditor();
      showCard(def);
    } catch (e) {
      setSaving(false);
      setFailed(
        e instanceof MetricRefused
          ? e.issues.map(issueText).join(' ')
          : t('common.notSaved', { message: e instanceof Error ? e.message : String(e) }),
      );
    }
  };
  const openExisting = (def: MetricDef) => {
    closeEditor();
    void showCardOnLog(def);
  };

  const blockers: Blocker[] = SCREENS.flatMap((n) =>
    n === 4 ? [] : onScreen(n).flatMap((field) => (all.get(field) ?? []).map((text) => ({ screen: n, text }))),
  );
  const props = { form, change, problems: shown, today, onNext: next };
  const title = form.name.trim() || t('editor.newMetric');

  return (
    <dialog
      ref={dialog}
      className="editor"
      aria-labelledby="ed-heading"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={() => getEditorState().open && closeEditor()}
    >
      <div className="ed-top">
        <button
          className="iconbtn"
          type="button"
          aria-label={t('editor.back')}
          disabled={screen === 1}
          onClick={() => go((screen - 1) as Screen)}
        >
          ←
        </button>
        <div className="ed-where">
          <span data-user-text={form.name.trim() ? true : undefined}>{title}</span>
          <span className="hint">{t('editor.of', { n: screen, count: 4 })}</span>
        </div>
        <button className="iconbtn" type="button" aria-label={t('editor.close')} onClick={close}>
          ×
        </button>
      </div>
      <nav aria-label={t('editor.steps')}>
        <ol className="ed-steps">
          {SCREENS.map((n) => (
            <li key={n}>
              <button
                type="button"
                aria-current={n === screen ? 'step' : undefined}
                disabled={n > reached}
                onClick={() => go(n)}
              >
                {t('editor.step.' + n, { n })}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="ed-body">
        <h2 id="ed-heading" tabIndex={-1} ref={heading}>
          {t('editor.title.' + screen)}
        </h2>
        {screen === 1 ? <NameScreen {...props} onOpen={openExisting} /> : null}
        {screen === 2 ? <AnswerScreen {...props} /> : null}
        {screen === 3 ? <GoalScreen {...props} /> : null}
        {screen === 4 ? (
          <SaveScreen
            {...props}
            def={preview?.def ?? null}
            warnings={(preview?.warnings ?? []).map(issueText)}
            blockers={blockers}
            onGo={go}
          />
        ) : null}
      </div>
      <div className="ed-foot">
        {failed ? (
          <div className="ed-problem" role="alert">
            {failed}
          </div>
        ) : null}
        <span className="spacer" />
        {screen < 4 ? (
          <button className="primary" type="button" onClick={next}>
            {screen === 1 && form.name.trim() ? t('editor.create', { name: form.name.trim() }) : t('editor.next')}
          </button>
        ) : (
          <button className="primary" type="button" disabled={saving} onClick={() => void save()}>
            {saving ? t('common.saving') : t('common.save')}
          </button>
        )}
      </div>
    </dialog>
  );
}

/** After creating: its card on the Log, when the Log shows it. */
function showCard(def: MetricDef) {
  requestAnimationFrame(() => {
    const node = document.getElementById('card-' + def.metric.id);
    if (!node || node.closest('[hidden]')) return;
    scrollToView(node, 'center');
    node.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  });
}

/** A metric that already exists, opened from screen 1: its card on the Log (its editor, from step 5.4c). */
async function showCardOnLog(def: MetricDef) {
  await showView('today');
  showCard(def);
}
