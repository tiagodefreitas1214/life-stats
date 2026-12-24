// Screen 2: how will you answer each day? Four answers, each with the Log's own control to try from the start; the
// one picked opens its details inside its own card, as screen 3's goals do: its two words, a unit with its decimals
// and +1 step and limits, a rating's range and step, or the levels in order. A rating, or an amount between two limits,
// also says how it looks on the Log. Editing, a new unit asks whether it is
// the same unit written differently or one of another size; a stored level is retired rather than removed; levels in
// another order, once something is logged, ask whether only their order on screen changes or their ranking too.
import { useId, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { MetricRow } from '../log/MetricRow';
import { cardOf, howAnswered, opensInRow, shownOf } from '../log/model';
import type { MetricDef } from '../metrics/defs';
import { readDays } from '../metrics/reading';
import { LEVELS, MAX_DECIMALS, MAX_UNIT } from '../metrics/validate';
import { newId } from '../model/ids';
import type { Day } from '../model/types';
import { IconButton } from '../parts/Button';
import type { Answer } from '../repository/types';
import { Choice, Field, FieldProblems, inputId, TextBox, type Problems } from './fields';
import {
  ANSWERS,
  blankChoices,
  blankStart,
  controlQuestion,
  decimalsToFit,
  draftOfForm,
  isTimeAmount,
  liveLevels,
  newForm,
  pickControl,
  type AnswerKind,
  type Form,
  type LevelForm,
} from './form';
import { previewOf } from './preview';
import type { EditProps, ScreenProps } from './screen';

/** The metric an answer would make, to try its control: the form's details of it, or its defaults if they don't fit. */
export function sampleDef(form: Form, kind: AnswerKind, today: Day): MetricDef | null {
  const name = t('editor.answer.try', { answer: t('editor.answer.' + kind) });
  // What a day with nothing logged shows: one this answer offers (a new form's "No" is a yes/no's, not a rating's).
  const blank = (f: Form) => {
    const as = { answer: kind, plusOne: f.plusOne };
    return blankChoices(as).includes(f.whenBlank) ? f.whenBlank : blankStart(as);
  };
  const as = (f: Form) =>
    draftOfForm({
      ...f,
      base: null,
      name,
      answer: kind,
      answerPicked: true,
      goal: null,
      required: false,
      whenBlank: blank(f),
    });
  const own = as(form).draft;
  const def = own ? previewOf(own, today).def : null;
  if (def) return def;
  const fallback = as(newForm(name, today)).draft;
  return fallback ? previewOf(fallback, today).def : null;
}

export function AnswerScreen({ form, change, problems, today, edit }: ScreenProps) {
  const details = { form, change, problems, edit };
  return (
    <>
      <div className="ed-answers" role="radiogroup" aria-labelledby="ed-heading">
        {ANSWERS.map((kind) => (
          <AnswerOption
            key={kind}
            kind={kind}
            form={form}
            today={today}
            onPick={() => change({ answer: kind, answerPicked: true })}
          >
            <section className="ed-details" aria-label={t('editor.answer.details')}>
              {kind === 'bool' ? <YesNoDetails {...details} /> : null}
              {kind === 'number' ? <AmountDetails {...details} /> : null}
              {kind === 'scale' ? <RatingDetails {...details} /> : null}
              {kind === 'level' ? <LevelDetails {...details} /> : null}
            </section>
          </AnswerOption>
        ))}
      </div>
      <FieldProblems field="answer" problems={problems} />
    </>
  );
}

/** True when the stored levels are in another order on screen than in the metric. */
function reordered(form: Form): boolean {
  const base = form.base?.levels ?? [];
  const ids = new Set(base.map((l) => l.id));
  return (
    base.map((l) => l.id).join() !==
    form.levels
      .filter((l) => ids.has(l.id))
      .map((l) => l.id)
      .join()
  );
}

/** One answer: its radio, what it is for, and its control to try (trying it picks it). */
interface OptionProps {
  kind: AnswerKind;
  form: Form;
  today: Day;
  onPick: () => void;
  /** Its details, shown inside it once it is picked. */
  children: ReactNode;
}

function AnswerOption({ kind, form, today, onPick, children }: OptionProps) {
  const picked = form.answerPicked && form.answer === kind;
  const def = sampleDef(form, kind, today);
  return (
    <div className={'ed-answer' + (picked ? ' on' : '')}>
      <label className="ed-radio">
        <input type="radio" name="ed-answer" value={kind} checked={picked} onChange={onPick} />
        <span>
          <b>{t('editor.answer.' + kind)}</b>
          <span className="hint">{t('editor.answer.' + kind + 'Hint')}</span>
        </span>
      </label>
      {/* Not on one that must be answered, nor with both words: there a no is answered too. */}
      {kind === 'bool' && !form.required && !(form.yesLabel.trim() && form.noLabel.trim()) ? <YesNoHelp /> : null}
      {def ? (
        <div className="ed-try" onClickCapture={() => !picked && onPick()}>
          <TryControl def={def} today={today} />
        </div>
      ) : null}
      {picked ? children : null}
    </div>
  );
}

/** Behind an "i": "Tap when you did it. A day you don't tap counts as no.", as the Log says under the first one. */
function YesNoHelp() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <IconButton
        icon="info"
        className="ed-help"
        label={t('editor.answer.how')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      />
      <p id={id} className="hint" hidden={!open}>
        {t('log.yesNoHelp')}
      </p>
    </>
  );
}

/** How a metric not saved yet is answered on the Log: it can be pressed and typed in, and nothing is stored. */
export function TryControl({ def, today }: { def: MetricDef; today: Day }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const [open, setOpen] = useState<boolean | null>(null);
  const card = cardOf(def, today, readDays(def, today, today, new Map(), today)[0]);
  if (!card) return null;
  const draft = answer === undefined ? {} : { [def.metric.id]: answer };
  return (
    <MetricRow
      card={card}
      shown={shownOf(card, draft)}
      touched={answer !== undefined}
      line={null}
      // What opens in the row starts open here: it is what the question looks like.
      open={open ?? opensInRow(howAnswered(card))}
      onOpen={setOpen}
      onChange={setAnswer}
    />
  );
}

interface DetailsProps {
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
  edit: EditProps | null;
}

/**
 * Editing an amount whose unit's text changed: the same unit written differently (shown so on every day), or a unit
 * of another size (a new measurement from a day). The planner refuses the edit until it is answered.
 */
function UnitQuestion({ form, edit }: DetailsProps) {
  const was = form.base?.answer;
  if (!edit || !was || was.type !== 'number' || (was.unit ?? '').trim() === form.unit.trim()) return null;
  return (
    <fieldset className="ed-field ed-question">
      <legend>
        {t('editor.edit.unitQuestion', { was: (was.unit ?? '').trim() || '–', now: form.unit.trim() || '–' })}
      </legend>
      {(['spelling', 'size'] as const).map((unit) => (
        <label key={unit} className="ed-radio">
          <input
            type="radio"
            name="ed-unit-question"
            checked={edit.choices.unit === unit}
            onChange={() => edit.choose({ unit })}
          />
          <span>{t('editor.edit.unit.' + unit)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * How the question looks on the Log: a bar, a number, or a button per value. One comes already picked, by how many
 * values the range has, and the control to try above shows each as it is picked. Asked only where there is a choice.
 */
function ControlQuestion({ form, change, problems }: DetailsProps) {
  const question = controlQuestion(form);
  if (!question) return null;
  return (
    <fieldset className="ed-field">
      <legend>{t('editor.answer.control')}</legend>
      <div className="ed-inline">
        {question.choices.map((control) => (
          <label key={control} className="ed-radio">
            <input
              type="radio"
              name="ed-control"
              checked={question.picked === control}
              onChange={() => change(pickControl(form, control))}
            />
            <span>{t('editor.answer.controls.' + control)}</span>
          </label>
        ))}
      </div>
      <FieldProblems field="control" problems={problems} />
    </fieldset>
  );
}

function YesNoDetails({ form, change, problems }: DetailsProps) {
  return (
    <div className="formrow">
      <Field field="yesLabel" label={t('editor.answer.yesLabel')} problems={problems}>
        <TextBox
          field="yesLabel"
          value={form.yesLabel}
          onChange={(yesLabel) => change({ yesLabel })}
          problems={problems}
          placeholder={t('log.done')}
          userText
          maxLength={30}
        />
      </Field>
      <Field field="noLabel" label={t('editor.answer.noLabel')} problems={problems}>
        <TextBox
          field="noLabel"
          value={form.noLabel}
          onChange={(noLabel) => change({ noLabel })}
          problems={problems}
          placeholder={t('log.notDone')}
          userText
          maxLength={30}
        />
      </Field>
    </div>
  );
}

function AmountDetails(props: DetailsProps) {
  const { form, change, problems } = props;
  const hm = isTimeAmount(form);
  // Leaving the step or "Each +1 adds", Decimals rises to what it needs: every value − and + reach can be saved.
  const leave = () => {
    const fit = decimalsToFit(form);
    if (fit) change(fit);
  };
  // "As typed" only for a metric stored so: a new one picks how many.
  const asTyped = form.decimals === null || form.base?.answer.decimals === null;
  const decimals = [
    ...(asTyped ? [{ value: '', label: t('editor.answer.decimalsAny') }] : []),
    ...Array.from({ length: MAX_DECIMALS + 1 }, (_, i) => ({
      value: String(i),
      label: t('editor.answer.decimalsN', { count: i }),
    })),
  ];
  return (
    <>
      <div className="formrow">
        <Field field="unit" label={t('editor.answer.unit')} problems={problems} hint={t('editor.answer.unitHint')}>
          <TextBox
            field="unit"
            value={form.unit}
            onChange={(unit) => change({ unit })}
            problems={problems}
            maxLength={MAX_UNIT}
            userText
            placeholder={t('editor.answer.unitPlaceholder')}
          />
        </Field>
        <Field field="decimals" label={t('editor.answer.decimals')} problems={problems}>
          <Choice
            field="decimals"
            value={form.decimals === null ? '' : String(form.decimals)}
            options={decimals}
            onChange={(v) => change({ decimals: v === '' ? null : Number(v) })}
          />
        </Field>
        {form.plusOne ? null : (
          <Field
            field="amountStep"
            label={t('editor.answer.step')}
            problems={problems}
            hint={t('editor.answer.stepHint')}
          >
            <TextBox
              field="amountStep"
              number
              time={hm}
              value={form.amountStep}
              onChange={(amountStep) => change({ amountStep })}
              onLeave={leave}
              problems={problems}
              placeholder={hm ? '1:00' : '1'}
            />
          </Field>
        )}
      </div>
      <UnitQuestion {...props} />
      <fieldset className="ed-field">
        <legend>{t('editor.answer.input')}</legend>
        <div className="ed-inline">
          <label className="ed-radio">
            <input type="radio" name="ed-input" checked={!form.plusOne} onChange={() => change({ plusOne: false })} />
            <span>{t('editor.answer.typed')}</span>
          </label>
          <label className="ed-radio">
            <input type="radio" name="ed-input" checked={form.plusOne} onChange={() => change({ plusOne: true })} />
            <span>{t('editor.answer.plusOne')}</span>
          </label>
        </div>
        <FieldProblems field="plusOne" />
      </fieldset>
      {form.plusOne ? (
        <Field field="increment" label={t('editor.answer.increment')} problems={problems}>
          <TextBox
            field="increment"
            number
            value={form.increment}
            onChange={(increment) => change({ increment })}
            onLeave={leave}
            problems={problems}
          />
        </Field>
      ) : null}
      <div className="formrow">
        <Field field="min" label={t('editor.answer.min')} problems={problems}>
          <TextBox
            field="min"
            number
            value={form.min}
            onChange={(min) => change({ min })}
            problems={problems}
            placeholder={t('editor.answer.noLimit')}
          />
        </Field>
        <Field field="max" label={t('editor.answer.max')} problems={problems}>
          <TextBox
            field="max"
            number
            value={form.max}
            onChange={(max) => change({ max })}
            problems={problems}
            placeholder={t('editor.answer.noLimit')}
          />
        </Field>
      </div>
      <ControlQuestion {...props} />
    </>
  );
}

function RatingDetails(props: DetailsProps) {
  const { form, change, problems } = props;
  return (
    <>
      <div className="formrow">
        <Field field="low" label={t('editor.answer.low')} problems={problems}>
          <TextBox field="low" number value={form.low} onChange={(low) => change({ low })} problems={problems} />
        </Field>
        <Field field="high" label={t('editor.answer.high')} problems={problems}>
          <TextBox field="high" number value={form.high} onChange={(high) => change({ high })} problems={problems} />
        </Field>
        <Field field="step" label={t('editor.answer.step')} problems={problems}>
          <TextBox
            field="step"
            number
            value={form.step}
            onChange={(step) => change({ step })}
            problems={problems}
            placeholder="1"
          />
        </Field>
      </div>
      <ControlQuestion {...props} />
      <div className="formrow">
        <Field field="lowLabel" label={t('editor.answer.lowLabel')} problems={problems}>
          <TextBox
            field="lowLabel"
            value={form.lowLabel}
            onChange={(lowLabel) => change({ lowLabel })}
            problems={problems}
            userText
            maxLength={30}
            placeholder={t('editor.answer.optional')}
          />
        </Field>
        <Field field="highLabel" label={t('editor.answer.highLabel')} problems={problems}>
          <TextBox
            field="highLabel"
            value={form.highLabel}
            onChange={(highLabel) => change({ highLabel })}
            problems={problems}
            userText
            maxLength={30}
            placeholder={t('editor.answer.optional')}
          />
        </Field>
      </div>
    </>
  );
}

/**
 * The levels in order: each with a name and an optional description, moved up or down, removed, or added. Editing, a
 * stored level is retired instead (the days that used it keep it) and can be offered again.
 */
function LevelDetails({ form, change, problems, edit: editing }: DetailsProps) {
  const levels = form.levels;
  const stored = new Set(form.base?.levels.map((l) => l.id) ?? []);
  const offered = liveLevels(form).length;
  const set = (next: LevelForm[]) => change({ levels: next });
  const edit = (i: number, patch: Partial<LevelForm>) => set(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: -1 | 1) => {
    const next = levels.slice();
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    set(next);
  };
  return (
    <div className="ed-field">
      <div className="ed-label" id="ed-levels-label">
        {t('editor.answer.levels')}
      </div>
      <div className="hint">{t('editor.answer.levelsHint')}</div>
      <ol className="ed-levels" aria-labelledby="ed-levels-label">
        {levels.map((l, i) => {
          const field = 'level:' + l.id;
          const n = i + 1;
          return (
            <li key={l.id} className={l.retired ? 'retired' : undefined}>
              {l.retired ? <div className="hint">{t('editor.answer.levelRetired')}</div> : null}
              <div className="ed-levelrow">
                <TextBox
                  field={field}
                  value={l.name}
                  onChange={(name) => edit(i, { name })}
                  problems={problems}
                  userText
                  maxLength={40}
                  label={t('editor.answer.levelName', { n })}
                />
                <TextBox
                  field={field + '-hint'}
                  value={l.hint}
                  onChange={(hint) => edit(i, { hint })}
                  problems={problems}
                  userText
                  maxLength={80}
                  label={t('editor.answer.levelDescription', { n })}
                  placeholder={t('editor.answer.levelHintPlaceholder')}
                />
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={t('editor.answer.levelUp', { n })}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <UiIcon name="arrow-up" />
                </button>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={t('editor.answer.levelDown', { n })}
                  disabled={i === levels.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <UiIcon name="arrow-down" />
                </button>
                {!stored.has(l.id) ? (
                  <button
                    className="iconbtn"
                    type="button"
                    aria-label={t('editor.answer.levelRemove', { n })}
                    disabled={offered <= LEVELS.min}
                    onClick={() => set(levels.filter((_, j) => j !== i))}
                  >
                    <UiIcon name="x" />
                  </button>
                ) : l.retired ? (
                  <button
                    className="textbtn"
                    type="button"
                    aria-label={t('editor.answer.levelBackN', { n })}
                    onClick={() => edit(i, { retired: false })}
                  >
                    {t('editor.answer.levelBack')}
                  </button>
                ) : (
                  <button
                    className="textbtn"
                    type="button"
                    aria-label={t('editor.answer.levelRetireN', { n })}
                    disabled={offered <= LEVELS.min}
                    onClick={() => edit(i, { retired: true })}
                  >
                    {t('editor.answer.levelRetire')}
                  </button>
                )}
              </div>
              <FieldProblems field={field} problems={problems} />
            </li>
          );
        })}
      </ol>
      <FieldProblems field="levels" problems={problems} />
      <button
        className="textbtn"
        type="button"
        id={inputId('levels')}
        disabled={offered >= LEVELS.max}
        onClick={() => set([...levels, { id: newId(), name: '', hint: '', retired: false, key: null }])}
      >
        <UiIcon name="plus" lead />
        {t('editor.answer.addLevel')}
      </button>
      {editing?.hasValues && reordered(form) ? (
        <fieldset className="ed-field ed-question">
          <legend>{t('editor.edit.orderQuestion')}</legend>
          {(['screen', 'ranking'] as const).map((levelOrder) => (
            <label key={levelOrder} className="ed-radio">
              <input
                type="radio"
                name="ed-order-question"
                checked={(editing.choices.levelOrder ?? 'screen') === levelOrder}
                onChange={() => editing.choose({ levelOrder })}
              />
              <span>{t('editor.edit.order.' + levelOrder)}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
