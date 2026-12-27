// The card that edits a metric (session 3b): everything in view, each line with what the metric is now, or, once
// changed, before and after. A line opens that part of the form alone, with the way back, and nothing is saved until
// the end. Under the lines, "Before saving" says what the edit will do and asks from when it applies; then History,
// Archive and Delete. A mistake is said on its line, and at its field once open. It is the creator's form and its
// screens (form.ts), and the edit goes through the repository's own planner, as the save will.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { colorVar, isColor } from '../colors';
import { Named } from '../components/Named';
import { closesWith, useModal } from '../components/useModal';
import {
  categoryColor,
  categoryLabel,
  metricLog,
  metricVars,
  nextSlotColor,
  repository,
  today as todayOf,
} from '../data';
import { language, t } from '../i18n';
import { lineText, logSource, rowLine } from '../log/line';
import { RowDrawing } from '../log/MetricRow';
import type { MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import type { Day } from '../model/types';
import { Button, IconButton } from '../parts/Button';
import { OpenRow, OpenRows } from '../parts/OpenRow';
import { isDay } from '../parts/readDate';
import { draftOf, fieldsChanged } from '../repository/edit';
import type { EditChoices, MetricDraft } from '../repository/types';
import { asShown } from '../templates/names';
import { useStore } from '../useStore';
import { AnswerScreen } from './AnswerScreen';
import { BeforeSaving } from './BeforeSaving';
import { BlankDayCard } from './BlankDayCard';
import {
  iconOf,
  isWhole,
  linesByPart,
  nowSaid,
  partOfField,
  PARTS,
  pastTooSaid,
  touchedParts,
  withoutParts,
} from './card';
import type { Part } from './card';
import { CategoryField } from './CategoryField';
import { ColorField } from './ColorField';
import { effectsOf, isDated, type Effect } from './effects';
import type { FieldLine, Piece } from './entries';
import { Field, inputId, NotesContext, TextBox } from './fields';
import { formOfDraft, withChange, type Form } from './form';
import { goalPreview } from './goalPreview';
import { GoalScreen } from './GoalScreen';
import { IconField } from './IconField';
import { ImportantField } from './ImportantField';
import { askDelete, changeNow } from './lifecycle';
import { madeOf } from './made';
import { MoreFields } from './MoreFields';
import { closeEditor, openHistory, type Editing } from './open';
import { goalSaid, previewEdit, statsLine } from './preview';
import { categoryOf, issueText, say } from './say';
import type { ScreenProps } from './screen';
import { useMetricForm } from './useMetricForm';
import { MAX_NAME } from '../metrics/validate';

export function EditCard({ context, def: before }: Editing & { def: MetricDef }) {
  useStore(); // the categories and the other metrics can change while it is open
  const today = todayOf();
  const [opened] = useState(() => formOfDraft(draftOf(before), today));
  const [form, setForm] = useState(opened);
  const [choices, setChoices] = useState<EditChoices>({ from: today });
  const [part, setPart] = useState<Part | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const log = metricLog(before.metric.id);

  // ---------------------------------------------------------- what the form makes, through the planner
  const base = opened.base!;
  const applied = (draft: MetricDraft): EditChoices => {
    // A change that applies to every day has no "from", and a day typed that isn't one waits: the planner gets today.
    const from = isDated(base, draft, choices) && isDay(choices.from) ? choices.from : today;
    return { ...choices, from };
  };
  const planned = (draft: MetricDraft, as = applied(draft)) => previewEdit(before, draft, as, context, today);
  const { draft, preview, def, problems } = madeOf(form, planned);
  const dated = !!draft && isDated(base, draft, choices);
  if (dated && !isDay(choices.from)) problems.set('from', [t('date.unclear')]);
  const touched = touchedParts(form, opened);
  const wrong = new Set([...problems.keys()].map(partOfField).filter((p): p is Part => p !== null));
  // Those parts as they were, so the others still say what changes; a goal is on the answer's own measure.
  const waiting = new Set<Part>(wrong.has('answer') ? [...wrong, 'goal'] : wrong);
  const rest = wrong.size ? madeOf(withoutParts(form, opened, waiting), planned).def : def;

  // As the page shows a metric: a template's words in the page's language where it follows them.
  const asSeen = (d: MetricDef) => asShown(d, language());
  const was = asSeen(before);
  const now = asSeen(rest ?? before);
  // A category made here is named by what was typed, before it is saved.
  const made = form.newCategory;
  const inCategory = (id: string | null): Piece => {
    if (!made || id !== made.id) return categoryOf(id);
    const typed = made.name.trim();
    return typed ? { text: typed, user: true } : { text: categoryLabel({ ...made, key: made.key ?? null }) };
  };
  const lines = linesByPart(was, now, today, inCategory);
  const changed = PARTS.filter((p) => lines.has(p) || (waiting.has(p) && touched.includes(p)));

  // ---------------------------------------------------------- what the edit will do
  const whole = wrong.size ? null : (preview?.def ?? null);
  const effects: Effect[] =
    draft && whole
      ? effectsOf({
          before,
          after: whole,
          base,
          draft,
          choices: applied(draft),
          log,
          hasValues: context.hasValues,
          today,
          categoryName: (id) => inCategory(id).text,
        })
      : [];
  const goalEdited = !!draft && fieldsChanged(base, draft).some((f) => f.field === 'goal');
  /** What "The past too" would do, worked out only when the goal changed. */
  const pastToo = () => {
    const since = planned(draft!, { ...applied(draft!), from: today, goalFrom: 'start' }).def;
    return pastTooSaid(since && goalPreview(before, since, log, today), log.size > 0);
  };
  const oldGoal = goalSaid(was, today);

  // ---------------------------------------------------------- moving about
  /** The line that opened the part on screen: the focus goes back to it. */
  const from = useRef<Part | null>(null);
  const back = () => {
    from.current = part;
    setPart(null);
  };
  const {
    saving,
    failed,
    setFailed,
    mayDiscard,
    close,
    back: escape,
    save,
  } = useMetricForm({
    typed: touched.length > 0,
    escape: part && back,
  });
  useModal(dialog, heading);
  /** The part whose heading had the focus last. Kept, not whether this ran before: StrictMode runs it twice. */
  const focused = useRef(part);
  useEffect(() => {
    if (focused.current === part) return;
    focused.current = part;
    if (part) heading.current?.focus();
    else document.getElementById('edit-' + from.current)?.focus();
  }, [part]);

  const change = (patch: Partial<Form>) => {
    setForm((f) => withChange(f, patch));
    setFailed('');
  };
  const choose = (patch: Partial<EditChoices>) => {
    setChoices((c) => ({ ...c, ...patch }));
    setFailed('');
  };
  const onSave = () => {
    const field = [...problems.keys()][0];
    if (field !== undefined) {
      setPart(partOfField(field));
      // Once that part is drawn.
      setTimeout(() => document.getElementById(inputId(field))?.focus());
      return;
    }
    if (draft && changed.length)
      void save(draft, () => repository().editMetric(before.metric.id, draft, applied(draft)));
  };
  /** History, Archive or Delete: with changes not saved, it asks first whether to leave them. */
  const leaveTo = async (what: 'history' | 'archive' | 'delete') => {
    const { name } = was.metric;
    const question = {
      title: t('editor.save.unsavedTitle'),
      text: t('editor.save.unsavedText', { name }),
      names: [name],
      action: t('editor.save.' + what + 'Unsaved'),
      safe: t('editor.discard.keep'),
    };
    if (!(await mayDiscard(question))) return;
    if (what === 'history') return void openHistory(before.metric.id);
    closeEditor();
    if (what === 'archive') void changeNow(was, 'archive', { focus: true });
    else void askDelete({ metric: before.metric.id });
  };

  const madeColor =
    made && form.categoryId === made.id ? (isColor(made.color) ? colorVar(made.color) : nextSlotColor()) : null;
  const color = madeColor && !isColor(now.metric.color) ? madeColor : undefined;
  const edit = { choices, choose, hasValues: context.hasValues };
  const props: ScreenProps = { form, change, problems, today, onNext: back, edit };
  const warnings = (changed.length && preview?.warnings) || [];
  const notes = new Map<string, string[]>();
  const note = (field: string, text: string) => notes.set(field, [...(notes.get(field) ?? []), text]);
  for (const w of warnings) note(w.field, issueText(w));
  for (const e of effects) note(e.field, say(e.key, e.values));

  return (
    <dialog ref={dialog} className="creator" aria-labelledby="ed-title" {...closesWith(escape)}>
      <div className="cr-head">
        <div className="cr-title" id="ed-title">
          <Named text={t('editor.card.title', { name: was.metric.name })} names={[was.metric.name]} />
        </div>
        <IconButton icon="x" label={t('editor.close')} onClick={() => void close()} />
      </div>
      <NotesContext.Provider value={notes}>
        {/* Each part starts from its top. */}
        <div className="cr-body ed-body" key={part}>
          {part ? (
            <>
              <h2 id="ed-heading" tabIndex={-1} ref={heading}>
                {t('editor.card.' + part)}
              </h2>
              {partShown(part)}
            </>
          ) : (
            <>
              <h2 id="ed-heading" className="vh" tabIndex={-1} ref={heading}>
                {t('editor.card.all')}
              </h2>
              <Now def={now} log={log} today={today} color={color} />
              <OpenRows>
                {PARTS.map((p) => (
                  <OpenRow
                    key={p}
                    id={'edit-' + p}
                    icon={iconOf(p, now)}
                    name={t('editor.card.' + p)}
                    data-changed={changed.includes(p) || undefined}
                    onClick={() => setPart(p)}
                  >
                    <PartSays
                      problems={[...problems].flatMap(([field, said]) => (partOfField(field) === p ? said : []))}
                      lines={lines.get(p)}
                      waits={waiting.has(p) && touched.includes(p)}
                      now={nowSaid(p, now, today, inCategory)}
                    />
                  </OpenRow>
                ))}
              </OpenRows>
              <BeforeSaving
                edit={edit}
                today={today}
                problems={problems}
                dated={dated && !wrong.size}
                firstDay={form.firstDay}
                pastKeeps={
                  !goalEdited
                    ? t('editor.edit.pastStays')
                    : oldGoal
                      ? t('editor.edit.pastKeeps', { goal: oldGoal })
                      : t('editor.edit.pastNone')
                }
                pastToo={goalEdited && !wrong.size ? pastToo() : null}
                effects={effects.map((e) => ({ text: say(e.key, e.values), startToday: e.startToday }))}
                warnings={warnings.map(issueText)}
                goal={whole && goalPreview(before, whole, log, today)}
              />
              <div className="cr-question-ways">
                <Button icon="rotate-ccw-clock" onClick={() => void leaveTo('history')}>
                  {t('history.open')}
                </Button>
                {before.metric.state === 'active' ? (
                  <>
                    <Button icon="archive" onClick={() => void leaveTo('archive')}>
                      {t('lifecycle.archive')}
                    </Button>
                    <Button kind="danger" icon="trash" onClick={() => void leaveTo('delete')}>
                      {t('menu.delete')}
                    </Button>
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      </NotesContext.Provider>
      <div className="cr-foot">
        {failed || problems.has('save') ? (
          <div className="ed-problem" role="alert">
            {failed || problems.get('save')!.join(' ')}
          </div>
        ) : null}
        {part ? (
          <>
            <Button kind="line" onClick={back}>
              {t('editor.back')}
            </Button>
            <p className="hint">{t('editor.card.foot')}</p>
          </>
        ) : (
          <>
            <Button kind="line" onClick={() => void close()}>
              {t('editor.discard.action')}
            </Button>
            <Button kind="main" saving={saving} disabled={!changed.length} onClick={onSave}>
              {saving
                ? t('common.saving')
                : changed.length
                  ? t('editor.card.save', { count: changed.length })
                  : t('common.save')}
            </Button>
          </>
        )}
      </div>
    </dialog>
  );

  /** One part of the form alone, as the creator asks it. */
  function partShown(p: Part): ReactNode {
    switch (p) {
      case 'name':
        return (
          <section className="surface cr-details">
            <Field field="name" label={t('editor.name.label')} problems={problems}>
              <TextBox
                field="name"
                value={form.name}
                onChange={(name) => change({ name })}
                problems={problems}
                maxLength={MAX_NAME}
                userText
                onEnter={back}
              />
            </Field>
          </section>
        );
      case 'answer':
        return <AnswerScreen {...props} def={def && asSeen(def)} log={log} color={color} />;
      case 'goal':
        return <GoalScreen {...props} def={preview?.def ? asSeen(preview.def) : null} />;
      case 'blank':
        return <BlankDayCard {...props} def={now} />;
      case 'looks':
        return (
          <section className="surface cr-details">
            <CategoryField {...props} />
            <IconField {...props} name={form.name} value={form.icon} onChange={(icon) => change({ icon })} />
            <ColorField
              value={form.color}
              onChange={(picked) => change({ color: picked })}
              categoryColor={madeColor ?? categoryColor(form.categoryId)}
              problems={problems}
            />
          </section>
        );
      case 'more':
        return (
          <>
            <ImportantField form={form} change={change} self={before.metric.id} />
            <section className="surface cr-details">
              <MoreFields {...props} self={before.metric.id} />
            </section>
          </>
        );
    }
  }
}

/** The metric as it will be: its ring and its line, on today and its own days, and its line of Stats. */
function Now({ def, log, today, color }: { def: MetricDef; log: MetricLog; today: Day; color?: string }) {
  const line = rowLine(def, today, undefined, logSource(log, today));
  return (
    <section className="cr-preview" aria-label={t('editor.save.preview')}>
      <div className="cr-look" style={color ? ({ '--cat': color } as CSSProperties) : metricVars(def)}>
        <RowDrawing line={line} icon={def.metric.icon} />
        <span>
          <b data-user-text>{def.metric.name}</b>
          <span>{lineText(line)}</span>
        </span>
      </div>
      <p className="hint">{statsLine(def, log, today)}</p>
    </section>
  );
}

interface PartSaysProps {
  problems: readonly string[];
  lines: readonly FieldLine[] | undefined;
  /** It changed, and shows once the answer it is measured in is right. */
  waits: boolean;
  now: readonly Piece[];
}

/** Under a line's name: what is wrong in it, else what changes, before and after, else what it is now. */
function PartSays({ problems, lines, waits, now }: PartSaysProps) {
  if (problems.length)
    return problems.map((text) => (
      <span key={text} className="ed-problem">
        {text}
      </span>
    ));
  if (lines)
    return lines.map((l) => (
      <span key={l.field} className="card-change">
        {isWhole(l.field) ? null : l.label + ': '}
        <span className="vh">{t('editor.card.was')} </span>
        <s>
          <Pieces of={l.before} />
        </s>{' '}
        <span aria-hidden="true">→</span> <span className="vh">{t('editor.card.is')} </span>
        <strong>
          <Pieces of={l.after} />
        </strong>
      </span>
    ));
  return <span>{waits ? t('editor.goal.lookWaits') : <Pieces of={now} />}</span>;
}

const Pieces = ({ of }: { of: readonly Piece[] }) =>
  of.map((p, i) => (
    <span key={i} data-user-text={p.user}>
      {p.text}
    </span>
  ));
