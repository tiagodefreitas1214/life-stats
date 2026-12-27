// The step Save: the Log's own row for the metric as it would be saved, on a made-up day when it has a goal, and its line
// of Stats in words; then what is already filled in, each thing in a card: a day with nothing logged, the category and
// the icon, "Important", and what most metrics never need behind "Colour, first day and more". Editing, until the card
// that edits (S3b.9b), it asks from when a change that starts from a day applies, and lists what the edit will do.
import { colorVar, isColor } from '../colors';
import { categoryColor, DEFS, isArchived, nextSlotColor } from '../data';
import { t } from '../i18n';
import { addDays } from '../metrics/calendar';
import { isImportant, type MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import { Button } from '../parts/Button';
import { DateBox } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { BlankDayCard } from './BlankDayCard';
import { CategoryField } from './CategoryField';
import type { FieldLine } from './entries';
import { FieldProblems, inputId, NO_PROBLEMS, SwitchField } from './fields';
import { Fold } from './Fold';
import type { Form } from './form';
import { onMadeUpDay } from './goalLook';
import { sideWords, type GoalPreview } from './goalPreview';
import { Words } from './History';
import { IconField } from './IconField';
import { MORE_FIELDS, MoreFields } from './MoreFields';
import { goalLine, statsLine } from './preview';
import type { ScreenProps } from './screen';
import { TryRow } from './TryRow';

/** Something still in the way of saving, in words, and the screen to fix it on. */
export interface Blocker {
  screen: 1 | 2 | 3 | 4;
  text: string;
}

/** One thing the edit will do, in words; it may offer to start today instead. */
export interface Said {
  text: string;
  startToday?: boolean;
}

interface SaveProps extends ScreenProps {
  def: MetricDef | null;
  /** Editing: the metric's id (null for a new one), left out of the count of the other important metrics. */
  self: string | null;
  warnings: readonly string[];
  blockers: readonly Blocker[];
  onGo: (screen: 1 | 2 | 3 | 4) => void;
  /** The metric's days as stored: none for a new metric. */
  log: MetricLog;
  /** Editing: each field that will differ, before and after; what the edit will do; whether anything changes at all,
   * and whether it starts from a day. */
  lines: readonly FieldLine[];
  effects: readonly Said[];
  changed: boolean;
  dated: boolean;
  /** Editing: the goal's days judged again, when the edit changes a goal or a level's ranking. */
  goal: GoalPreview | null;
  /** Editing: the draft's goal differs from the one in force, so it may apply since the start. */
  goalEdited: boolean;
  /** Editing a metric in use (step 5.14a): archive or delete it, from the end of the screen; null otherwise. */
  onLifecycle: ((action: 'archive' | 'delete') => void) | null;
}

export function SaveScreen(props: SaveProps) {
  const { form, change, problems, today, def, warnings, blockers, onGo, edit, log } = props;
  const made = form.newCategory && form.categoryId === form.newCategory.id ? form.newCategory : null;
  // A category not saved yet has no place in the store: its own colour, or the one its place will give it.
  const madeColor = made ? (isColor(made.color) ? colorVar(made.color) : nextSlotColor()) : null;
  return (
    <>
      <Preview
        def={def}
        today={today}
        log={log}
        isNew={!edit}
        color={madeColor && def && !isColor(def.metric.color) ? madeColor : undefined}
      />
      {edit ? <Changes {...props} /> : null}
      {edit && props.dated ? <FromField {...props} /> : null}

      <BlankDayCard {...props} />
      <section className="surface cr-details" aria-labelledby="cr-looks">
        <h3 id="cr-looks">{t('editor.save.looks')}</h3>
        <CategoryField form={form} change={change} problems={problems} />
        <IconField name={form.name} value={form.icon} onChange={(icon) => change({ icon })} problems={problems} />
      </section>
      <section className="surface cr-details" aria-label={t('editor.save.important')}>
        <SwitchField
          field="important"
          on={form.important}
          label={t('editor.save.important')}
          hint={<ImportantHint form={form} self={props.self} />}
          onChange={(important) => change({ important })}
        />
      </section>
      <Fold fields={MORE_FIELDS} label={t('editor.save.more')} problems={problems} card>
        <MoreFields
          form={form}
          change={change}
          problems={problems}
          today={today}
          ofCategory={madeColor ?? categoryColor(form.categoryId)}
          self={props.self}
        />
      </Fold>

      {blockers.length || warnings.length ? (
        <section className="surface cr-details cr-before" aria-labelledby="cr-before">
          <h3 id="cr-before">{t('editor.save.before')}</h3>
          <ul>
            {blockers.map((b) => (
              <li key={b.screen + b.text} className="cr-blocker">
                <span>{b.text}</span>
                {b.screen === 4 ? null : (
                  <Button onClick={() => onGo(b.screen)}>
                    {t('editor.save.fix', { step: t('editor.step.' + b.screen) })}
                  </Button>
                )}
              </li>
            ))}
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <FieldProblems field="save" problems={problems} />
      {props.onLifecycle ? (
        <div className="cr-question-ways">
          <Button onClick={() => props.onLifecycle!('archive')}>{t('editor.save.archiveThis')}</Button>
          <Button kind="danger" onClick={() => props.onLifecycle!('delete')}>
            {t('editor.save.deleteThis')}
          </Button>
        </div>
      ) : null}
    </>
  );
}

interface PreviewProps {
  def: MetricDef | null;
  today: string;
  log: MetricLog;
  isNew: boolean;
  color: string | undefined;
}

/**
 * The metric's row, to press and move, and its line of Stats. A new one with a goal is on the made-up day of the step
 * Goal, still to answer, so the ring shows what it is for; one being edited is on today, with its own days.
 */
function Preview({ def, today, log, isNew, color }: PreviewProps) {
  if (!def)
    return (
      <section className="cr-preview" aria-label={t('editor.save.preview')}>
        <p className="hint">{t('editor.save.noPreview')}</p>
      </section>
    );
  const made = isNew ? onMadeUpDay(def, today) : null;
  const row = made
    ? { def: made.def, today: made.day, log: new Map([...made.log].filter(([day]) => day !== made.day)) }
    : { def, today, log };
  return (
    <section className="cr-preview" aria-label={t('editor.save.preview')}>
      <TryRow {...row} color={color} />
      <p className="hint">
        {statsLine(def, log, today)} · {goalLine(def, today)}
      </p>
    </section>
  );
}

/**
 * Editing, from when a change that starts from a day applies: today, or a day before it, from the first day on (the
 * planner refuses a day before the current measurement began, at this field).
 */
function FromField({ form, problems, today, edit, goalEdited }: SaveProps) {
  if (!edit) return null;
  const start = goalEdited && edit.choices.goalFrom === 'start';
  const picking = !start && edit.choices.from !== today;
  const earliest = isDay(form.firstDay) && form.firstDay < today ? form.firstDay : today;
  const yesterday = addDays(today, -1);
  return (
    <fieldset className="ed-field ed-question">
      <legend>{t('editor.edit.from')}</legend>
      <div className="ed-inline">
        <label className="ed-radio">
          <input
            type="radio"
            name="ed-from"
            checked={!picking && !start}
            onChange={() => edit.choose({ from: today, goalFrom: 'from' })}
          />
          <span>{t('editor.edit.fromToday')}</span>
        </label>
        <label className="ed-radio">
          <input
            type="radio"
            name="ed-from"
            checked={picking}
            disabled={earliest >= today}
            onChange={() => edit.choose({ from: yesterday < earliest ? earliest : yesterday, goalFrom: 'from' })}
          />
          <span>{t('editor.edit.fromDay')}</span>
        </label>
        {goalEdited ? (
          <label className="ed-radio">
            <input
              type="radio"
              name="ed-from"
              checked={start}
              onChange={() => edit.choose({ from: today, goalFrom: 'start' })}
            />
            <span>{t('editor.edit.fromStart')}</span>
          </label>
        ) : null}
        {picking ? (
          <DateBox
            id={inputId('from')}
            label={t('editor.edit.fromDate')}
            value={edit.choices.from}
            today={today}
            min={earliest}
            max={today}
            onChange={(from) => from && edit.choose({ from })}
          />
        ) : null}
      </div>
      {start ? <p className="hint">{t('editor.edit.fromStartHint')}</p> : null}
      <FieldProblems field="from" problems={isDay(edit.choices.from) ? problems : NO_PROBLEMS} />
    </fieldset>
  );
}

/**
 * Editing, right under the preview: each field that will differ, before and after, then everything the edit will
 * do, in words, with "Start today instead" where that avoids a loss of counting.
 */
function Changes({ today, edit, lines, effects, changed, goal }: SaveProps) {
  if (!changed) return <p className="hint ed-changes">{t('editor.edit.nothing')}</p>;
  if (!lines.length && !effects.length && !goal) return null;
  return (
    <section className="ed-changes" aria-labelledby="ed-changes-head">
      <div className="eyebrow" id="ed-changes-head">
        {t('editor.edit.changes')}
      </div>
      {lines.length ? (
        <ul className="hist-fields ed-fields">
          {lines.map((l) => (
            <li key={l.field}>
              <span className="hist-label">{l.label}:</span> <Words pieces={l.before} />
              {' → '}
              <Words pieces={l.after} />
            </li>
          ))}
        </ul>
      ) : null}
      <ul>
        {effects.map((e) => (
          <li key={e.text}>
            <span>{e.text}</span>
            {e.startToday && edit ? (
              <button className="textbtn" type="button" onClick={() => edit.choose({ from: today })}>
                {t('editor.edit.startToday')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {goal ? <GoalJudged goal={goal} /> : null}
    </section>
  );
}

/** What "Important" does; from the sixth important metric, a word against making everything important (it never
 * blocks the save). */
function ImportantHint({ form, self }: { form: Form; self: string | null }) {
  const others = form.important ? importantOthers(self) : 0;
  return (
    <>
      {t('editor.save.importantHint')}
      <span role="status">
        {others >= TOO_MANY_IMPORTANT ? ' ' + t('editor.save.tooImportant', { count: others }) : ''}
      </span>
    </>
  );
}

/** From this many other important metrics on, the sentence shows (step 5.10: "from the sixth one"). */
const TOO_MANY_IMPORTANT = 5;

/** How many metrics other than `self` are important and still asked for (not archived). */
const importantOthers = (self: string | null): number =>
  (DEFS?.metrics ?? []).filter((d) => d.metric.id !== self && isImportant(d) && !isArchived(d)).length;

/** The goal's days judged again: the streak now, the best, the periods met, and the Records rows that change. */
function GoalJudged({ goal }: { goal: GoalPreview }) {
  const line = (label: string, what: 'current' | 'best' | 'met') => (
    <li key={what}>
      <span className="hist-label">{label}:</span> {sideWords(goal.before, what)} → {sideWords(goal.after, what)}
    </li>
  );
  const met = goal.before?.met != null || goal.after?.met != null;
  return (
    <section className="ed-judged" aria-labelledby="ed-judged-head">
      <div className="eyebrow" id="ed-judged-head">
        {t('goalPreview.title')}
      </div>
      <ul className="hist-fields ed-fields">
        {line(t('goalPreview.current'), 'current')}
        {line(t('goalPreview.best'), 'best')}
        {met ? line(t('goalPreview.met'), 'met') : null}
        {goal.records.map((r) => (
          <li key={r.label}>
            <span className="hist-label">{r.label}:</span> {r.before} → {r.after}
          </li>
        ))}
      </ul>
      {goal.restarts ? <p className="hint">{t('goalPreview.restarts')}</p> : null}
    </section>
  );
}
