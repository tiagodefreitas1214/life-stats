// Screen 2: how will you answer each day? Four answers, each with the Log's own control to try, then only the details
// of the one picked: its two words, a unit with its decimals and +1 step and limits, a rating's range and step, or
// the levels in order.
import { useState } from 'react';
import { t } from '../i18n';
import { Control } from '../log/controls';
import { cardOf, shownOf } from '../log/model';
import type { MetricDef } from '../metrics/defs';
import { readDays } from '../metrics/reading';
import { LEVELS, MAX_DECIMALS, MAX_UNIT } from '../metrics/validate';
import { newId } from '../model/ids';
import type { Day } from '../model/types';
import type { Answer } from '../repository/types';
import { Choice, Field, FieldProblems, inputId, TextBox, type Problems } from './fields';
import { ANSWERS, draftOfForm, newForm, type AnswerKind, type Form, type LevelForm } from './form';
import { previewOf } from './preview';
import type { ScreenProps } from './screen';

/** The metric an answer would make, to try its control: the form's details of it, or its defaults if they don't fit. */
export function sampleDef(form: Form, kind: AnswerKind, today: Day): MetricDef | null {
  const name = t('editor.answer.try', { answer: t('editor.answer.' + kind) });
  const as = (f: Form) => draftOfForm({ ...f, name, answer: kind, answerPicked: true, goal: null, required: false });
  const own = as(form).draft;
  const def = own ? previewOf(own, today).def : null;
  if (def) return def;
  const fallback = as(newForm(name, today)).draft;
  return fallback ? previewOf(fallback, today).def : null;
}

export function AnswerScreen({ form, change, problems, today }: ScreenProps) {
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
          />
        ))}
      </div>
      <FieldProblems field="answer" problems={problems} />
      {form.answerPicked ? (
        <section className="ed-details" aria-label={t('editor.answer.details')}>
          {form.answer === 'bool' ? <YesNoDetails form={form} change={change} problems={problems} /> : null}
          {form.answer === 'number' ? <AmountDetails form={form} change={change} problems={problems} /> : null}
          {form.answer === 'scale' ? <RatingDetails form={form} change={change} problems={problems} /> : null}
          {form.answer === 'level' ? <LevelDetails form={form} change={change} problems={problems} /> : null}
        </section>
      ) : null}
    </>
  );
}

/** One answer: its radio, what it is for, and its control to try (trying it picks it). */
function AnswerOption({ kind, form, today, onPick }: { kind: AnswerKind; form: Form; today: Day; onPick: () => void }) {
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
      {def ? (
        <div className="ed-try" onClickCapture={() => !picked && onPick()}>
          <TryControl def={def} today={today} />
        </div>
      ) : null}
    </div>
  );
}

/** The Log's control for a metric not saved yet: it can be pressed and typed in, and nothing is stored. */
export function TryControl({ def, today }: { def: MetricDef; today: Day }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const card = cardOf(def, today, readDays(def, today, today, new Map(), today)[0]);
  if (!card) return null;
  const draft = answer === undefined ? {} : { [def.metric.id]: answer };
  return <Control card={card} shown={shownOf(card, draft)} onChange={setAnswer} />;
}

interface DetailsProps {
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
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

function AmountDetails({ form, change, problems }: DetailsProps) {
  const decimals = Array.from({ length: MAX_DECIMALS + 1 }, (_, i) => ({
    value: String(i),
    label: t('editor.answer.decimalsN', { count: i }),
  }));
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
            value={String(form.decimals)}
            options={decimals}
            onChange={(v) => change({ decimals: Number(v) })}
          />
        </Field>
      </div>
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
      </fieldset>
      {form.plusOne ? (
        <Field field="increment" label={t('editor.answer.increment')} problems={problems}>
          <TextBox
            field="increment"
            number
            value={form.increment}
            onChange={(increment) => change({ increment })}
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
    </>
  );
}

function RatingDetails({ form, change, problems }: DetailsProps) {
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
      <div className="hint">{t('editor.answer.ratingHint')}</div>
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

/** The levels in order: each with a name and an optional description, moved up or down, removed, or added. */
function LevelDetails({ form, change, problems }: DetailsProps) {
  const levels = form.levels;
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
            <li key={l.id}>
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
                  ↑
                </button>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={t('editor.answer.levelDown', { n })}
                  disabled={i === levels.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={t('editor.answer.levelRemove', { n })}
                  disabled={levels.length <= LEVELS.min}
                  onClick={() => set(levels.filter((_, j) => j !== i))}
                >
                  ×
                </button>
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
        disabled={levels.length >= LEVELS.max}
        onClick={() => set([...levels, { id: newId(), name: '', hint: '' }])}
      >
        {t('editor.answer.addLevel')}
      </button>
    </div>
  );
}
