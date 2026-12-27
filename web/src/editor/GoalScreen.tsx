// Screen 3: do you have a goal? "No, just observe" is picked; the other kinds are those the answer allows, each with
// a short example in the metric's own unit, and the picked one asks for its sentence: a number, which days, a period,
// an ideal.
import type { ReactNode } from 'react';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { GoalKind } from '../metrics/goals';
import { Button } from '../parts/Button';
import { weekdayAbbr, WEEKDAYS } from '../util';
import { Chip } from '../parts/choices';
import { Option, Select } from '../parts/Select';
import { Choice, Field, FieldProblems, inputId, SwitchField, TextBox, type Problems } from './fields';
import { betterConflict, draftOfForm, summaryConflict, unitOf, type AnswerKind, type Form } from './form';
import { countingOf, countsDays, limitOf, type GoalPeriodChoice, type Limit, type WhichDays } from './goalForm';
import { exampleText, previewOf } from './preview';
import type { ScreenProps } from './screen';

// The seven kinds this screen still lists, over the form's cards and ways of counting, until step S3b.8b draws those.
const KINDS_OF: Record<AnswerKind, readonly GoalKind[]> = {
  bool: ['days', 'none'],
  number: ['reach', 'under', 'between', 'total', 'average', 'days', 'none'],
  scale: ['reach', 'under', 'between', 'average', 'days'],
  level: ['under', 'days', 'none'],
};
const isSummed = (kind: GoalKind) => kind === 'total' || kind === 'average' || kind === 'days';
/** The kind the form's goal is. */
const kindOf = (f: Form): GoalKind | null => {
  const counting = countingOf(f);
  return f.goal === null || counting === 'day' ? f.goal : counting;
};
/** A kind picked: its card and its way of counting. One with both limits starts at the one "which way is good" says. */
const pick = (f: Form, kind: GoalKind): Partial<Form> =>
  isSummed(kind)
    ? {
        goal: f.better === 'lower' && (kind !== 'days' || f.answer === 'bool') ? 'under' : 'reach',
        counting: kind as 'days',
      }
    : { goal: kind as 'reach', counting: 'day' };

/** The metric without a goal, for the examples: null while the answer's details don't fit. */
function plainDef(form: Form, today: string): MetricDef | null {
  const draft = draftOfForm({ ...form, goal: null }).draft;
  return draft ? previewOf(draft, today).def : null;
}

export function GoalScreen({ form, change, problems, today }: ScreenProps) {
  const def = plainDef(form, today);
  const kinds = KINDS_OF[form.answer];
  const picked = kindOf(form);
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
          <div key={kind} className={'ed-goal' + (picked === kind ? ' on' : '')}>
            <label className="ed-radio">
              <input
                type="radio"
                name="ed-goal"
                value={kind}
                checked={picked === kind}
                onChange={() => change(pick(form, kind))}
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
            {picked === kind ? (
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
            <Button onClick={() => change({ better })}>{t('editor.goal.betterChange', { goal: way(better) })}</Button>
            <Button onClick={() => change({ betterKept: better })}>
              {t('editor.goal.betterKeep', { better: way(form.better) })}
            </Button>
          </div>
        </div>
      ) : null}
      {summary ? (
        <div className="ed-question" role="group" aria-labelledby="ed-summary-question">
          <p id="ed-summary-question">
            {t('editor.goal.summaryQuestion', { summary: sum(form.summary), goal: sum(summary) })}
          </p>
          <div className="ed-actions">
            <Button onClick={() => change({ summary })}>
              {t('editor.goal.summaryChange', { goal: sum(summary) })}
            </Button>
            <Button onClick={() => change({ summaryKept: summary })}>
              {t('editor.goal.summaryKeep', { summary: sum(form.summary) })}
            </Button>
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
      value={field === 'condition' ? form.condition : limitOf(form)}
      options={[
        { value: 'at_least', label: t('editor.goal.atLeast') },
        { value: 'at_most', label: t('editor.goal.atMost') },
      ]}
      onChange={(v) => change(field === 'condition' ? { condition: v } : { goal: v === 'at_most' ? 'under' : 'reach' })}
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
    <Select
      id={inputId(field)}
      label={label}
      value={form[field] ?? ''}
      onChange={(v) => change({ [field]: v || null })}
      quiet={optional && !form[field]}
      userText
    >
      {optional ? <Option value="" text={t('editor.goal.noIdeal')} /> : null}
      {form.levels.map((l) => (
        <Option key={l.id} value={l.id} text={l.name} userText />
      ))}
    </Select>
  );
  const period = (withYear: boolean, each = false) => (
    <Choice<GoalPeriodChoice>
      field="period"
      label={t('editor.goal.period')}
      value={form.period}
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
          {countsDays(form) ? (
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
        <SwitchField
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
          value={count && countsDays(form) ? 'count' : form.which}
          options={options.map((w) => ({ value: w, label: t('editor.goal.whichDays.' + w) }))}
          onChange={(which) =>
            change(which === 'count' ? { which } : { goal: form.answer === 'bool' ? 'reach' : form.goal, which })
          }
        />
      </Field>
      {form.which === 'weekdays' ? (
        <fieldset className="ed-field">
          <legend>{t('editor.goal.weekdays')}</legend>
          <div className="ed-chips" id={inputId('weekdays')}>
            {WEEKDAYS.map((i) => (
              <Chip
                key={i}
                on={(form.weekdays & (1 << i)) !== 0}
                onClick={() => change({ weekdays: form.weekdays ^ (1 << i) })}
              >
                {weekdayAbbr(i)}
              </Chip>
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
