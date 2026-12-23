// Screen 3: do you have a goal? "No, just observe" is picked; the other kinds are those the answer allows, each with
// a short example in the metric's own unit, and the picked one asks for its sentence: a number, which days, a period,
// an ideal.
import type { ReactNode } from 'react';
import { weekStart } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { weekdayAbbr, weekdayOrder } from '../util';
import { Choice, Field, FieldProblems, inputId, Switch, TextBox, type Problems } from './fields';
import {
  betterConflict,
  draftOfForm,
  GOALS_OF,
  summaryConflict,
  unitOf,
  type Form,
  type GoalKind,
  type Limit,
  type WhichDays,
} from './form';
import { exampleText, previewOf } from './preview';
import type { ScreenProps } from './screen';

/** The metric without a goal, for the examples: null while the answer's details don't fit. */
function plainDef(form: Form, today: string): MetricDef | null {
  const draft = draftOfForm({ ...form, goal: null }).draft;
  return draft ? previewOf(draft, today).def : null;
}

export function GoalScreen({ form, change, problems, today }: ScreenProps) {
  const def = plainDef(form, today);
  const kinds = GOALS_OF[form.answer];
  return (
    <>
      <div className="ed-goals" role="radiogroup" aria-labelledby="ed-heading">
        <div className={'ed-goal' + (form.goal === null ? ' on' : '')}>
          <label className="ed-radio">
            <input type="radio" name="ed-goal" checked={form.goal === null} onChange={() => change({ goal: null })} />
            <span>
              <b>{t('editor.goal.observe')}</b>
              <span className="hint">{t('editor.goal.observeHint')}</span>
            </span>
          </label>
        </div>
        {kinds.map((kind) => (
          <div key={kind} className={'ed-goal' + (form.goal === kind ? ' on' : '')}>
            <label className="ed-radio">
              <input
                type="radio"
                name="ed-goal"
                value={kind}
                checked={form.goal === kind}
                onChange={() => change({ goal: kind })}
              />
              <span>
                <b>{t('editor.goal.kind.' + kind)}</b>
                {kind === 'none' ? (
                  // "None at all" in the user's unit would say nothing ("none at all"): a real example instead.
                  <span className="hint">{t('editor.goal.example', { text: t('editor.goal.noneExample') })}</span>
                ) : def ? (
                  <span className="hint" data-user-text>
                    {t('editor.goal.example', { text: exampleText(kind, def, today) })}
                  </span>
                ) : null}
              </span>
            </label>
            {form.goal === kind ? (
              <div className="ed-sentence">
                <Sentence kind={kind} form={form} change={change} problems={problems} unit={unitOf(form)} />
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <FieldProblems field="goal" problems={problems} />
      <Questions form={form} change={change} />
    </>
  );
}

/**
 * Where the goal says otherwise than a choice the user made: which way is good, or how Stats sums the metric up.
 * Nothing changes until the user answers; keeping their choice stops the question.
 */
function Questions({ form, change }: Pick<ScreenProps, 'form' | 'change'>) {
  const better = betterConflict(form);
  const summary = summaryConflict(form);
  const way = (b: string) => t('editor.goal.way.' + b);
  const sum = (s: string) => t('editor.goal.sum.' + s);
  return (
    <>
      {better ? (
        <div className="ed-question" role="group" aria-labelledby="ed-better-question">
          <p id="ed-better-question">
            {t('editor.goal.betterQuestion', { better: way(form.better), goal: way(better) })}
          </p>
          <div className="ed-actions">
            <button type="button" onClick={() => change({ better })}>
              {t('editor.goal.betterChange', { goal: way(better) })}
            </button>
            <button type="button" onClick={() => change({ betterKept: better })}>
              {t('editor.goal.betterKeep', { better: way(form.better) })}
            </button>
          </div>
        </div>
      ) : null}
      {summary ? (
        <div className="ed-question" role="group" aria-labelledby="ed-summary-question">
          <p id="ed-summary-question">
            {t('editor.goal.summaryQuestion', { summary: sum(form.summary), goal: sum(summary) })}
          </p>
          <div className="ed-actions">
            <button type="button" onClick={() => change({ summary })}>
              {t('editor.goal.summaryChange', { goal: sum(summary) })}
            </button>
            <button type="button" onClick={() => change({ summaryKept: summary })}>
              {t('editor.goal.summaryKeep', { summary: sum(form.summary) })}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

interface SentenceProps {
  kind: GoalKind;
  form: Form;
  change: (patch: Partial<Form>) => void;
  problems: Problems;
  unit: string;
}

/** The sentence of a kind of goal, to fill in. */
function Sentence({ kind, form, change, problems, unit }: SentenceProps) {
  const bool = form.answer === 'bool';
  const levels = form.answer === 'level';
  const limits = (field: string, label: string) => (
    <Choice<Limit>
      field={field}
      label={label}
      value={field === 'condition' ? form.condition : form.limit}
      options={[
        { value: 'at_least', label: t('editor.goal.atLeast') },
        { value: 'at_most', label: t('editor.goal.atMost') },
      ]}
      onChange={(v) => change(field === 'condition' ? { condition: v } : { limit: v })}
    />
  );
  const number = (field: 'target' | 'targetHigh', label: string) => (
    <TextBox
      field={field}
      number
      value={form[field]}
      label={label}
      problems={problems}
      onChange={(v) => change({ [field]: v })}
    />
  );
  const level = (field: 'level' | 'idealLevel', label: string, optional = false) => (
    <select
      id={inputId(field)}
      aria-label={label}
      value={form[field] ?? ''}
      data-user-text
      onChange={(e) => change({ [field]: e.currentTarget.value || null })}
    >
      {optional ? <option value="">{t('editor.goal.noIdeal')}</option> : null}
      {form.levels.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
  const period = (withYear: boolean, each = false) => (
    <Choice
      field="period"
      label={t('editor.goal.period')}
      value={form.period === 'year' && !withYear ? 'week' : form.period}
      options={(withYear ? (['week', 'month', 'year'] as const) : (['week', 'month'] as const)).map((p) => ({
        value: p,
        label: t((each ? 'goal.each.' : 'goal.per.') + p),
      }))}
      onChange={(p) => change({ period: p })}
    />
  );
  const unitText = unit ? <span data-user-text>{unit}</span> : null;
  const row = (children: ReactNode) => <div className="ed-line">{children}</div>;
  const problemsOf = (...fields: string[]) =>
    fields.map((f) => <FieldProblems key={f} field={f} problems={problems} />);

  switch (kind) {
    case 'reach':
    case 'under': {
      const word = t(kind === 'reach' ? 'editor.goal.atLeast' : 'editor.goal.atMost');
      return (
        <>
          {row(
            <>
              <span>{word}</span>
              {levels ? level('level', t('editor.goal.level')) : number('target', t('editor.goal.target'))}
              {unitText}
              <span>{t('goal.per.day')}</span>
            </>,
          )}
          {problemsOf('target', 'level')}
          <WhichDaysField form={form} change={change} problems={problems} />
          <IdealField
            form={form}
            change={change}
            problems={problems}
            levels={levels ? level('idealLevel', t('editor.goal.ideal'), true) : null}
          />
        </>
      );
    }
    case 'between':
      return (
        <>
          {row(
            <>
              {number('target', t('editor.goal.low'))}
              <span>{t('editor.goal.to')}</span>
              {number('targetHigh', t('editor.goal.high'))}
              {unitText}
              <span>{t('goal.per.day')}</span>
            </>,
          )}
          {problemsOf('target', 'targetHigh')}
          <WhichDaysField form={form} change={change} problems={problems} />
        </>
      );
    case 'total':
    case 'average':
      return (
        <>
          {row(
            <>
              {limits('limit', t('editor.goal.limit'))}
              {number('target', t('editor.goal.target'))}
              {unitText}
              <span>
                {t(
                  kind === 'total'
                    ? 'editor.goal.inTotal'
                    : form.answer === 'number'
                      ? 'editor.goal.dayOnAverage'
                      : 'editor.goal.onAverage',
                )}
              </span>
              {period(true, kind === 'average')}
            </>,
          )}
          {problemsOf('target')}
          <IdealField form={form} change={change} problems={problems} />
        </>
      );
    case 'days':
      return (
        <>
          {bool ? <WhichDaysField form={form} change={change} problems={problems} count /> : null}
          {!bool || form.which === 'count' ? (
            <>
              {row(
                <>
                  {limits('limit', t('editor.goal.limit'))}
                  <TextBox
                    field="daysCount"
                    number
                    value={form.daysCount}
                    label={t('editor.goal.daysCount')}
                    problems={problems}
                    onChange={(daysCount) => change({ daysCount })}
                  />
                  <span>{t('editor.goal.daysWord')}</span>
                  {period(false)}
                </>,
              )}
              {problemsOf('daysCount')}
              {bool ? null : (
                <>
                  {row(
                    <>
                      <span>{t('editor.goal.eachDay')}</span>
                      {limits('condition', t('editor.goal.condition'))}
                      {levels ? level('level', t('editor.goal.level')) : number('target', t('editor.goal.target'))}
                      {unitText}
                    </>,
                  )}
                  {problemsOf('target', 'level')}
                </>
              )}
              <IdealField form={form} change={change} problems={problems} days />
            </>
          ) : null}
        </>
      );
    case 'none':
      return (
        <Switch
          field="strict"
          on={form.strict}
          label={t('editor.goal.strict')}
          hint={t('editor.goal.strictHint')}
          onChange={(strict) => change({ strict })}
        />
      );
  }
}

/** Every day, set weekdays or every N days; a yes/no's number of days also offers "N days a week or month". */
function WhichDaysField({
  form,
  change,
  problems,
  count,
}: {
  form: Form;
  change: SentenceProps['change'];
  problems: Problems;
  count?: boolean;
}) {
  const options: WhichDays[] = count ? ['count', 'every', 'weekdays', 'every_n'] : ['every', 'weekdays', 'every_n'];
  return (
    <>
      <Field field="which" label={t('editor.goal.which')} problems={problems}>
        <Choice<WhichDays>
          field="which"
          value={form.which}
          options={options.map((w) => ({ value: w, label: t('editor.goal.whichDays.' + w) }))}
          onChange={(which) => change({ which })}
        />
      </Field>
      {form.which === 'weekdays' ? (
        <fieldset className="ed-field">
          <legend>{t('editor.goal.weekdays')}</legend>
          <div className="ed-inline" id={inputId('weekdays')}>
            {weekdayOrder(weekStart()).map((i) => (
              <label key={i} className="ed-check">
                <input
                  type="checkbox"
                  checked={(form.weekdays & (1 << i)) !== 0}
                  onChange={(e) =>
                    change({ weekdays: e.currentTarget.checked ? form.weekdays | (1 << i) : form.weekdays & ~(1 << i) })
                  }
                />
                <span>{weekdayAbbr(i)}</span>
              </label>
            ))}
          </div>
          <FieldProblems field="weekdays" problems={problems} />
        </fieldset>
      ) : null}
      {form.which === 'every_n' ? (
        <div className="ed-line">
          <span>{t('editor.goal.every')}</span>
          <TextBox
            field="everyDays"
            number
            value={form.everyDays}
            label={t('editor.goal.everyDays')}
            problems={problems}
            onChange={(everyDays) => change({ everyDays })}
          />
          <span>{t('editor.goal.daysWord')}</span>
        </div>
      ) : null}
      <FieldProblems field="everyDays" problems={problems} />
    </>
  );
}

/** The optional ideal: a number, a number of days, or a level. */
function IdealField({
  form,
  change,
  problems,
  days,
  levels,
}: {
  form: Form;
  change: SentenceProps['change'];
  problems: Problems;
  days?: boolean;
  levels?: ReactNode;
}) {
  return (
    <Field
      field={levels ? 'idealLevel' : 'ideal'}
      label={t(days ? 'editor.goal.idealDays' : 'editor.goal.ideal')}
      problems={problems}
      hint={t('editor.goal.idealHint')}
    >
      {levels ?? (
        <TextBox
          field="ideal"
          number
          value={form.ideal}
          onChange={(ideal) => change({ ideal })}
          problems={problems}
          placeholder={t('editor.answer.optional')}
        />
      )}
    </Field>
  );
}
